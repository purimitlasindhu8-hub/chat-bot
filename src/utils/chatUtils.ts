export type MessageRole = 'user' | 'assistant';

export type ThinkingDepth = 'quick' | 'balanced' | 'thorough';

export type AssistantPresetId = 'general' | 'concise' | 'writer' | 'coder' | 'tutor';

export interface ImageAttachment {
  id: string;
  name: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';
  data: string; // raw base64 without data URL prefix
  sizeBytes: number;
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  attachments?: ImageAttachment[];
  createdAt: number;
  thinkingDepth?: ThinkingDepth;
  error?: string;
}

export interface ChatThread {
  id: string;
  title: string;
  titleLocked?: boolean;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface ChatSettings {
  preset: AssistantPresetId;
  thinkingDepth: ThinkingDepth;
  customInstructions: string;
  theme: 'light' | 'dark';
}

export interface AssistantPreset {
  id: AssistantPresetId;
  label: string;
  description: string;
  systemInstruction: string;
}

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const;

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB
export const MAX_ATTACHMENTS_PER_MESSAGE = 4;

export const ASSISTANT_PRESETS: AssistantPreset[] = [
  {
    id: 'general',
    label: 'Balanced',
    description: 'Clear, helpful replies for everyday questions and tasks.',
    systemInstruction:
      'You are Relay, a calm, thoughtful, and capable AI assistant. Write clear, accurate, well-structured answers using natural prose and Markdown where helpful. Adapt length to the question: be direct for simple questions and thorough for complex ones.',
  },
  {
    id: 'concise',
    label: 'Concise',
    description: 'Short, direct answers with minimal filler.',
    systemInstruction:
      'You are Relay, a direct and concise AI assistant. Give the core answer immediately in as few words as needed while staying accurate. Use brief bullet points only when listing distinct items.',
  },
  {
    id: 'writer',
    label: 'Editorial',
    description: 'Polished drafting, editing, and tone refinement.',
    systemInstruction:
      'You are Relay, a sharp editorial writing partner. Favor natural, lucid phrasing with strong rhythm and clarity. Avoid clichés, hype, and unnecessary hedging. When editing user text, explain key improvements briefly after presenting the revision.',
  },
  {
    id: 'coder',
    label: 'Technical',
    description: 'Practical engineering help and clean code examples.',
    systemInstruction:
      'You are Relay, a senior software engineer. Provide clean, idiomatic, secure code in fenced code blocks with language tags. Explain trade-offs concisely and call out edge cases when relevant.',
  },
  {
    id: 'tutor',
    label: 'Tutor',
    description: 'Step-by-step explanations with concrete examples.',
    systemInstruction:
      'You are Relay, a patient and clear tutor. Break concepts down step by step using everyday analogies and concrete examples. End complex explanations with a brief check-in question or suggested next step.',
  },
];

export const DEFAULT_SETTINGS: ChatSettings = {
  preset: 'general',
  thinkingDepth: 'balanced',
  customInstructions: '',
  theme: 'light',
};

export interface StarterPrompt {
  id: string;
  label: string;
  prompt: string;
}

export const STARTER_PROMPTS: StarterPrompt[] = [
  {
    id: 'explain',
    label: 'Explain a concept clearly',
    prompt: 'Explain how public-key encryption works using a simple everyday analogy.',
  },
  {
    id: 'draft',
    label: 'Draft a crisp email',
    prompt: 'Help me write a short, polite follow-up email after a project kickoff meeting to align on next steps.',
  },
  {
    id: 'plan',
    label: 'Break down a goal',
    prompt: 'Create a practical 4-week study plan for learning TypeScript from scratch with 45 minutes a day.',
  },
  {
    id: 'code',
    label: 'Write a quick utility',
    prompt: 'Write a TypeScript function that debounces an async search call and handles cancellation cleanly.',
  },
];

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function deriveThreadTitle(text: string): string {
  const cleaned = text
    .replace(/\s+/g, ' ')
    .replace(/^["'`#>*\-\s]+/, '')
    .trim();

  if (!cleaned) {
    return 'New chat';
  }

  const maxLen = 48;
  if (cleaned.length <= maxLen) {
    return cleaned;
  }

  const truncated = cleaned.slice(0, maxLen);
  const lastSpace = truncated.lastIndexOf(' ');
  const cut = lastSpace > 20 ? truncated.slice(0, lastSpace) : truncated;
  return `${cut.replace(/[,.;:!?]+$/, '')}...`;
}

export interface ThreadGroup {
  label: 'Today' | 'Yesterday' | 'Previous 7 days' | 'Older';
  threads: ChatThread[];
}

export function groupThreadsByDate(
  threads: ChatThread[],
  nowMs: number = Date.now(),
): ThreadGroup[] {
  const startOfToday = new Date(nowMs);
  startOfToday.setHours(0, 0, 0, 0);
  const todayMs = startOfToday.getTime();
  const yesterdayMs = todayMs - 24 * 60 * 60 * 1000;
  const sevenDaysMs = todayMs - 7 * 24 * 60 * 60 * 1000;

  const sorted = [...threads].sort((a, b) => b.updatedAt - a.updatedAt);

  const buckets: Record<ThreadGroup['label'], ChatThread[]> = {
    Today: [],
    Yesterday: [],
    'Previous 7 days': [],
    Older: [],
  };

  for (const thread of sorted) {
    if (thread.updatedAt >= todayMs) {
      buckets.Today.push(thread);
    } else if (thread.updatedAt >= yesterdayMs) {
      buckets.Yesterday.push(thread);
    } else if (thread.updatedAt >= sevenDaysMs) {
      buckets['Previous 7 days'].push(thread);
    } else {
      buckets.Older.push(thread);
    }
  }

  const order: ThreadGroup['label'][] = ['Today', 'Yesterday', 'Previous 7 days', 'Older'];
  return order
    .filter((label) => buckets[label].length > 0)
    .map((label) => ({ label, threads: buckets[label] }));
}

export function filterThreads(threads: ChatThread[], query: string): ChatThread[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return threads;
  }

  return threads.filter((thread) => {
    if (thread.title.toLowerCase().includes(normalized)) {
      return true;
    }
    return thread.messages.some((msg) => msg.content.toLowerCase().includes(normalized));
  });
}

export function buildSystemInstruction(settings: ChatSettings): string {
  const preset =
    ASSISTANT_PRESETS.find((p) => p.id === settings.preset) ?? ASSISTANT_PRESETS[0];
  const custom = settings.customInstructions.trim();
  if (!custom) {
    return preset.systemInstruction;
  }
  return `${preset.systemInstruction}\n\nAdditional user preferences:\n${custom.slice(0, 2000)}`;
}

export function formatTimeLabel(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function formatTranscriptMarkdown(thread: ChatThread): string {
  const header = `# ${thread.title}\n\n_Exported from Relay on ${new Date(thread.updatedAt).toLocaleString()}_\n\n---\n`;
  const body = thread.messages
    .filter((m) => m.content.trim().length > 0 || (m.attachments?.length ?? 0) > 0)
    .map((m) => {
      const speaker = m.role === 'user' ? 'You' : 'Relay';
      const attachmentNote =
        m.attachments && m.attachments.length > 0
          ? `\n\n_Attached images: ${m.attachments.map((a) => a.name).join(', ')}_`
          : '';
      return `### ${speaker}\n\n${m.content.trim()}${attachmentNote}`;
    })
    .join('\n\n---\n\n');
  return `${header}\n${body}\n`;
}

export function isSafeUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

export function validateImageMeta(
  mimeType: string,
  sizeBytes: number,
): { ok: true; mimeType: ImageAttachment['mimeType'] } | { ok: false; reason: string } {
  const isAllowed = (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mimeType);
  if (!isAllowed) {
    return { ok: false, reason: 'Only PNG, JPEG, WebP, and GIF images are supported.' };
  }
  if (sizeBytes <= 0) {
    return { ok: false, reason: 'The selected image file is empty.' };
  }
  if (sizeBytes > MAX_IMAGE_BYTES) {
    return { ok: false, reason: 'Images must be 4 MB or smaller.' };
  }
  return { ok: true, mimeType: mimeType as ImageAttachment['mimeType'] };
}

export function getThinkingLabel(depth: ThinkingDepth): string {
  switch (depth) {
    case 'quick':
      return 'Quick';
    case 'balanced':
      return 'Balanced';
    case 'thorough':
      return 'Thorough';
  }
}

export function sanitizeMessagesForApi(messages: ChatMessage[]) {
  return messages
    .filter((m) => !m.error && (m.content.trim().length > 0 || (m.attachments?.length ?? 0) > 0))
    .slice(-40)
    .map((m) => ({
      role: m.role,
      content: m.content.slice(0, 50000),
      attachments:
        m.role === 'user' && m.attachments && m.attachments.length > 0
          ? m.attachments.slice(0, MAX_ATTACHMENTS_PER_MESSAGE).map((a) => ({
              mimeType: a.mimeType,
              data: a.data,
            }))
          : undefined,
    }));
}
