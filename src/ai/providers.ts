// ============================================================
// AutoQuill — AI providers (runs in the background service worker)
// ============================================================
// Order for provider 'auto': Chrome's on-device model (free, private) → API key provider.
import Anthropic from '@anthropic-ai/sdk';
import { AISettings } from '../types';

export interface CompletionRequest {
  system: string;
  user: string;
  /** JSON schema the reply must follow */
  schema: Record<string, unknown>;
}

const DEFAULT_MODELS = {
  anthropic: 'claude-opus-5-5',
  openai: 'gpt-5-mini',
  gemini: 'gemini-flash-latest',
} as const;

type CloudProvider = keyof typeof DEFAULT_MODELS;

export class AIError extends Error { }

/** Returns a short human-readable description of which AI will be used, or null if none. */
export async function describeProvider(ai: AISettings): Promise<string | null> {
  if (ai.provider === 'off') return null;
  if (ai.provider !== 'gemini' && ai.provider !== 'openai' && ai.provider !== 'anthropic') {
    if ((await offscreenAvailability()) === 'available') return 'Chrome on-device AI';
    if (ai.provider === 'builtin') return null;
  }
  const cloud = cloudProviderOf(ai);
  return ai.apiKey ? `${cloud} (${ai.model || DEFAULT_MODELS[cloud]})` : null;
}

export async function complete(ai: AISettings, req: CompletionRequest): Promise<string> {
  if (ai.provider === 'off') throw new AIError('AI is turned off in AutoQuill settings.');

  const tryBuiltin = ai.provider === 'auto' || ai.provider === 'builtin';
  if (tryBuiltin && (await offscreenAvailability()) === 'available') {
    try {
      return await builtinComplete(req);
    } catch (err) {
      if (ai.provider === 'builtin' || !ai.apiKey) throw err;
      console.warn('[AutoQuill] On-device AI failed, falling back to API key provider:', err);
    }
  } else if (ai.provider === 'builtin') {
    throw new AIError(
      "Chrome's on-device AI isn't ready. Open AutoQuill Settings → AI to download it, or add an API key."
    );
  }

  if (!ai.apiKey) {
    throw new AIError('No AI available. Add an API key in AutoQuill Settings → AI.');
  }

  const provider = cloudProviderOf(ai);
  const model = ai.model.trim() || DEFAULT_MODELS[provider];
  switch (provider) {
    case 'anthropic':
      return anthropicComplete(ai.apiKey, model, req);
    case 'openai':
      return openaiComplete(ai.apiKey, model, req);
    case 'gemini':
      return geminiComplete(ai.apiKey, model, req);
  }
}

function cloudProviderOf(ai: AISettings): CloudProvider {
  return ai.provider === 'gemini' || ai.provider === 'openai' || ai.provider === 'anthropic'
    ? ai.provider
    : ai.keyProvider;
}

// ---------------- Claude (Anthropic SDK) ----------------

async function anthropicComplete(apiKey: string, model: string, req: CompletionRequest): Promise<string> {
  // The key belongs to the user and is only used from the extension's own service worker.
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const useFallbacks = model === DEFAULT_MODELS.anthropic;

  try {
    const res = await client.beta.messages.create({
      model,
      max_tokens: 16000,
      ...(useFallbacks ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
      output_config: {
        effort: 'low',
        format: { type: 'json_schema', schema: req.schema },
      },
      system: req.system,
      messages: [{ role: 'user', content: req.user }],
    });

    if (res.stop_reason === 'refusal') throw new AIError('Claude declined to answer this question.');
    return res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new AIError('Invalid Claude API key.');
    if (err instanceof Anthropic.RateLimitError) throw new AIError('Claude rate limit reached — try again shortly.');
    if (err instanceof Anthropic.APIError) throw new AIError(`Claude API error ${err.status ?? ''}: ${err.message}`);
    throw err;
  }
}

// ---------------- OpenAI (REST) ----------------

async function openaiComplete(apiKey: string, model: string, req: CompletionRequest): Promise<string> {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: `${req.system}\n\nReply with JSON matching this schema: ${JSON.stringify(req.schema)}` },
        { role: 'user', content: req.user },
      ],
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new AIError(`OpenAI error ${res.status}: ${data?.error?.message ?? res.statusText}`);
  return data.choices?.[0]?.message?.content ?? '';
}

// ---------------- Gemini (REST) ----------------

async function geminiComplete(apiKey: string, model: string, req: CompletionRequest): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: req.system }] },
      contents: [{ role: 'user', parts: [{ text: req.user }] }],
      generationConfig: { responseMimeType: 'application/json', responseJsonSchema: req.schema },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new AIError(`Gemini error ${res.status}: ${data?.error?.message ?? res.statusText}`);
  return (data.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('');
}

// ---------------- Chrome built-in AI (via offscreen document) ----------------
// The Prompt API isn't exposed to service workers, so it runs in an offscreen document.

const OFFSCREEN_URL = 'src/offscreen/index.html';

async function ensureOffscreen(): Promise<boolean> {
  if (!chrome.offscreen) return false;
  const existing = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
  });
  if (existing.length === 0) {
    try {
      await chrome.offscreen.createDocument({
        url: OFFSCREEN_URL,
        reasons: [chrome.offscreen.Reason.WORKERS],
        justification: "Run Chrome's on-device language model",
      });
    } catch (err) {
      // Another call may have created it concurrently
      if (!String(err).includes('single offscreen')) throw err;
    }
  }
  return true;
}

export async function offscreenAvailability(): Promise<string> {
  try {
    if (!(await ensureOffscreen())) return 'unavailable';
    const res = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'AVAILABILITY' });
    return res?.availability ?? 'unavailable';
  } catch {
    return 'unavailable';
  }
}

async function builtinComplete(req: CompletionRequest): Promise<string> {
  await ensureOffscreen();
  const res = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'PROMPT', ...req });
  if (!res?.ok) throw new AIError(res?.error || 'On-device AI failed.');
  return res.text;
}
