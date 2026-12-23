# Cloudflare Worker Free Load Balancer (No Custom Domain Needed)

This Worker runs on Cloudflare's free `*.workers.dev` tier and sits in front of your NSS PU portal origins (`nssportalpu.vercel.app` + an optional 2nd free host such as Render, Koyeb, or a second Vercel project).

## Quick Setup (Option 1: Dashboard Copy-Paste, No CLI Needed)
1. Sign in at [dash.cloudflare.com](https://dash.cloudflare.com) (Free plan).
2. Go to **Workers & Pages -> Create -> Create Worker**.
3. Name it `nss-pu-portal` (gives you `https://nss-pu-portal.<your-subdomain>.workers.dev`) and click **Deploy**.
4. Click **Edit Code**, replace the contents with `load-balancer-worker.js`, and click **Deploy**.
5. Go to **Worker Settings -> Variables and Secrets** and add:
   - `ORIGIN_PRIMARY` = `https://nssportalpu.vercel.app`
   - `ORIGIN_SECONDARY` = *(optional backup backend URL, e.g. Render/Koyeb)*
   - `LB_MODE` = `failover` *(or `weighted` / `round-robin` when using 2 origins)*

## Quick Setup (Option 2: Wrangler CLI)
```bash
cd cloudflare
npx wrangler login
npx wrangler deploy
```

## Verify Load Balancing & Health
- `https://<your-worker>.workers.dev/_lb/health` — shows configured origins and circuit-breaker state.
- `https://<your-worker>.workers.dev/_lb/health?probe=1` — actively probes `/api/ping` on all configured origins.
- Response headers include `X-NSS-LB-Origin`, `X-NSS-LB-Fallback`, and `X-NSS-Edge-Cache` for static assets.
