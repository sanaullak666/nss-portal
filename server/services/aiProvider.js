/**
 * Provider-Independent AI Adapter
 * Defaults to Google Gemini free tier (`AI_PROVIDER=gemini`, `AI_MODEL=gemini-2.5-flash`)
 * and supports Groq free tier (`AI_PROVIDER=groq`), OpenRouter, and OpenAI-compatible APIs.
 *
 * Security: API keys stay strictly server-side (`process.env.AI_API_KEY`) and are
 * sent in request headers (never query strings).
 */

const DEFAULT_MODELS = {
  gemini: 'gemini-3.5-flash-lite',
  groq: 'llama-3.3-70b-versatile',
  openrouter: 'meta-llama/llama-3.3-70b-instruct:free',
  openai: 'gpt-4o-mini'
};

const OPENAI_COMPAT_ENDPOINTS = {
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
  openai: 'https://api.openai.com/v1/chat/completions'
};

class AiConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AiConfigError';
    this.status = 503;
    this.code = 'AI_NOT_CONFIGURED';
  }
}

class AiProviderError extends Error {
  constructor(message, status = 502, code = 'AI_PROVIDER_ERROR') {
    super(message);
    this.name = 'AiProviderError';
    this.status = status;
    this.code = code;
  }
}

function getConfig() {
  const provider = String(process.env.AI_PROVIDER || 'gemini').trim().toLowerCase();
  const apiKey = String(process.env.AI_API_KEY || process.env.GEMINI_API_KEY || '').trim();
  const model = String(process.env.AI_MODEL || DEFAULT_MODELS[provider] || DEFAULT_MODELS.gemini).trim();
  const timeoutMs = Math.max(4000, Math.min(45000, Number(process.env.AI_TIMEOUT_MS || 18000)));
  const baseUrl = String(process.env.AI_BASE_URL || '').trim();
  return { provider, apiKey, model, timeoutMs, baseUrl };
}

function getProviderStatus() {
  const cfg = getConfig();
  return {
    configured: Boolean(cfg.apiKey),
    provider: cfg.provider,
    model: cfg.model,
    supportedFreeProviders: ['gemini', 'groq', 'openrouter'],
    requiredEnvVars: ['AI_PROVIDER', 'AI_API_KEY', 'AI_MODEL']
  };
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    return res;
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new AiProviderError('AI provider request timed out. Please retry your question.', 504, 'AI_TIMEOUT');
    }
    throw new AiProviderError(`Unable to reach AI provider: ${err.message}`, 502, 'AI_NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
  }
}

async function parseErrorResponse(res, provider) {
  let detail = '';
  try {
    const json = await res.json();
    detail = json?.error?.message || json?.message || '';
  } catch {
    detail = '';
  }
  if (res.status === 429) {
    return new AiProviderError(
      `Free AI rate limit reached for ${provider}. Please wait a moment and click Retry.`,
      429,
      'AI_RATE_LIMIT'
    );
  }
  if (res.status === 401 || res.status === 403) {
    return new AiProviderError(
      `AI API key was rejected by ${provider}. Verify AI_API_KEY in server environment variables.`,
      502,
      'AI_AUTH_ERROR'
    );
  }
  return new AiProviderError(
    detail ? `AI provider error (${provider}): ${detail}` : `AI provider returned HTTP ${res.status}.`,
    502,
    'AI_UPSTREAM_ERROR'
  );
}

/**
 * Gemini REST implementation with native Function Calling
 */
async function callGemini({ apiKey, model, timeoutMs, systemPrompt, messages, toolDeclarations }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const contents = messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }]
  }));

  const body = {
    systemInstruction: {
      parts: [{ text: systemPrompt }]
    },
    contents,
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 1600
    }
  };

  if (toolDeclarations && toolDeclarations.length > 0) {
    body.tools = [
      {
        functionDeclarations: toolDeclarations.map((t) => ({
          name: t.name,
          description: t.description,
          parameters: t.parameters
        }))
      }
    ];
    body.toolConfig = {
      functionCallingConfig: { mode: 'AUTO' }
    };
  }

  const res = await fetchWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify(body)
    },
    timeoutMs
  );

  if (!res.ok) {
    throw await parseErrorResponse(res, 'gemini');
  }

  const data = await res.json();
  const candidate = data?.candidates?.[0];
  const parts = candidate?.content?.parts || [];

  const toolCalls = [];
  const textParts = [];
  for (const part of parts) {
    if (part.functionCall) {
      toolCalls.push({
        name: part.functionCall.name,
        args: part.functionCall.args || {}
      });
    } else if (part.text) {
      textParts.push(part.text);
    }
  }

  return {
    text: textParts.join('\n').trim(),
    toolCalls
  };
}

/**
 * OpenAI / Groq / OpenRouter compatible Chat Completions with Function Calling
 */
async function callOpenAiCompatible({
  provider,
  apiKey,
  model,
  timeoutMs,
  baseUrl,
  systemPrompt,
  messages,
  toolDeclarations
}) {
  const endpoint = baseUrl || OPENAI_COMPAT_ENDPOINTS[provider] || OPENAI_COMPAT_ENDPOINTS.openai;

  const formattedMessages = [
    { role: 'system', content: systemPrompt },
    ...messages.map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content
    }))
  ];

  const body = {
    model,
    messages: formattedMessages,
    temperature: 0.2,
    max_tokens: 1500
  };

  if (toolDeclarations && toolDeclarations.length > 0) {
    body.tools = toolDeclarations.map((t) => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters
      }
    }));
    body.tool_choice = 'auto';
  }

  const res = await fetchWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(body)
    },
    timeoutMs
  );

  if (!res.ok) {
    throw await parseErrorResponse(res, provider);
  }

  const data = await res.json();
  const choiceMsg = data?.choices?.[0]?.message || {};
  const toolCalls = [];

  if (Array.isArray(choiceMsg.tool_calls)) {
    for (const tc of choiceMsg.tool_calls) {
      if (tc?.function?.name) {
        let parsedArgs = {};
        try {
          parsedArgs = tc.function.arguments ? JSON.parse(tc.function.arguments) : {};
        } catch {
          parsedArgs = {};
        }
        toolCalls.push({
          name: tc.function.name,
          args: parsedArgs
        });
      }
    }
  }

  return {
    text: String(choiceMsg.content || '').trim(),
    toolCalls
  };
}

async function generateCompletion({ systemPrompt, messages, toolDeclarations = [] }) {
  const cfg = getConfig();
  if (!cfg.apiKey) {
    throw new AiConfigError(
      `AI_API_KEY is not configured on the server. Set AI_PROVIDER=${cfg.provider}, AI_MODEL=${cfg.model}, and a free AI_API_KEY in server environment variables.`
    );
  }

  if (cfg.provider === 'gemini') {
    return callGemini({ ...cfg, systemPrompt, messages, toolDeclarations });
  }

  return callOpenAiCompatible({ ...cfg, systemPrompt, messages, toolDeclarations });
}

module.exports = {
  AiConfigError,
  AiProviderError,
  getProviderStatus,
  generateCompletion
};
