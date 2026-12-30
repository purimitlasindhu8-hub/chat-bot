import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  Menu,
  PanelLeftOpen,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { Composer } from './components/Composer';
import { MessageItem } from './components/MessageItem';
import { SettingsPanel } from './components/SettingsPanel';
import { Sidebar } from './components/Sidebar';
import { WelcomeScreen } from './components/WelcomeScreen';
import {
  ASSISTANT_PRESETS,
  buildSystemInstruction,
  createId,
  deriveThreadTitle,
  formatTranscriptMarkdown,
  sanitizeMessagesForApi,
  type ChatMessage,
  type ChatSettings,
  type ChatThread,
  type ImageAttachment,
} from './utils/chatUtils';
import {
  loadActiveThreadId,
  loadSettings,
  loadThreads,
  saveActiveThreadId,
  saveSettings,
  saveThreads,
} from './utils/storage';

interface StreamEventPayload {
  type?: string;
  text?: string;
  error?: string;
}

export default function App() {
  const [threads, setThreads] = useState<ChatThread[]>(() => loadThreads());
  const [activeThreadId, setActiveThreadId] = useState<string | null>(() => {
    const saved = loadActiveThreadId();
    const existing = loadThreads();
    return saved && existing.some((t) => t.id === saved) ? saved : null;
  });
  const [settings, setSettings] = useState<ChatSettings>(() => loadSettings());

  const [composerText, setComposerText] = useState('');
  const [attachments, setAttachments] = useState<ImageAttachment[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [sidebarOpenDesktop, setSidebarOpenDesktop] = useState(true);
  const [sidebarOpenMobile, setSidebarOpenMobile] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exported, setExported] = useState(false);

  const [streamingState, setStreamingState] = useState<{
    threadId: string;
    messageId: string;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const shouldStickToBottomRef = useRef(true);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) ?? null,
    [threads, activeThreadId],
  );

  const activePresetLabel = useMemo(
    () => ASSISTANT_PRESETS.find((p) => p.id === settings.preset)?.label ?? 'Balanced',
    [settings.preset],
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveThreads(threads);
  }, [threads]);

  useEffect(() => {
    saveActiveThreadId(activeThreadId);
  }, [activeThreadId]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    shouldStickToBottomRef.current = distance < 120;
  }, []);

  useEffect(() => {
    if (shouldStickToBottomRef.current && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  }, [activeThread?.messages.length, streamingState, activeThread?.messages.at(-1)?.content]);

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreamingState(null);
  }, []);

  const updateAssistantMessage = useCallback(
    (threadId: string, messageId: string, updater: (msg: ChatMessage) => ChatMessage) => {
      setThreads((prev) =>
        prev.map((thread) => {
          if (thread.id !== threadId) return thread;
          return {
            ...thread,
            updatedAt: Date.now(),
            messages: thread.messages.map((msg) =>
              msg.id === messageId ? updater(msg) : msg,
            ),
          };
        }),
      );
    },
    [],
  );

  const runAssistantStream = useCallback(
    async (
      threadId: string,
      historyMessages: ChatMessage[],
      currentSettings: ChatSettings,
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const assistantMsgId = createId('msg');
      const placeholder: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        thinkingDepth: currentSettings.thinkingDepth,
      };

      setThreads((prev) =>
        prev.map((t) =>
          t.id === threadId
            ? { ...t, messages: [...t.messages, placeholder], updatedAt: Date.now() }
            : t,
        ),
      );
      setStreamingState({ threadId, messageId: assistantMsgId });
      shouldStickToBottomRef.current = true;

      try {
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            messages: sanitizeMessagesForApi(historyMessages),
            systemInstruction: buildSystemInstruction(currentSettings),
            thinkingDepth: currentSettings.thinkingDepth,
          }),
        });

        if (!response.ok) {
          let errMsg = `Request failed (${response.status}).`;
          try {
            const errJson = (await response.json()) as { error?: string };
            if (errJson?.error) {
              errMsg = errJson.error;
            }
          } catch {
            // Fall back to default status message
          }
          updateAssistantMessage(threadId, assistantMsgId, (msg) => ({
            ...msg,
            error: errMsg,
          }));
          return;
        }

        const reader = response.body?.getReader();
        if (!reader) {
          updateAssistantMessage(threadId, assistantMsgId, (msg) => ({
            ...msg,
            error: 'Streaming is unavailable in this browser.',
          }));
          return;
        }

        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';
        let receivedError: string | null = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const payloadStr = line.slice(5).trim();
            if (!payloadStr) continue;

            let event: StreamEventPayload;
            try {
              event = JSON.parse(payloadStr) as StreamEventPayload;
            } catch {
              continue;
            }

            if (event.type === 'chunk' && typeof event.text === 'string') {
              accumulated += event.text;
              const nextContent = accumulated;
              updateAssistantMessage(threadId, assistantMsgId, (msg) => ({
                ...msg,
                content: nextContent,
              }));
            } else if (event.type === 'error' && event.error) {
              receivedError = event.error;
            }
          }
        }

        if (receivedError && !accumulated) {
          updateAssistantMessage(threadId, assistantMsgId, (msg) => ({
            ...msg,
            error: receivedError ?? 'Something went wrong while generating a reply.',
          }));
        } else if (receivedError && accumulated) {
          updateAssistantMessage(threadId, assistantMsgId, (msg) => ({
            ...msg,
            content: `${accumulated}\n\n_(Stream interrupted: ${receivedError})_`,
          }));
        } else if (!accumulated.trim()) {
          updateAssistantMessage(threadId, assistantMsgId, (msg) => ({
            ...msg,
            error: 'No response was returned. Please try again.',
          }));
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        updateAssistantMessage(threadId, assistantMsgId, (msg) => ({
          ...msg,
          error:
            err instanceof Error
              ? err.message
              : 'Network error while reaching the server. Please try again.',
        }));
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setStreamingState(null);
        }
      }
    },
    [updateAssistantMessage],
  );

  const sendMessage = useCallback(
    (overrideText?: string) => {
      const text = (overrideText ?? composerText).trim();
      const currentAttachments = overrideText !== undefined ? [] : attachments;

      if (!text && currentAttachments.length === 0) return;
      if (streamingState) return;

      setValidationError(null);
      if (overrideText === undefined) {
        setComposerText('');
        setAttachments([]);
      }

      const now = Date.now();
      const userMsg: ChatMessage = {
        id: createId('msg'),
        role: 'user',
        content: text,
        attachments: currentAttachments.length > 0 ? currentAttachments : undefined,
        createdAt: now,
      };

      if (activeThread) {
        const updatedHistory = [...activeThread.messages, userMsg];
        const nextTitle =
          activeThread.titleLocked || activeThread.messages.length > 0
            ? activeThread.title
            : deriveThreadTitle(text || 'Image chat');

        setThreads((prev) =>
          prev.map((t) =>
            t.id === activeThread.id
              ? {
                  ...t,
                  title: nextTitle,
                  messages: updatedHistory,
                  updatedAt: now,
                }
              : t,
          ),
        );

        void runAssistantStream(activeThread.id, updatedHistory, settings);
      } else {
        const newThreadId = createId('thread');
        const newThread: ChatThread = {
          id: newThreadId,
          title: deriveThreadTitle(text || 'Image chat'),
          messages: [userMsg],
          createdAt: now,
          updatedAt: now,
        };

        setThreads((prev) => [newThread, ...prev]);
        setActiveThreadId(newThreadId);

        void runAssistantStream(newThreadId, [userMsg], settings);
      }
    },
    [activeThread, attachments, composerText, runAssistantStream, settings, streamingState],
  );

  const handleRegenerate = useCallback(
    (targetAssistantId: string) => {
      if (!activeThread || streamingState) return;
      const idx = activeThread.messages.findIndex((m) => m.id === targetAssistantId);
      if (idx === -1) return;

      const historyBefore = activeThread.messages.slice(0, idx);
      if (historyBefore.length === 0) return;

      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id
            ? { ...t, messages: historyBefore, updatedAt: Date.now() }
            : t,
        ),
      );

      void runAssistantStream(activeThread.id, historyBefore, settings);
    },
    [activeThread, runAssistantStream, settings, streamingState],
  );

  const handleNewChat = useCallback(() => {
    stopStreaming();
    setActiveThreadId(null);
    setComposerText('');
    setAttachments([]);
    setValidationError(null);
  }, [stopStreaming]);

  const handleSelectThread = useCallback(
    (id: string) => {
      if (id === activeThreadId) return;
      stopStreaming();
      setActiveThreadId(id);
      setValidationError(null);
      shouldStickToBottomRef.current = true;
    },
    [activeThreadId, stopStreaming],
  );

  const handleRenameThread = useCallback((id: string, title: string) => {
    setThreads((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, title, titleLocked: true } : t,
      ),
    );
  }, []);

  const handleDeleteThread = useCallback(
    (id: string) => {
      if (streamingState?.threadId === id) {
        stopStreaming();
      }
      setThreads((prev) => prev.filter((t) => t.id !== id));
      if (activeThreadId === id) {
        setActiveThreadId(null);
      }
    },
    [activeThreadId, stopStreaming, streamingState?.threadId],
  );

  const handleClearAllThreads = useCallback(() => {
    stopStreaming();
    setThreads([]);
    setActiveThreadId(null);
    setValidationError(null);
  }, [stopStreaming]);

  const handleToggleTheme = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      theme: prev.theme === 'light' ? 'dark' : 'light',
    }));
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<ChatSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleCopyText = useCallback((text: string) => {
    try {
      void navigator.clipboard.writeText(text);
    } catch {
      // Clipboard API may be unavailable
    }
  }, []);

  const handleExport = useCallback(() => {
    if (!activeThread || activeThread.messages.length === 0) return;
    const markdown = formatTranscriptMarkdown(activeThread);
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const slug =
      activeThread.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'relay-chat';
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${slug}.md`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setExported(true);
    window.setTimeout(() => setExported(false), 1800);
  }, [activeThread]);

  const lastAssistantId = useMemo(() => {
    if (!activeThread) return null;
    for (let i = activeThread.messages.length - 1; i >= 0; i -= 1) {
      if (activeThread.messages[i].role === 'assistant') {
        return activeThread.messages[i].id;
      }
    }
    return null;
  }, [activeThread]);

  const isStreaming = streamingState !== null;

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#faf9f7] text-[#1c1b19] dark:bg-[#141312] dark:text-[#f2f0ec]">
      {/* Sidebar (desktop rail + mobile slide-over drawer) */}
      <Sidebar
        threads={threads}
        activeThreadId={activeThreadId}
        theme={settings.theme}
        desktopOpen={sidebarOpenDesktop}
        mobileOpen={sidebarOpenMobile}
        onCloseMobile={() => setSidebarOpenMobile(false)}
        onCollapseDesktop={() => setSidebarOpenDesktop(false)}
        onNewChat={handleNewChat}
        onSelectThread={handleSelectThread}
        onRenameThread={handleRenameThread}
        onDeleteThread={handleDeleteThread}
        onClearAllThreads={handleClearAllThreads}
        onToggleTheme={handleToggleTheme}
      />

      {/* Main chat column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar — compact, single-row */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#e8e4dc] bg-[#faf9f7]/95 px-4 sm:px-6 dark:border-[#24221f] dark:bg-[#141312]/95">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpenMobile(true)}
              aria-label="Open sidebar"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#5c5852] transition-colors hover:bg-[#efece6] hover:text-[#1c1b19] md:hidden dark:text-[#9c968d] dark:hover:bg-[#22201d] dark:hover:text-[#f2f0ec]"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            {!sidebarOpenDesktop ? (
              <button
                type="button"
                onClick={() => setSidebarOpenDesktop(true)}
                aria-label="Expand sidebar"
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#5c5852] transition-colors hover:bg-[#efece6] hover:text-[#1c1b19] md:inline-flex dark:text-[#9c968d] dark:hover:bg-[#22201d] dark:hover:text-[#f2f0ec]"
              >
                <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}

            <div className="min-w-0">
              {activeThread ? (
                <span className="block truncate text-[15px] font-semibold text-[#171614] dark:text-[#f5f3ef]">
                  {activeThread.title}
                </span>
              ) : (
                <span
                  className={`font-display text-[19px] font-medium tracking-tight text-[#171614] whitespace-nowrap dark:text-[#f5f3ef] ${
                    sidebarOpenDesktop ? 'md:hidden' : ''
                  }`}
                >
                  Relay
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {activeThread && activeThread.messages.length > 0 ? (
              <button
                type="button"
                onClick={handleExport}
                aria-label="Export conversation as Markdown"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-[#55514b] whitespace-nowrap shrink-0 transition-colors hover:bg-[#efece6] hover:text-[#1c1b19] dark:text-[#a8a29a] dark:hover:bg-[#22201d] dark:hover:text-[#f2f0ec]"
              >
                {exported ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Exported</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Export</span>
                  </>
                )}
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open chat preferences"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#e2ded7] bg-white px-3 text-[13px] font-medium text-[#2f2c28] whitespace-nowrap shrink-0 transition-colors hover:bg-[#f4f2ee] dark:border-[#2c2a26] dark:bg-[#1c1b19] dark:text-[#e6e2dc] dark:hover:bg-[#24221f]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{activePresetLabel}</span>
            </button>
          </div>
        </header>

        {/* Scrollable chat area */}
        <main
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="subtle-scroll flex flex-1 flex-col overflow-y-auto"
        >
          {!activeThread || activeThread.messages.length === 0 ? (
            <WelcomeScreen onPickPrompt={(prompt) => sendMessage(prompt)} />
          ) : (
            <div className="mx-auto w-full max-w-[780px] flex-1 space-y-7 px-4 py-8 sm:px-6">
              {activeThread.messages.map((msg) => {
                const isMsgStreaming =
                  streamingState?.threadId === activeThread.id &&
                  streamingState?.messageId === msg.id;
                const isLastAssistant = msg.id === lastAssistantId;

                return (
                  <MessageItem
                    key={msg.id}
                    message={msg}
                    isStreaming={isMsgStreaming}
                    isLastAssistant={isLastAssistant}
                    onCopy={handleCopyText}
                    onRegenerate={
                      isLastAssistant ? () => handleRegenerate(msg.id) : undefined
                    }
                    onRetry={
                      msg.error ? () => handleRegenerate(msg.id) : undefined
                    }
                  />
                );
              })}
            </div>
          )}
        </main>

        {/* Inline validation error above composer */}
        {validationError ? (
          <div className="mx-auto w-full max-w-[780px] px-4 sm:px-6">
            <div
              role="alert"
              className="mb-1 flex items-center justify-between gap-2 rounded-lg border border-[#e5c5c5] bg-[#fbf3f3] px-3 py-2 text-[13px] text-[#842020] dark:border-[#532e2e] dark:bg-[#241919] dark:text-[#f5aaa3]"
            >
              <span>{validationError}</span>
              <button
                type="button"
                onClick={() => setValidationError(null)}
                aria-label="Dismiss error"
                className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-[#f0dada] dark:hover:bg-[#3a2222]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Composer */}
        <Composer
          value={composerText}
          onChange={setComposerText}
          attachments={attachments}
          onAttachmentsChange={setAttachments}
          thinkingDepth={settings.thinkingDepth}
          onThinkingDepthChange={(depth) =>
            handleUpdateSettings({ thinkingDepth: depth })
          }
          isStreaming={isStreaming}
          onSubmit={() => sendMessage()}
          onStop={stopStreaming}
          onValidationError={setValidationError}
        />
      </div>

      {/* Preferences dialog */}
      <SettingsPanel
        open={settingsOpen}
        settings={settings}
        onUpdate={handleUpdateSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
