import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL = 'gemini-4-hydrogen';

interface HistoryTurn {
  role: 'user' | 'model';
  text: string;
}

function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      const isRetryable = status === 429 || (typeof status === 'number' && status >= 500);
      if (!isRetryable || attempt === maxRetries) {
        throw err;
      }
      const delay = 400 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

function parseGeminiError(err: unknown): { status: number; message: string } {
  const errorObj = err as { status?: number; message?: string };
  let status = typeof errorObj.status === 'number' ? errorObj.status : 500;
  let rawMessage = errorObj.message || 'Unable to reach Gemini right now.';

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

  let message = rawMessage;
  if (status === 400 || status === 403) {
    message = 'Gemini API request was rejected. Please verify your API key in Settings > Secrets.';
  } else if (status === 429) {
    message = 'Gemini rate limit reached. Please wait a moment and try again.';
  } else if (status === 503) {
    message = 'Gemini is temporarily experiencing high demand. Please try again in a few seconds.';
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    message,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '150kb' }));

  // Conversational chat endpoint
  app.post('/api/jarvis/chat', async (req, res) => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      history?: unknown;
      title?: unknown;
      language?: unknown;
    };

    if (!Array.isArray(body.history) || body.history.length === 0) {
      res.status(400).json({ error: 'Conversation history is required.' });
      return;
    }

    const sanitizedHistory: HistoryTurn[] = body.history
      .slice(-12)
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
        text: item.text.trim().slice(0, 1500),
      }));

    if (sanitizedHistory.length === 0 || sanitizedHistory[sanitizedHistory.length - 1].role !== 'user') {
      res.status(400).json({ error: 'Latest turn must be a non-empty user message.' });
      return;
    }

    const title =
      typeof body.title === 'string' && body.title.trim().length > 0
        ? body.title.trim().slice(0, 32)
        : 'sir';

    const language =
      typeof body.language === 'string' && body.language.trim().length > 0
        ? body.language.trim().slice(0, 16)
        : 'en-US';

    const systemInstruction =
      `You are JARVIS, a calm, witty personal AI assistant. Address the user as '${title}'. ` +
      `Your replies are spoken aloud: keep every response to at most two short sentences, plain text only, with no markdown, no asterisks, no bullet points, and no emojis. ` +
      `Reply in the same language the user used (preferred locale: ${language}).`;

    try {
      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL,
          contents: sanitizedHistory.map((turn) => ({
            role: turn.role,
            parts: [{ text: turn.text }],
          })),
          config: {
            systemInstruction,
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
          },
        })
      );

      const reply = response.text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'Received an empty reply from Gemini.' });
        return;
      }

      res.json({ reply });
    } catch (err: unknown) {
      const { status, message } = parseGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Plan any arbitrary natural-language request into an ordered X -> Y -> Z flow
  app.post('/api/jarvis/plan-flow', async (req, res) => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as { goal?: unknown; language?: unknown };
    const goal = typeof body.goal === 'string' ? body.goal.trim().slice(0, 800) : '';
    if (!goal) {
      res.status(400).json({ error: 'A task goal or sequence description is required.' });
      return;
    }

    const language =
      typeof body.language === 'string' && body.language.trim().length > 0
        ? body.language.trim().slice(0, 16)
        : 'en-US';

    try {
      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL,
          contents: `Convert this user request into an actionable sequential task flow (2 to 6 steps in strict order X -> Y -> Z): "${goal}"`,
          config: {
            systemInstruction:
              `You are JARVIS's task-flow planner. Break any user goal into a crisp ordered sequence of 2 to 6 concrete steps. ` +
              `Choose the right kind for each step:\n` +
              `- "open_link": when the step opens an external website or app (provide a valid https:// URL such as https://www.instagram.com/, https://www.instagram.com/reels/, https://www.youtube.com/, https://mail.google.com/, https://github.com/, https://open.spotify.com/, etc.).\n` +
              `- "copy_text": when the step involves commenting, replying, messaging, or posting text in an external app (put the suggested draft text in payload and optional https:// target url).\n` +
              `- "ai_execute": when JARVIS can directly research, summarize, brainstorm, compare, calculate, or write something for the user (put a concise instruction in payload).\n` +
              `- "manual": when the user performs a physical or offline check.\n` +
              `Respond in valid JSON matching the schema. Use clean natural titles in locale ${language}.`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: {
                  type: Type.STRING,
                  description: 'Short 2 to 5 word workflow title.',
                },
                steps: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: {
                        type: Type.STRING,
                        description: 'Clear imperative step label (e.g. Open Instagram, Draft 3 bullet summary).',
                      },
                      kind: {
                        type: Type.STRING,
                        description: 'One of: ai_execute, open_link, copy_text, manual',
                      },
                      url: {
                        type: Type.STRING,
                        description: 'Optional valid https:// URL for open_link or copy_text steps.',
                      },
                      payload: {
                        type: Type.STRING,
                        description: 'Optional instruction for ai_execute or draft text for copy_text.',
                      },
                    },
                  },
                },
              },
            },
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
          },
        })
      );

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson) as {
        title?: string;
        steps?: Array<{
          label?: string;
          kind?: string;
          url?: string;
          payload?: string;
        }>;
      };

      const validKinds = new Set(['ai_execute', 'open_link', 'copy_text', 'manual']);
      const steps = Array.isArray(parsed.steps)
        ? parsed.steps
            .filter((s) => s && typeof s.label === 'string' && s.label.trim().length > 0)
            .slice(0, 6)
            .map((s) => {
              const kind = s.kind && validKinds.has(s.kind) ? s.kind : 'ai_execute';
              const url =
                typeof s.url === 'string' && /^https?:\/\//i.test(s.url.trim())
                  ? s.url.trim()
                  : undefined;
              return {
                label: s.label!.trim(),
                kind,
                url,
                payload: typeof s.payload === 'string' && s.payload.trim() ? s.payload.trim() : undefined,
              };
            })
        : [];

      if (steps.length === 0) {
        res.status(502).json({ error: 'Could not extract steps from your request.' });
        return;
      }

      res.json({
        title: parsed.title?.trim() || 'Task Flow',
        steps,
      });
    } catch (err: unknown) {
      const { status, message } = parseGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Execute a single AI step inside an active X -> Y -> Z flow using prior step context
  app.post('/api/jarvis/execute-step', async (req, res) => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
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
    const stepKind = typeof body.stepKind === 'string' ? body.stepKind : 'ai_execute';
    const title =
      typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 32) : 'sir';
    const language =
      typeof body.language === 'string' && body.language.trim()
        ? body.language.trim().slice(0, 16)
        : 'en-US';

    if (!stepLabel) {
      res.status(400).json({ error: 'Step label is required.' });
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
          .map((item, i) => `Step ${i + 1} (${item.label}): ${item.output.slice(0, 500)}`)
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
          model: MODEL,
          contents: promptText,
          config: {
            systemInstruction:
              `You are JARVIS executing a step in an ordered task flow for the user (address as '${title}' when appropriate, except for copy_text drafts where you return only the draft itself). ` +
              `Keep output crisp, plain text, no markdown, suitable for both reading and speaking aloud in locale ${language}.`,
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
          },
        })
      );

      const output = response.text?.trim();
      if (!output) {
        res.status(502).json({ error: 'Received an empty result while running this step.' });
        return;
      }

      res.json({ output });
    } catch (err: unknown) {
      const { status, message } = parseGeminiError(err);
      res.status(status).json({ error: message });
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
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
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
