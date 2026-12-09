import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const FAST_MODEL = 'gemini-3.1-flash-lite';
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const UPSTREAM_TIMEOUT_MS = 15_000;

interface HistoryTurn {
  role: 'user' | 'model';
  text: string;
}

// Shared singleton clients so underlying HTTP keep-alive pools are reused across requests
let cachedClient: { key: string; client: GoogleGenAI } | null = null;
let cachedTtsClient: { key: string; client: GoogleGenAI } | null = null;

// Small bounded cache for repeated JARVIS voice clips (e.g. "Yes, sir?", greetings)
const ttsAudioCache = new Map<string, Buffer>();
const TTS_CACHE_MAX = 24;

function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedClient || cachedClient.key !== apiKey) {
    cachedClient = {
      key: apiKey,
      client: new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      }),
    };
  }
  return cachedClient.client;
}

function getTtsAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedTtsClient || cachedTtsClient.key !== apiKey) {
    cachedTtsClient = {
      key: apiKey,
      client: new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      }),
    };
  }
  return cachedTtsClient.client;
}

function sanitizeSafeHttpUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return undefined;
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error(`${label} timed out. Please try again.`) as Error & { status?: number };
      err.status = 504;
      reject(err);
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await withTimeout(fn(), UPSTREAM_TIMEOUT_MS, 'AI request');
    } catch (err: unknown) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      const isRetryable = status === 429 || (typeof status === 'number' && status >= 500 && status !== 504);
      if (!isRetryable || attempt === maxRetries) {
        throw err;
      }
      const delay = 350 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

function parseGeminiError(err: unknown): { status: number; message: string } {
  const errorObj = err as { status?: number; message?: string };
  let status = typeof errorObj?.status === 'number' ? errorObj.status : 500;
  let rawMessage = errorObj?.message || 'Unable to reach Gemini right now.';

  try {
    const parsed = JSON.parse(rawMessage) as {
      error?: { code?: number; message?: string };
    };
    if (parsed?.error?.message) {
      rawMessage = parsed.error.message;
    }
    if (typeof parsed?.error?.code === 'number') {
      status = parsed.error.code;
    }
  } catch {
    // already plain text
  }

  let message = 'Unable to complete that request right now. Please try again.';
  if (status === 400 || status === 403) {
    message = 'Gemini API request was rejected. Please verify your API key in Settings > Secrets.';
  } else if (status === 429) {
    message = 'Gemini rate limit reached. Please wait a moment and try again.';
  } else if (status === 503) {
    message = 'Gemini is temporarily busy. Please try again in a few seconds.';
  } else if (status === 504) {
    message = 'The AI request took too long. Please try again.';
  } else if (rawMessage.length > 0 && rawMessage.length <= 160 && !rawMessage.includes('{')) {
    message = rawMessage;
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    message,
  };
}

function extractJsonObject(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  const slice = start >= 0 && end > start ? candidate.slice(start, end + 1) : candidate;
  const parsed = JSON.parse(slice) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid JSON structure');
  }
  return parsed as Record<string, unknown>;
}

// Per-IP sliding-window rate limiter for API routes (bounded map prevents memory growth)
function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction) => {
    const forwarded = req.headers['x-forwarded-for'];
    const rawIp =
      typeof forwarded === 'string'
        ? forwarded.split(',')[0].trim()
        : req.socket.remoteAddress || 'unknown';

    const now = Date.now();
    const recent = (hits.get(rawIp) ?? []).filter((ts) => now - ts < windowMs);

    if (recent.length >= maxRequests) {
      res.setHeader('Retry-After', '10');
      res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' });
      return;
    }

    recent.push(now);
    hits.set(rawIp, recent);

    if (hits.size > 1000) {
      for (const [ip, timestamps] of hits) {
        if (timestamps.every((ts) => now - ts >= windowMs)) {
          hits.delete(ip);
        }
      }
    }

    next();
  };
}

// Lightweight built-in gzip compression for API JSON responses
function sendFastJson(req: Request, res: Response, statusCode: number, payload: unknown) {
  const body = JSON.stringify(payload);
  res.status(statusCode);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (body.length > 512 && /\bgzip\b/i.test(acceptEncoding)) {
    zlib.gzip(body, (err, compressed) => {
      if (err) {
        res.send(body);
        return;
      }
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.send(compressed);
    });
    return;
  }

  res.send(body);
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers (compatible with AI Studio preview iframe)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(), payment=(), usb=(), microphone=(self)');
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  // Serve MediaPipe Vision WASM assets locally for fast, reliable on-device hand tracking
  const mediapipeWasmDir = path.resolve(__dirname, 'node_modules/@mediapipe/tasks-vision/wasm');
  if (fs.existsSync(mediapipeWasmDir)) {
    app.use(
      '/mediapipe-wasm',
      express.static(mediapipeWasmDir, {
        maxAge: '7d',
        immutable: true,
      })
    );
  }

  const apiLimiter = createRateLimiter(45, 60_000);
  app.use('/api', apiLimiter);

  // Reject malformed JSON bodies cleanly without leaking stack traces
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON request payload.' });
      return;
    }
    next(err);
  });

  // Conversational chat endpoint
  app.post('/api/jarvis/chat', async (req, res) => {
    const ai = getGenAIClient();
    if (!ai) {
      sendFastJson(req, res, 503, {
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      history?: unknown;
      title?: unknown;
      language?: unknown;
    };

    if (!Array.isArray(body.history) || body.history.length === 0) {
      sendFastJson(req, res, 400, { error: 'Conversation history is required.' });
      return;
    }

    const sanitizedHistory: HistoryTurn[] = body.history
      .slice(-10)
      .filter(
        (item): item is HistoryTurn =>
          Boolean(item) &&
          typeof item === 'object' &&
          ((item as HistoryTurn).role === 'user' || (item as HistoryTurn).role === 'model') &&
          typeof (item as HistoryTurn).text === 'string' &&
          (item as HistoryTurn).text.trim().length > 0
      )
      .map((item) => ({
        role: item.role,
        text: item.text.trim().slice(0, 1200),
      }));

    if (sanitizedHistory.length === 0 || sanitizedHistory[sanitizedHistory.length - 1].role !== 'user') {
      sendFastJson(req, res, 400, { error: 'Latest turn must be a non-empty user message.' });
      return;
    }

    const title =
      typeof body.title === 'string' && body.title.trim().length > 0
        ? body.title.trim().slice(0, 32)
        : 'sir';

    const language =
      typeof body.language === 'string' && /^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(body.language.trim())
        ? body.language.trim()
        : 'en-US';

    const systemInstruction =
      `You are JARVIS, a calm, sharp personal AI assistant. Address the user as '${title}'. ` +
      `Your replies are spoken aloud: keep every response to at most two short sentences, plain text only, with no markdown, no asterisks, no bullet points, and no emojis. ` +
      `Reply in the same language the user used (preferred locale: ${language}).`;

    try {
      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: FAST_MODEL,
          contents: sanitizedHistory.map((turn) => ({
            role: turn.role,
            parts: [{ text: turn.text }],
          })),
          config: {
            systemInstruction,
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.MINIMAL,
            },
          },
        })
      );

      const reply = response.text?.trim();
      if (!reply) {
        sendFastJson(req, res, 502, { error: 'Received an empty reply from Gemini.' });
        return;
      }

      sendFastJson(req, res, 200, { reply });
    } catch (err: unknown) {
      const { status, message } = parseGeminiError(err);
      sendFastJson(req, res, status, { error: message });
    }
  });

  // Plan any arbitrary natural-language request into an ordered X -> Y -> Z flow
  app.post('/api/jarvis/plan-flow', async (req, res) => {
    const ai = getGenAIClient();
    if (!ai) {
      sendFastJson(req, res, 503, {
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as { goal?: unknown; language?: unknown };
    const goal = typeof body.goal === 'string' ? body.goal.trim().slice(0, 800) : '';
    if (!goal) {
      sendFastJson(req, res, 400, { error: 'A task goal or sequence description is required.' });
      return;
    }

    const language =
      typeof body.language === 'string' && /^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(body.language.trim())
        ? body.language.trim()
        : 'en-US';

    try {
      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: FAST_MODEL,
          contents: `Convert this request into a strict ordered task flow (2 to 6 steps in order X -> Y -> Z): "${goal}"`,
          config: {
            systemInstruction:
              `You are JARVIS's fast task-flow planner. Convert any user goal into 2 to 6 concrete ordered steps.\n` +
              `Always include a short "title" and a non-empty "steps" array.\n` +
              `Pick the exact "kind" for each step:\n` +
              `- "open_link": opening an app or site (always include a valid https:// "url", e.g. https://www.instagram.com/, https://www.instagram.com/reels/, https://www.youtube.com/, https://wa.me/, https://mail.google.com/, https://open.spotify.com/, https://github.com/).\n` +
              `- "copy_text": commenting, replying, messaging, or posting text (put short ready-to-paste text in "payload" and optional https:// target "url").\n` +
              `- "ai_execute": researching, summarizing, brainstorming, calculating, or drafting content directly inside JARVIS (put a concise instruction in "payload").\n` +
              `- "manual": physical or offline step.\n` +
              `Use concise natural labels in locale ${language}.`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              required: ['title', 'steps'],
              properties: {
                title: {
                  type: Type.STRING,
                  description: 'Short 2 to 5 word workflow title.',
                },
                steps: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    required: ['label', 'kind'],
                    properties: {
                      label: {
                        type: Type.STRING,
                        description: 'Clear imperative step label (e.g. Open Instagram, Open Reels, Comment on reel).',
                      },
                      kind: {
                        type: Type.STRING,
                        enum: ['ai_execute', 'open_link', 'copy_text', 'manual'],
                        description: 'Execution type for this step.',
                      },
                      url: {
                        type: Type.STRING,
                        description: 'Valid https:// URL when opening an app or webpage.',
                      },
                      payload: {
                        type: Type.STRING,
                        description: 'Instruction for ai_execute or ready-to-paste text for copy_text.',
                      },
                    },
                  },
                },
              },
            },
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.MINIMAL,
            },
          },
        })
      );

      const rawText = response.text?.trim() ?? '';
      if (!rawText) {
        sendFastJson(req, res, 502, { error: 'Could not extract steps from your request.' });
        return;
      }

      const parsed = extractJsonObject(rawText) as {
        title?: unknown;
        steps?: Array<{
          label?: unknown;
          kind?: unknown;
          url?: unknown;
          payload?: unknown;
        }>;
      };

      const validKinds = new Set(['ai_execute', 'open_link', 'copy_text', 'manual']);
      const steps = Array.isArray(parsed.steps)
        ? parsed.steps
            .filter((s) => s && typeof s.label === 'string' && s.label.trim().length > 0)
            .slice(0, 6)
            .map((s) => {
              const kind = typeof s.kind === 'string' && validKinds.has(s.kind) ? s.kind : 'ai_execute';
              const url = sanitizeSafeHttpUrl(s.url);
              const payload =
                typeof s.payload === 'string' && s.payload.trim()
                  ? s.payload.trim().slice(0, 600)
                  : undefined;
              return {
                label: (s.label as string).trim().slice(0, 180),
                kind,
                url,
                payload,
              };
            })
        : [];

      if (steps.length === 0) {
        sendFastJson(req, res, 502, { error: 'Could not extract steps from your request.' });
        return;
      }

      const flowTitle =
        typeof parsed.title === 'string' && parsed.title.trim()
          ? parsed.title.trim().slice(0, 80)
          : 'Task Flow';

      sendFastJson(req, res, 200, {
        title: flowTitle,
        steps,
      });
    } catch (err: unknown) {
      const { status, message } = parseGeminiError(err);
      sendFastJson(req, res, status, { error: message });
    }
  });

  // Execute a single AI step inside an active X -> Y -> Z flow using prior step context
  app.post('/api/jarvis/execute-step', async (req, res) => {
    const ai = getGenAIClient();
    if (!ai) {
      sendFastJson(req, res, 503, {
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      workflowTitle?: unknown;
      stepLabel?: unknown;
      stepPayload?: unknown;
      stepKind?: unknown;
      previousOutputs?: unknown;
      title?: unknown;
      language?: unknown;
    };

    const workflowTitle =
      typeof body.workflowTitle === 'string' ? body.workflowTitle.trim().slice(0, 120) : 'Task Flow';
    const stepLabel =
      typeof body.stepLabel === 'string' ? body.stepLabel.trim().slice(0, 240) : '';
    const stepPayload =
      typeof body.stepPayload === 'string' ? body.stepPayload.trim().slice(0, 600) : '';
    const stepKind = body.stepKind === 'copy_text' ? 'copy_text' : 'ai_execute';
    const title =
      typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 32) : 'sir';
    const language =
      typeof body.language === 'string' && /^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(body.language.trim())
        ? body.language.trim()
        : 'en-US';

    if (!stepLabel) {
      sendFastJson(req, res, 400, { error: 'Step label is required.' });
      return;
    }

    const prevLines = Array.isArray(body.previousOutputs)
      ? body.previousOutputs
          .slice(-5)
          .filter(
            (item): item is { label: string; output: string } =>
              Boolean(item) &&
              typeof item === 'object' &&
              typeof (item as { label?: unknown }).label === 'string' &&
              typeof (item as { output?: unknown }).output === 'string'
          )
          .map((item, i) => `Step ${i + 1} (${item.label.slice(0, 100)}): ${item.output.slice(0, 400)}`)
      : [];

    const contextBlock =
      prevLines.length > 0
        ? `Previous completed steps in "${workflowTitle}":\n${prevLines.join('\n')}\n\n`
        : `Active flow: "${workflowTitle}".\n\n`;

    const promptText =
      stepKind === 'copy_text'
        ? `${contextBlock}Draft a concise, ready-to-paste text for this step: "${stepLabel}". ${
            stepPayload ? `User hint: ${stepPayload}. ` : ''
          }Return ONLY the ready-to-paste text (plain text, 1-2 short sentences, no quotes around it).`
        : `${contextBlock}Execute this step now: "${stepLabel}". ${
            stepPayload ? `Details: ${stepPayload}. ` : ''
          }Provide a crisp, immediately useful result in plain text (at most 3 short sentences, no markdown).`;

    try {
      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: FAST_MODEL,
          contents: promptText,
          config: {
            systemInstruction:
              `You are JARVIS executing a step in an ordered task flow for the user (address as '${title}' when appropriate, except for copy_text drafts where you return only the draft itself). ` +
              `Keep output crisp, plain text, no markdown, suitable for both reading and speaking aloud in locale ${language}.`,
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.MINIMAL,
            },
          },
        })
      );

      const output = response.text?.trim();
      if (!output) {
        sendFastJson(req, res, 502, { error: 'Received an empty result while running this step.' });
        return;
      }

      sendFastJson(req, res, 200, { output });
    } catch (err: unknown) {
      const { status, message } = parseGeminiError(err);
      sendFastJson(req, res, status, { error: message });
    }
  });

  // Deep middle-aged male JARVIS voice synthesis via Gemini 3.8 Flash Lite TTS
  app.post('/api/jarvis/tts', async (req, res) => {
    const ttsAi = getTtsAIClient();
    if (!ttsAi) {
      sendFastJson(req, res, 503, {
        error: 'Gemini API key is not configured on the server.',
      });
      return;
    }

    const body = (req.body ?? {}) as { text?: unknown; language?: unknown };
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 420) : '';
    if (!text) {
      sendFastJson(req, res, 400, { error: 'Text is required for speech synthesis.' });
      return;
    }

    const language =
      typeof body.language === 'string' && /^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(body.language.trim())
        ? body.language.trim()
        : 'en-US';

    const cacheKey = `${language}::${text.toLowerCase()}`;
    const cached = ttsAudioCache.get(cacheKey);
    if (cached) {
      res.status(200);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(cached);
      return;
    }

    try {
      const response = await generateWithRetry(() =>
        ttsAi.models.generateContent({
          model: TTS_MODEL,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text,
                  speechMetadata: {
                    style:
                      'Deep, calm, resonant middle-aged man baritone voice, composed and authoritative personal AI assistant',
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Charon' },
              },
            },
          },
        })
      );

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        sendFastJson(req, res, 502, { error: 'No audio returned from speech model.' });
        return;
      }

      const wavBuffer = Buffer.from(base64Audio, 'base64');

      if (ttsAudioCache.size >= TTS_CACHE_MAX) {
        const oldestKey = ttsAudioCache.keys().next().value;
        if (oldestKey) ttsAudioCache.delete(oldestKey);
      }
      ttsAudioCache.set(cacheKey, wavBuffer);

      res.status(200);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(wavBuffer);
    } catch (err: unknown) {
      const { status, message } = parseGeminiError(err);
      sendFastJson(req, res, status, { error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
      })
    );
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '1h',
      })
    );
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JARVIS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
