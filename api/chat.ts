import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  createGeminiClient,
  handleChatStream,
  validateAndNormalizeMessages,
} from '../lib/chatServer.js';

type ChatRequest = IncomingMessage & {
  body?: unknown;
  method?: string;
};

const MAX_BODY_BYTES = 20 * 1024 * 1024;

async function readJsonBody(req: ChatRequest): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      return JSON.parse(req.body);
    }
    return req.body;
  }

  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

function sendJson(res: ServerResponse, status: number, payload: Record<string, unknown>) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export default async function handler(req: ChatRequest, res: ServerResponse) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  if (!createGeminiClient()) {
    sendJson(res, 503, {
      error: 'Gemini API key is not configured. Please add GEMINI_API_KEY in Vercel Environment Variables.',
    });
    return;
  }

  let body: {
    messages?: unknown;
    systemInstruction?: unknown;
    thinkingDepth?: unknown;
  };
  try {
    const parsed = await readJsonBody(req);
    if (!parsed || typeof parsed !== 'object') {
      sendJson(res, 400, { error: 'Invalid JSON request body.' });
      return;
    }
    body = parsed as typeof body;
  } catch (err) {
    if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
      sendJson(res, 413, { error: 'Request payload is too large.' });
      return;
    }
    sendJson(res, 400, { error: 'Invalid JSON request body.' });
    return;
  }

  const validation = validateAndNormalizeMessages(body?.messages);
  if ('error' in validation) {
    sendJson(res, 400, { error: validation.error });
    return;
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  res.write(': connected\n\n');

  let clientClosed = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  await handleChatStream({
    body,
    isClientClosed: () => clientClosed,
    writeSseEvent: (payload) => {
      if (!clientClosed && !res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    },
  });

  if (!res.writableEnded) {
    res.end();
  }
}
