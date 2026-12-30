import { GoogleGenAI } from '@google/genai';

export const PRIMARY_MODEL = 'gemini-helium';
export const FAST_MODEL = 'gemini-3.5-flash-lite';
export const OVERLOAD_COOLDOWN_MS = 5 * 60 * 1000;
export const FIRST_EVENT_TIMEOUT_MS = 8000;

const modelCooldownUntil = new Map<string, number>();

export const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

export const THINKING_LEVEL_MAP = {
  quick: 'minimal',
  balanced: 'medium',
  thorough: 'high',
} as const;

export type ThinkingDepthKey = keyof typeof THINKING_LEVEL_MAP;

type IncomingAttachment = {
  mimeType?: unknown;
  data?: unknown;
};

type IncomingMessageInput = {
  role?: unknown;
  content?: unknown;
  attachments?: unknown;
};

export type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; mime_type: string; data: string };

export type TurnStep =
  | { type: 'user_input'; content: ContentBlock[] }
  | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> };

export function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function isTransientOverloadError(err: unknown): boolean {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();
  return (
    lower.includes('503') ||
    lower.includes('504') ||
    lower.includes('high demand') ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('timeout') ||
    lower.includes('timed out')
  );
}

export function getModelCandidates(depth: ThinkingDepthKey): string[] {
  const preferred =
    depth === 'quick'
      ? [FAST_MODEL, PRIMARY_MODEL]
      : [PRIMARY_MODEL, FAST_MODEL];

  const now = Date.now();
  const ready = preferred.filter((m) => (modelCooldownUntil.get(m) ?? 0) <= now);
  const cooling = preferred.filter((m) => (modelCooldownUntil.get(m) ?? 0) > now);
  return [...ready, ...cooling];
}

export function classifyError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    lower.includes('403')
  ) {
    return {
      status: 403,
      message: 'Your Gemini API key was rejected or lacks access. Please check your environment configuration.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Rate limit or quota reached for the Gemini API. Wait a moment and try again.',
    };
  }
  if (isTransientOverloadError(err)) {
    return {
      status: 503,
      message: 'Gemini is temporarily busy. Please try again in a moment.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: 'The configured AI model is temporarily unavailable. Please try again later.',
    };
  }
  return {
    status: 502,
    message: 'Unable to reach Gemini right now. Please try again.',
  };
}

export function validateAndNormalizeMessages(raw: unknown): TurnStep[] | { error: string } {
  if (!Array.isArray(raw) || raw.length === 0) {
    return { error: 'At least one message is required.' };
  }
  if (raw.length > 60) {
    return { error: 'Conversation slice exceeds the maximum length.' };
  }

  const steps: TurnStep[] = [];

  for (const item of raw as IncomingMessageInput[]) {
    if (!item || typeof item !== 'object') {
      return { error: 'Invalid message format.' };
    }
    const role = item.role;
    const text = typeof item.content === 'string' ? item.content.slice(0, 50000) : '';

    if (role === 'user') {
      const blocks: ContentBlock[] = [];
      if (Array.isArray(item.attachments)) {
        if (item.attachments.length > 4) {
          return { error: 'You can attach up to 4 images per message.' };
        }
        for (const att of item.attachments as IncomingAttachment[]) {
          if (!att || typeof att !== 'object') continue;
          const mimeType = typeof att.mimeType === 'string' ? att.mimeType : '';
          const data = typeof att.data === 'string' ? att.data : '';
          if (!data) continue;
          if (!ALLOWED_MIME_TYPES.has(mimeType)) {
            return { error: 'Only PNG, JPEG, WebP, and GIF images are supported.' };
          }
          if (data.length > 6_000_000) {
            return { error: 'Each attached image must be 4 MB or smaller.' };
          }
          blocks.push({
            type: 'image',
            mime_type: mimeType,
            data,
          });
        }
      }
      if (text.trim().length > 0) {
        blocks.push({ type: 'text', text });
      }
      if (blocks.length > 0) {
        steps.push({ type: 'user_input', content: blocks });
      }
    } else if (role === 'assistant') {
      if (text.trim().length > 0) {
        steps.push({
          type: 'model_output',
          content: [{ type: 'text', text }],
        });
      }
    } else {
      return { error: 'Unsupported message role.' };
    }
  }

  if (steps.length === 0 || steps[steps.length - 1].type !== 'user_input') {
    return { error: 'The latest message must come from the user.' };
  }

  return steps;
}

async function openAndStreamModel(params: {
  ai: GoogleGenAI;
  model: string;
  input: string | TurnStep[];
  systemInstruction?: string;
  thinkingLevel: (typeof THINKING_LEVEL_MAP)[ThinkingDepthKey];
  timeoutMs: number;
  isClientClosed: () => boolean;
  onChunk: (text: string) => void;
}): Promise<{ emittedText: boolean }> {
  const { ai, model, input, systemInstruction, thinkingLevel, timeoutMs, isClientClosed, onChunk } = params;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
    controller.abort(new Error(`Timeout waiting for ${model}`));
  }, timeoutMs);

  let emittedText = false;

  try {
    const stream = await ai.interactions.create(
      {
        model,
        input: input as Parameters<typeof ai.interactions.create>[0]['input'],
        ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
        generation_config: { thinking_level: thinkingLevel },
        stream: true,
        store: false,
      },
      { signal: controller.signal },
    );

    for await (const event of stream) {
      if (isClientClosed()) {
        controller.abort();
        break;
      }
      if (
        event.event_type === 'step.delta' &&
        event.delta &&
        event.delta.type === 'text' &&
        event.delta.text
      ) {
        if (!emittedText && timer) {
          clearTimeout(timer);
          timer = null;
        }
        emittedText = true;
        onChunk(event.delta.text);
      }
    }

    return { emittedText };
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

export async function handleChatStream(params: {
  body: {
    messages?: unknown;
    systemInstruction?: unknown;
    thinkingDepth?: unknown;
  };
  isClientClosed: () => boolean;
  writeSseEvent: (payload: Record<string, unknown>) => void;
}): Promise<{ preStreamError?: { status: number; error: string } }> {
  const ai = createGeminiClient();
  if (!ai) {
    return {
      preStreamError: {
        status: 503,
        error: 'Gemini API key is not configured. Please set GEMINI_API_KEY in your environment variables.',
      },
    };
  }

  const normalized = validateAndNormalizeMessages(params.body?.messages);
  if ('error' in normalized) {
    return {
      preStreamError: { status: 400, error: normalized.error },
    };
  }

  const systemInstruction =
    typeof params.body?.systemInstruction === 'string' && params.body.systemInstruction.trim().length > 0
      ? params.body.systemInstruction.trim().slice(0, 4000)
      : undefined;

  const rawDepth =
    typeof params.body?.thinkingDepth === 'string' ? params.body.thinkingDepth : 'balanced';
  const depthKey: ThinkingDepthKey =
    rawDepth in THINKING_LEVEL_MAP ? (rawDepth as ThinkingDepthKey) : 'balanced';
  const thinkingLevel = THINKING_LEVEL_MAP[depthKey];

  const input =
    normalized.length === 1 &&
    normalized[0].type === 'user_input' &&
    normalized[0].content.length === 1 &&
    normalized[0].content[0].type === 'text'
      ? normalized[0].content[0].text
      : normalized;

  const candidates = getModelCandidates(depthKey);
  let lastError: unknown = null;
  let emittedAnyText = false;

  for (let i = 0; i < candidates.length; i += 1) {
    if (params.isClientClosed()) break;
    const model = candidates[i];
    const isLast = i === candidates.length - 1;
    const timeoutMs = isLast ? 25000 : FIRST_EVENT_TIMEOUT_MS;

    try {
      const result = await openAndStreamModel({
        ai,
        model,
        input,
        systemInstruction,
        thinkingLevel,
        timeoutMs,
        isClientClosed: params.isClientClosed,
        onChunk: (text) => {
          emittedAnyText = true;
          params.writeSseEvent({ type: 'chunk', text });
        },
      });
      if (result.emittedText || params.isClientClosed()) {
        lastError = null;
        break;
      }
    } catch (err) {
      lastError = err;
      const shouldFailover = !emittedAnyText && !isLast && isTransientOverloadError(err);
      if (shouldFailover) {
        modelCooldownUntil.set(model, Date.now() + OVERLOAD_COOLDOWN_MS);
        console.warn(
          `[api/chat] ${model} overloaded/slow, switching to fallback:`,
          err instanceof Error ? err.message : err,
        );
        continue;
      }
      break;
    }
  }

  if (lastError && !params.isClientClosed()) {
    const classified = classifyError(lastError);
    console.error(
      '[api/chat] Gemini request failed:',
      classified.status,
      lastError instanceof Error ? lastError.message : lastError,
    );
    params.writeSseEvent({ type: 'error', error: classified.message });
  } else if (!params.isClientClosed()) {
    params.writeSseEvent({ type: 'done' });
  }

  return {};
}
