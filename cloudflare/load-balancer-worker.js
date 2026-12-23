/**
 * Cloudflare Worker Multi-Origin Load Balancer & Edge Cache for NSS PU Portal
 * Works on a free *.workers.dev subdomain (no custom domain required).
 *
 * Environment Variables (set in wrangler.toml or Cloudflare Dashboard -> Worker Settings -> Variables):
 *   ORIGIN_PRIMARY    - Primary origin URL (default: https://nssportalpu.vercel.app)
 *   ORIGIN_SECONDARY  - Optional backup/2nd origin URL (e.g. Render, Koyeb, or 2nd Vercel deployment)
 *   LB_MODE           - "failover" (default) | "round-robin" | "weighted"
 *   PRIMARY_WEIGHT    - 1..99 percentage of traffic routed to primary in "weighted" mode (default: 70)
 *   ORIGIN_TIMEOUT_MS - Per-origin timeout in ms before failing over (default: 9000)
 */

const DEGRADED_UNTIL = new Map(); // Per-isolate temporary circuit breaker (originUrl -> epochMs)
const CIRCUIT_OPEN_MS = 30_000;
const RETRYABLE_STATUSES = new Set([502, 503, 504, 520, 521, 522, 523, 524, 529]);
const IDEMPOTENT_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

let rrCounter = 0;

function normalizeOrigin(raw) {
  return String(raw || '').trim().replace(/\/+$/, '');
}

function getOrigins(env) {
  const primary = normalizeOrigin(env?.ORIGIN_PRIMARY || 'https://nssportalpu.vercel.app');
  const secondary = normalizeOrigin(env?.ORIGIN_SECONDARY || '');
  return [primary, secondary].filter(Boolean);
}

function isOriginDegraded(originUrl) {
  const until = DEGRADED_UNTIL.get(originUrl) || 0;
  if (until <= Date.now()) {
    DEGRADED_UNTIL.delete(originUrl);
    return false;
  }
  return true;
}

function markDegraded(originUrl) {
  DEGRADED_UNTIL.set(originUrl, Date.now() + CIRCUIT_OPEN_MS);
}

function clearDegraded(originUrl) {
  DEGRADED_UNTIL.delete(originUrl);
}

function isImmutableStaticAsset(pathname) {
  return (
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/images/') ||
    pathname.startsWith('/pwa-icons/') ||
    pathname === '/favicon.ico'
  );
}

function selectOriginOrder(request, env, origins) {
  if (origins.length <= 1) return origins;

  const [primary, secondary] = origins;
  const primaryDown = isOriginDegraded(primary);
  const secondaryDown = isOriginDegraded(secondary);
  if (primaryDown && !secondaryDown) return [secondary, primary];
  if (secondaryDown && !primaryDown) return [primary, secondary];

  const mode = String(env?.LB_MODE || 'failover').trim().toLowerCase();
  if (mode === 'failover') {
    return [primary, secondary];
  }

  if (mode === 'weighted') {
    const rawWeight = Number(env?.PRIMARY_WEIGHT ?? 70);
    const weight = Number.isFinite(rawWeight) ? Math.min(99, Math.max(1, rawWeight)) : 70;
    const slot = rrCounter++ % 100;
    return slot < weight ? [primary, secondary] : [secondary, primary];
  }

  // "round-robin"
  const pickSecondary = rrCounter++ % 2 === 1;
  return pickSecondary ? [secondary, primary] : [primary, secondary];
}

function buildUpstreamHeaders(request, incomingUrl, originUrl) {
  const headers = new Headers(request.headers);
  const originHost = new URL(originUrl).host;
  headers.set('Host', originHost);
  headers.set('X-Forwarded-Host', incomingUrl.host);
  headers.set('X-Forwarded-Proto', incomingUrl.protocol.replace(':', ''));

  const clientIp = headers.get('CF-Connecting-IP');
  if (clientIp) {
    const existingXff = headers.get('X-Forwarded-For');
    headers.set('X-Forwarded-For', existingXff ? `${clientIp}, ${existingXff}` : clientIp);
  }
  return headers;
}

function rewriteResponseHeaders(upstreamRes, incomingUrl, origins, selectedOrigin, didFallback) {
  const outHeaders = new Headers();
  const originHosts = origins.map((o) => new URL(o).host);

  for (const [key, value] of upstreamRes.headers.entries()) {
    const lower = key.toLowerCase();
    if (lower === 'set-cookie') continue;

    if (lower === 'location') {
      let rewritten = value;
      for (const origin of origins) {
        if (rewritten.startsWith(origin)) {
          rewritten = `${incomingUrl.origin}${rewritten.slice(origin.length)}`;
          break;
        }
      }
      outHeaders.append('Location', rewritten);
      continue;
    }

    outHeaders.append(key, value);
  }

  // Preserve multiple Set-Cookie headers cleanly and strip any upstream origin Domain attribute
  const setCookies =
    typeof upstreamRes.headers.getSetCookie === 'function'
      ? upstreamRes.headers.getSetCookie()
      : upstreamRes.headers.has('Set-Cookie')
        ? [upstreamRes.headers.get('Set-Cookie')]
        : [];

  for (const rawCookie of setCookies) {
    if (!rawCookie) continue;
    let adjusted = rawCookie;
    for (const oHost of originHosts) {
      adjusted = adjusted.replace(new RegExp(`;\\s*Domain=${oHost.replace(/\./g, '\\.')}`, 'i'), '');
    }
    outHeaders.append('Set-Cookie', adjusted);
  }

  outHeaders.set('X-NSS-LB-Origin', new URL(selectedOrigin).host);
  outHeaders.set('X-NSS-LB-Fallback', didFallback ? '1' : '0');
  return outHeaders;
}

async function fetchWithTimeout(url, init, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function handleHealthCheck(incomingUrl, origins, timeoutMs) {
  const probe = incomingUrl.searchParams.get('probe') === '1';
  const details = [];

  if (probe) {
    for (const origin of origins) {
      const started = Date.now();
      try {
        const res = await fetchWithTimeout(`${origin}/api/ping`, { method: 'GET' }, Math.min(timeoutMs, 4000));
        details.push({
          origin,
          ok: res.ok,
          status: res.status,
          latencyMs: Date.now() - started,
          degraded: isOriginDegraded(origin)
        });
      } catch (err) {
        details.push({
          origin,
          ok: false,
          error: err?.message || 'Probe failed',
          latencyMs: Date.now() - started,
          degraded: isOriginDegraded(origin)
        });
      }
    }
  }

  return new Response(
    JSON.stringify({
      status: 'ok',
      service: 'nss-pu-cloudflare-lb',
      origins: origins.map((o) => ({ origin: o, degraded: isOriginDegraded(o) })),
      probes: probe ? details : undefined,
      timestamp: new Date().toISOString()
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      }
    }
  );
}

export default {
  async fetch(request, env, ctx) {
    const incomingUrl = new URL(request.url);
    const origins = getOrigins(env);
    const timeoutMs = Math.max(2000, parseInt(env?.ORIGIN_TIMEOUT_MS || '9000', 10) || 9000);

    if (incomingUrl.pathname === '/_lb/health') {
      return handleHealthCheck(incomingUrl, origins, timeoutMs);
    }

    if (origins.length === 0) {
      return new Response(JSON.stringify({ error: 'No origins configured for load balancer.' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const method = request.method.toUpperCase();
    const isStaticAsset = method === 'GET' && isImmutableStaticAsset(incomingUrl.pathname);

    // Serve immutable frontend static assets directly from Cloudflare Edge Cache
    if (isStaticAsset && typeof caches !== 'undefined' && caches.default) {
      const cacheKey = new Request(incomingUrl.toString(), { method: 'GET' });
      const cachedAsset = await caches.default.match(cacheKey);
      if (cachedAsset) {
        const hitHeaders = new Headers(cachedAsset.headers);
        hitHeaders.set('X-NSS-Edge-Cache', 'HIT');
        return new Response(cachedAsset.body, {
          status: cachedAsset.status,
          statusText: cachedAsset.statusText,
          headers: hitHeaders
        });
      }
    }

    const order = selectOriginOrder(request, env, origins);
    const canRetrySecondOrigin = IDEMPOTENT_METHODS.has(method) && order.length > 1;
    const bodyBuffer =
      method === 'GET' || method === 'HEAD' ? null : await request.arrayBuffer().catch(() => null);

    let lastResponse = null;
    let lastError = null;

    for (let i = 0; i < order.length; i++) {
      const origin = order[i];
      const targetUrl = `${origin}${incomingUrl.pathname}${incomingUrl.search}`;
      const upstreamHeaders = buildUpstreamHeaders(request, incomingUrl, origin);

      try {
        const res = await fetchWithTimeout(
          targetUrl,
          {
            method,
            headers: upstreamHeaders,
            body: bodyBuffer,
            redirect: 'manual'
          },
          timeoutMs
        );

        if (RETRYABLE_STATUSES.has(res.status)) {
          markDegraded(origin);
          lastResponse = res;
          if (i === 0 && canRetrySecondOrigin) {
            continue;
          }
        } else {
          clearDegraded(origin);
        }

        const outHeaders = rewriteResponseHeaders(res, incomingUrl, origins, origin, i > 0);
        const finalRes = new Response(res.body, {
          status: res.status,
          statusText: res.statusText,
          headers: outHeaders
        });

        if (isStaticAsset && res.ok && typeof caches !== 'undefined' && caches.default && ctx?.waitUntil) {
          const cacheKey = new Request(incomingUrl.toString(), { method: 'GET' });
          const cacheHeaders = new Headers(outHeaders);
          cacheHeaders.set('Cache-Control', 'public, max-age=86400');
          ctx.waitUntil(
            caches.default.put(
              cacheKey,
              new Response(finalRes.clone().body, {
                status: res.status,
                statusText: res.statusText,
                headers: cacheHeaders
              })
            )
          );
        }

        return finalRes;
      } catch (err) {
        markDegraded(origin);
        lastError = err;
        if (i === 0 && canRetrySecondOrigin) {
          continue;
        }
      }
    }

    if (lastResponse) {
      return lastResponse;
    }

    return new Response(
      JSON.stringify({
        success: false,
        error: 'All backend origins are temporarily unreachable.',
        detail: lastError?.message || 'Timeout'
      }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
      }
    );
  }
};
