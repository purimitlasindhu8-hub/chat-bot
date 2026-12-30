import { ChatSettings, ChatThread, DEFAULT_SETTINGS } from './chatUtils';

const THREADS_KEY = 'relay_chat_threads_v1';
const SETTINGS_KEY = 'relay_chat_settings_v1';
const ACTIVE_THREAD_KEY = 'relay_active_thread_v1';

export function loadThreads(): ChatThread[] {
  try {
    const raw = localStorage.getItem(THREADS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ChatThread =>
        item &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        Array.isArray(item.messages) &&
        typeof item.createdAt === 'number' &&
        typeof item.updatedAt === 'number',
    );
  } catch {
    return [];
  }
}

export function saveThreads(threads: ChatThread[]): boolean {
  try {
    // Strip oversized image payloads if localStorage quota is approached
    localStorage.setItem(THREADS_KEY, JSON.stringify(threads));
    return true;
  } catch {
    try {
      const compact = threads.map((t) => ({
        ...t,
        messages: t.messages.map((m) => ({
          ...m,
          attachments: m.attachments?.map((a) => ({ ...a, data: '' })),
        })),
      }));
      localStorage.setItem(THREADS_KEY, JSON.stringify(compact));
      return true;
    } catch {
      return false;
    }
  }
}

export function loadSettings(): ChatSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ChatSettings>;
    return {
      preset: parsed.preset ?? DEFAULT_SETTINGS.preset,
      thinkingDepth: parsed.thinkingDepth ?? DEFAULT_SETTINGS.thinkingDepth,
      customInstructions:
        typeof parsed.customInstructions === 'string' ? parsed.customInstructions : '',
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: ChatSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors for preferences
  }
}

export function loadActiveThreadId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_THREAD_KEY);
  } catch {
    return null;
  }
}

export function saveActiveThreadId(id: string | null): void {
  try {
    if (id) {
      localStorage.setItem(ACTIVE_THREAD_KEY, id);
    } else {
      localStorage.removeItem(ACTIVE_THREAD_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}
