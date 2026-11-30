import http from 'node:http';
import https from 'node:https';
import tls from 'node:tls';
import {
  resolveEffectivePrompt,
  resolveLanguageMeta,
  type PluginSettings,
  type TranslationEngineTag,
} from '../shared/types.js';
import { detectLanguage } from './language.js';

export interface HttpRequestOptions {
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  proxyUrl?: string;
}

export interface HttpResponse {
  status: number;
  text: string;
}

export type HttpClientFn = (url: string, opts?: HttpRequestOptions) => Promise<HttpResponse>;

export interface TranslateBatchItem {
  id: string;
  text: string;
}

export interface TranslateBatchResult {
  translations: Record<string, string>;
  engine: TranslationEngineTag;
}

const DEFAULT_TIMEOUT_MS = 15_000;

let cachedBingToken: { token: string; expiresAt: number } | null = null;

export function sanitizeErrorBody(text: string): string {
  const cleaned = text
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 160);
}

export function protectTechnicalTokens(text: string): {
  masked: string;
  tokens: string[];
} {
  const tokens: string[] = [];
  const replaceWithToken = (match: string): string => {
    const idx = tokens.length;
    tokens.push(match);
    return `XTOK${idx}X`;
  };

  // Preserve inline code spans, URIs, and explicit slash command names
  let masked = text.replace(/`[^`\n]+`/g, replaceWithToken);
  masked = masked.replace(/(?:https?|sidecar|customization|file):\/\/[^\s)\]"'<>]+/gi, replaceWithToken);
  masked = masked.replace(/(^|[\s(])(\/[a-z][a-z0-9_-]{1,32})\b/gi, (_m, lead: string, cmd: string) => {
    return `${lead}${replaceWithToken(cmd)}`;
  });

  return { masked, tokens };
}

export function restoreTechnicalTokens(text: string, tokens: string[]): string {
  if (tokens.length === 0) return text;
  return text.replace(/XTOK\s*(\d+)\s*X/gi, (full, idxStr: string) => {
    const idx = Number(idxStr);
    if (Number.isInteger(idx) && idx >= 0 && idx < tokens.length) {
      return tokens[idx];
    }
    return full;
  });
}

export function resolveProxyUrl(settingsProxy?: string): string {
  const explicit = (settingsProxy || '').trim();
  if (explicit) return explicit;
  return (
    process.env.HTTPS_PROXY ||
    process.env.https_proxy ||
    process.env.HTTP_PROXY ||
    process.env.http_proxy ||
    ''
  ).trim();
}

async function requestViaHttpProxy(
  targetUrl: URL,
  proxyUrl: URL,
  opts: HttpRequestOptions,
): Promise<HttpResponse> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const method = opts.method ?? 'GET';
  const headers: Record<string, string> = { ...(opts.headers ?? {}) };
  if (opts.body !== undefined) {
    headers['Content-Length'] = String(Buffer.byteLength(opts.body, 'utf8'));
  }

  const proxyAuth =
    proxyUrl.username || proxyUrl.password
      ? `Basic ${Buffer.from(
          `${decodeURIComponent(proxyUrl.username)}:${decodeURIComponent(proxyUrl.password)}`,
        ).toString('base64')}`
      : undefined;

  if (targetUrl.protocol === 'http:') {
    return new Promise((resolveRes, rejectRes) => {
      const reqHeaders: Record<string, string> = {
        Host: targetUrl.host,
        ...headers,
      };
      if (proxyAuth) reqHeaders['Proxy-Authorization'] = proxyAuth;
      const req = http.request(
        {
          hostname: proxyUrl.hostname,
          port: Number(proxyUrl.port) || 80,
          method,
          path: targetUrl.toString(),
          headers: reqHeaders,
          timeout: timeoutMs,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () =>
            resolveRes({
              status: res.statusCode ?? 0,
              text: Buffer.concat(chunks).toString('utf8'),
            }),
          );
        },
      );
      req.on('timeout', () => {
        req.destroy(new Error(`HTTP proxy timeout after ${timeoutMs}ms`));
      });
      req.on('error', rejectRes);
      if (opts.body !== undefined) req.write(opts.body);
      req.end();
    });
  }

  // HTTPS via HTTP CONNECT tunnel
  return new Promise((resolveRes, rejectRes) => {
    const targetPort = Number(targetUrl.port) || 443;
    const connectHeaders: Record<string, string> = {
      Host: `${targetUrl.hostname}:${targetPort}`,
    };
    if (proxyAuth) connectHeaders['Proxy-Authorization'] = proxyAuth;

    const connectReq = http.request({
      hostname: proxyUrl.hostname,
      port: Number(proxyUrl.port) || (proxyUrl.protocol === 'https:' ? 443 : 80),
      method: 'CONNECT',
      path: `${targetUrl.hostname}:${targetPort}`,
      headers: connectHeaders,
      timeout: timeoutMs,
    });

    connectReq.on('timeout', () => {
      connectReq.destroy(new Error(`Proxy CONNECT timeout after ${timeoutMs}ms`));
    });
    connectReq.on('error', rejectRes);

    connectReq.on('connect', (proxyRes, socket) => {
      if (proxyRes.statusCode !== 200) {
        socket.destroy();
        rejectRes(new Error(`Proxy CONNECT failed with HTTP ${proxyRes.statusCode}`));
        return;
      }

      const tlsSocket = tls.connect({
        socket,
        servername: targetUrl.hostname,
      });

      const req = https.request(
        {
          hostname: targetUrl.hostname,
          port: targetPort,
          path: `${targetUrl.pathname}${targetUrl.search}`,
          method,
          headers,
          createConnection: () => tlsSocket,
          timeout: timeoutMs,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => {
            tlsSocket.destroy();
            resolveRes({
              status: res.statusCode ?? 0,
              text: Buffer.concat(chunks).toString('utf8'),
            });
          });
        },
      );

      req.on('timeout', () => {
        tlsSocket.destroy();
        req.destroy(new Error(`Tunneled HTTPS timeout after ${timeoutMs}ms`));
      });
      req.on('error', (err) => {
        tlsSocket.destroy();
        rejectRes(err);
      });
      if (opts.body !== undefined) req.write(opts.body);
      req.end();
    });

    connectReq.end();
  });
}

export async function defaultHttpClient(
  url: string,
  opts: HttpRequestOptions = {},
): Promise<HttpResponse> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const proxyRaw = resolveProxyUrl(opts.proxyUrl);

  if (proxyRaw && /^https?:\/\//i.test(proxyRaw)) {
    return requestViaHttpProxy(new URL(url), new URL(proxyRaw), opts);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: opts.method ?? 'GET',
      headers: opts.headers,
      body: opts.body,
      signal: controller.signal,
    });
    const text = await res.text();
    return { status: res.status, text };
  } finally {
    clearTimeout(timer);
  }
}

async function getBingAuthToken(
  httpClient: HttpClientFn,
  proxyUrl?: string,
): Promise<string> {
  if (cachedBingToken && Date.now() < cachedBingToken.expiresAt) {
    return cachedBingToken.token;
  }
  const res = await httpClient('https://edge.microsoft.com/translate/auth', {
    method: 'GET',
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    },
    timeoutMs: 10_000,
    proxyUrl,
  });
  if (res.status < 200 || res.status >= 300 || !res.text.trim()) {
    throw new Error(`Bing auth failed (HTTP ${res.status})`);
  }
  const token = res.text.trim();
  cachedBingToken = { token, expiresAt: Date.now() + 7 * 60_000 };
  return token;
}

export async function translateViaBingFree(
  items: TranslateBatchItem[],
  targetLanguage: string,
  httpClient: HttpClientFn = defaultHttpClient,
  proxyUrl?: string,
): Promise<TranslateBatchResult> {
  const meta = resolveLanguageMeta(targetLanguage);
  const token = await getBingAuthToken(httpClient, proxyUrl);
  const translations: Record<string, string> = {};

  // Batch up to 15 items per request
  const chunkSize = 15;
  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    const protectedItems = chunk.map((it) => ({
      id: it.id,
      ...protectTechnicalTokens(it.text),
    }));

    const url = `https://api-edge.cognitive.microsofttranslator.com/translate?api-version=3.0&to=${encodeURIComponent(
      meta.bingCode,
    )}`;
    const res = await httpClient(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(protectedItems.map((p) => ({ Text: p.masked }))),
      timeoutMs: 15_000,
      proxyUrl,
    });

    if (res.status < 200 || res.status >= 300) {
      if (res.status === 401 || res.status === 403) {
        cachedBingToken = null;
      }
      throw new Error(
        `Bing translate failed (HTTP ${res.status}): ${sanitizeErrorBody(res.text)}`,
      );
    }

    const parsed = JSON.parse(res.text) as Array<{
      translations?: Array<{ text?: string }>;
    }>;
    if (!Array.isArray(parsed) || parsed.length !== protectedItems.length) {
      throw new Error('Bing translate returned unexpected payload shape');
    }

    for (let j = 0; j < protectedItems.length; j++) {
      const translatedMasked = parsed[j]?.translations?.[0]?.text ?? '';
      if (!translatedMasked.trim()) {
        throw new Error(`Bing returned empty translation for ${protectedItems[j].id}`);
      }
      translations[protectedItems[j].id] = restoreTechnicalTokens(
        translatedMasked,
        protectedItems[j].tokens,
      ).trim();
    }
  }

  return { translations, engine: 'bing-free' };
}

async function translateViaGoogleClients5(
  items: TranslateBatchItem[],
  googleCode: string,
  httpClient: HttpClientFn,
  proxyUrl?: string,
): Promise<Record<string, string>> {
  const translations: Record<string, string> = {};
  const chunkSize = 8;

  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    const protectedItems = chunk.map((it) => ({
      id: it.id,
      ...protectTechnicalTokens(it.text),
    }));

    const params = new URLSearchParams();
    for (const p of protectedItems) {
      params.append('q', p.masked);
    }

    const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=${encodeURIComponent(
      googleCode,
    )}`;
    const res = await httpClient(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      body: params.toString(),
      timeoutMs: 15_000,
      proxyUrl,
    });

    if (res.status < 200 || res.status >= 300) {
      throw new Error(
        `Google clients5 failed (HTTP ${res.status}): ${sanitizeErrorBody(res.text)}`,
      );
    }

    const parsed = JSON.parse(res.text) as unknown;
    // clients5 returns [[translated, detectedLang], ...] or [translated, ...]
    if (!Array.isArray(parsed) || parsed.length !== protectedItems.length) {
      throw new Error('Google clients5 returned unexpected payload shape');
    }

    for (let j = 0; j < protectedItems.length; j++) {
      const entry = parsed[j];
      const rawText = Array.isArray(entry)
        ? typeof entry[0] === 'string'
          ? entry[0]
          : ''
        : typeof entry === 'string'
          ? entry
          : '';
      if (!rawText.trim()) {
        throw new Error(`Google clients5 returned empty translation for ${protectedItems[j].id}`);
      }
      translations[protectedItems[j].id] = restoreTechnicalTokens(
        rawText,
        protectedItems[j].tokens,
      ).trim();
    }
  }

  return translations;
}

export async function translateViaGoogleFree(
  items: TranslateBatchItem[],
  targetLanguage: string,
  httpClient: HttpClientFn = defaultHttpClient,
  proxyUrl?: string,
): Promise<TranslateBatchResult> {
  const meta = resolveLanguageMeta(targetLanguage);

  // Try batched clients5 endpoint first (far fewer requests, avoids gtx rate limiting)
  try {
    const translations = await translateViaGoogleClients5(
      items,
      meta.googleCode,
      httpClient,
      proxyUrl,
    );
    return { translations, engine: 'google-free' };
  } catch (clients5Err) {
    // Fallback to classic gtx endpoint
    const translations: Record<string, string> = {};
    try {
      for (const item of items) {
        const { masked, tokens } = protectTechnicalTokens(item.text);
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
          meta.googleCode,
        )}&dt=t&q=${encodeURIComponent(masked)}`;
        const res = await httpClient(url, {
          method: 'GET',
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          },
          timeoutMs: 12_000,
          proxyUrl,
        });

        if (res.status < 200 || res.status >= 300) {
          throw new Error(
            `Google gtx failed (HTTP ${res.status}): ${sanitizeErrorBody(res.text)}`,
          );
        }

        const parsed = JSON.parse(res.text) as unknown[];
        const segments = Array.isArray(parsed?.[0]) ? (parsed[0] as unknown[]) : [];
        const combined = segments
          .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
          .join('')
          .trim();

        if (!combined) {
          throw new Error(`Google translate returned empty translation for ${item.id}`);
        }

        translations[item.id] = restoreTechnicalTokens(combined, tokens).trim();
      }
      return { translations, engine: 'google-free' };
    } catch (gtxErr) {
      throw new Error(
        `${(clients5Err as Error).message}; ${(gtxErr as Error).message}`,
      );
    }
  }
}

function splitForMyMemory(text: string, maxLen = 440): string[] {
  if (text.length <= maxLen) return [text];
  const parts: string[] = [];
  let remaining = text;
  while (remaining.length > maxLen) {
    let cut = remaining.lastIndexOf('. ', maxLen);
    if (cut < maxLen * 0.4) cut = remaining.lastIndexOf(' ', maxLen);
    if (cut <= 0) cut = maxLen;
    else cut += 1;
    parts.push(remaining.slice(0, cut).trim());
    remaining = remaining.slice(cut).trim();
  }
  if (remaining) parts.push(remaining);
  return parts;
}

export async function translateViaMyMemoryFree(
  items: TranslateBatchItem[],
  targetLanguage: string,
  httpClient: HttpClientFn = defaultHttpClient,
  proxyUrl?: string,
): Promise<TranslateBatchResult> {
  const meta = resolveLanguageMeta(targetLanguage);
  const translations: Record<string, string> = {};

  for (const item of items) {
    const detected = detectLanguage(item.text);
    const srcCode =
      detected === 'unknown' || detected.toLowerCase() === meta.googleCode.toLowerCase()
        ? 'en'
        : resolveLanguageMeta(detected).googleCode;
    const { masked, tokens } = protectTechnicalTokens(item.text);
    const chunks = splitForMyMemory(masked);
    const translatedChunks: string[] = [];

    for (const chunk of chunks) {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
        chunk,
      )}&langpair=${encodeURIComponent(`${srcCode}|${meta.googleCode}`)}`;
      const res = await httpClient(url, {
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
        timeoutMs: 12_000,
        proxyUrl,
      });
      if (res.status < 200 || res.status >= 300) {
        throw new Error(
          `MyMemory failed (HTTP ${res.status}): ${sanitizeErrorBody(res.text)}`,
        );
      }
      const body = JSON.parse(res.text) as {
        responseStatus?: number;
        responseDetails?: string;
        responseData?: { translatedText?: string };
      };
      const out = body.responseData?.translatedText?.trim() ?? '';
      if (!out || (body.responseStatus && body.responseStatus >= 400)) {
        throw new Error(
          `MyMemory error: ${body.responseDetails || 'empty translation'}`,
        );
      }
      translatedChunks.push(out);
    }

    translations[item.id] = restoreTechnicalTokens(
      translatedChunks.join(' '),
      tokens,
    ).trim();
  }

  return { translations, engine: 'mymemory-free' };
}

export function buildLlmSystemPrompt(
  targetLanguage: string,
  settings?: Pick<
    PluginSettings,
    'compactMenuMode' | 'summarizeMode' | 'customPrompt' | 'targetLanguage'
  >,
): string {
  const effectiveInstructions = resolveEffectivePrompt(
    {
      compactMenuMode: settings?.compactMenuMode ?? false,
      summarizeMode: settings?.summarizeMode ?? false,
      customPrompt: settings?.customPrompt ?? '',
      targetLanguage,
    },
    targetLanguage,
  );
  return [
    effectiveInstructions,
    '',
    'Output format (MANDATORY): Return STRICT JSON only with shape {"translations":[{"id":"<id>","text":"<translated text>"}]}. No markdown fences or commentary.',
  ].join('\n');
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  const slice =
    firstBrace !== -1 && lastBrace > firstBrace
      ? candidate.slice(firstBrace, lastBrace + 1)
      : candidate;
  return JSON.parse(slice) as Record<string, unknown>;
}

export async function translateViaGeminiApi(
  items: TranslateBatchItem[],
  targetLanguage: string,
  settings: PluginSettings,
  httpClient: HttpClientFn = defaultHttpClient,
): Promise<TranslateBatchResult> {
  const apiKey = (
    settings.geminiApiKey ||
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ''
  ).trim();
  if (!apiKey) {
    throw new Error('Gemini API key is not configured (set geminiApiKey or GEMINI_API_KEY)');
  }
  const model = (settings.geminiModel || 'gemini-2.5-flash-lite').trim();
  const translations: Record<string, string> = {};

  const chunkSize = 20;
  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model,
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await httpClient(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildLlmSystemPrompt(targetLanguage, settings) }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: JSON.stringify({ items: chunk }) }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
      timeoutMs: 30_000,
      proxyUrl: settings.proxyUrl,
    });

    if (res.status < 200 || res.status >= 300) {
      throw new Error(`Gemini API failed (HTTP ${res.status}): ${res.text.slice(0, 240)}`);
    }

    const body = JSON.parse(res.text) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = body.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    const obj = extractJsonObject(text);
    const list = Array.isArray(obj.translations)
      ? (obj.translations as Array<{ id?: string; text?: string }>)
      : [];

    for (const entry of list) {
      if (typeof entry.id === 'string' && typeof entry.text === 'string' && entry.text.trim()) {
        translations[entry.id] = entry.text.trim();
      }
    }
  }

  return { translations, engine: 'llm-gemini' };
}

export async function translateViaOpenAiApi(
  items: TranslateBatchItem[],
  targetLanguage: string,
  settings: PluginSettings,
  httpClient: HttpClientFn = defaultHttpClient,
): Promise<TranslateBatchResult> {
  const baseUrl = (settings.openaiBaseUrl || 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
  const apiKey = (settings.openaiApiKey || process.env.OPENAI_API_KEY || '').trim();
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])/i.test(baseUrl);
  if (!apiKey && !isLocal) {
    throw new Error('OpenAI-compatible API key is not configured');
  }
  const model = (settings.openaiModel || 'gpt-4o-mini').trim();
  const translations: Record<string, string> = {};

  const chunkSize = 20;
  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const res = await httpClient(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: buildLlmSystemPrompt(targetLanguage, settings) },
          { role: 'user', content: JSON.stringify({ items: chunk }) },
        ],
      }),
      timeoutMs: 30_000,
      proxyUrl: settings.proxyUrl,
    });

    if (res.status < 200 || res.status >= 300) {
      throw new Error(`OpenAI-compatible API failed (HTTP ${res.status}): ${res.text.slice(0, 240)}`);
    }

    const body = JSON.parse(res.text) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = body.choices?.[0]?.message?.content ?? '';
    const obj = extractJsonObject(text);
    const list = Array.isArray(obj.translations)
      ? (obj.translations as Array<{ id?: string; text?: string }>)
      : [];

    for (const entry of list) {
      if (typeof entry.id === 'string' && typeof entry.text === 'string' && entry.text.trim()) {
        translations[entry.id] = entry.text.trim();
      }
    }
  }

  return { translations, engine: 'llm-openai' };
}

export async function translateBatch(
  items: TranslateBatchItem[],
  targetLanguage: string,
  settings: PluginSettings,
  httpClient: HttpClientFn = defaultHttpClient,
): Promise<TranslateBatchResult> {
  if (items.length === 0) {
    return { translations: {}, engine: 'cache' };
  }

  switch (settings.provider) {
    case 'bing-free':
      return translateViaBingFree(items, targetLanguage, httpClient, settings.proxyUrl);
    case 'google-free':
      return translateViaGoogleFree(items, targetLanguage, httpClient, settings.proxyUrl);
    case 'llm-gemini':
      return translateViaGeminiApi(items, targetLanguage, settings, httpClient);
    case 'llm-openai':
      return translateViaOpenAiApi(items, targetLanguage, settings, httpClient);
    case 'agent':
      throw new Error(
        'Provider is set to "agent" (manual Antigravity AI collaboration mode). Use the AI refine action or switch provider to auto/API.',
      );
    case 'auto':
    default: {
      const errors: string[] = [];
      try {
        return await translateViaGoogleFree(items, targetLanguage, httpClient, settings.proxyUrl);
      } catch (googleErr) {
        errors.push(`Google: ${(googleErr as Error).message}`);
      }
      try {
        return await translateViaBingFree(items, targetLanguage, httpClient, settings.proxyUrl);
      } catch (bingErr) {
        errors.push(`Bing: ${(bingErr as Error).message}`);
      }
      try {
        return await translateViaMyMemoryFree(items, targetLanguage, httpClient, settings.proxyUrl);
      } catch (mmErr) {
        errors.push(`MyMemory: ${(mmErr as Error).message}`);
      }
      throw new Error(`Auto translation failed — ${errors.join(' | ')}`);
    }
  }
}

export async function testProviderConnection(
  settings: PluginSettings,
  httpClient: HttpClientFn = defaultHttpClient,
): Promise<{ ok: boolean; engine?: TranslationEngineTag; sample?: string; error?: string }> {
  if (settings.provider === 'agent') {
    return {
      ok: true,
      engine: 'agent',
      sample: 'Agent collaboration mode active (no external API required).',
    };
  }
  try {
    const sampleTarget = settings.targetLanguage || 'zh-CN';
    const sampleText =
      sampleTarget.toLowerCase().startsWith('en')
        ? '自动翻译斜杠命令提示文案。'
        : 'Automatically translate slash command descriptions.';
    const res = await translateBatch(
      [{ id: 'probe', text: sampleText }],
      sampleTarget,
      settings,
      httpClient,
    );
    return {
      ok: Boolean(res.translations.probe),
      engine: res.engine,
      sample: res.translations.probe,
    };
  } catch (err) {
    return {
      ok: false,
      error: (err as Error).message,
    };
  }
}

export function clearBingTokenCache(): void {
  cachedBingToken = null;
}
