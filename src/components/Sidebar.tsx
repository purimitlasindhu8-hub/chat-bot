import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Moon,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import {
  filterThreads,
  groupThreadsByDate,
  type ChatThread,
} from '../utils/chatUtils';

interface SidebarProps {
  threads: ChatThread[];
  activeThreadId: string | null;
  theme: 'light' | 'dark';
  desktopOpen: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onCollapseDesktop: () => void;
  onNewChat: () => void;
  onSelectThread: (id: string) => void;
  onRenameThread: (id: string, title: string) => void;
  onDeleteThread: (id: string) => void;
  onClearAllThreads: () => void;
  onToggleTheme: () => void;
}

export function Sidebar({
  threads,
  activeThreadId,
  theme,
  desktopOpen,
  mobileOpen,
  onCloseMobile,
  onCollapseDesktop,
  onNewChat,
  onSelectThread,
  onRenameThread,
  onDeleteThread,
  onClearAllThreads,
  onToggleTheme,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editingId && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [editingId]);

  const filtered = filterThreads(threads, searchQuery);
  const groups = groupThreadsByDate(filtered);

  const commitRename = () => {
    if (!editingId) return;
    const trimmed = draftTitle.trim();
    if (trimmed) {
      onRenameThread(editingId, trimmed);
    }
    setEditingId(null);
    setDraftTitle('');
  };

  const handleStartRename = (thread: ChatThread) => {
    setEditingId(thread.id);
    setDraftTitle(thread.title);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#f2f0ec] text-[#1c1b19] dark:bg-[#191816] dark:text-[#f2f0ec]">
      {/* Brand header */}
      <div className="flex h-14 shrink-0 items-center justify-between px-4">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="font-display text-[21px] font-medium tracking-tight text-[#171614] whitespace-nowrap shrink-0 transition-opacity hover:opacity-80 dark:text-[#f5f3ef]"
        >
          Relay
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onCollapseDesktop}
            aria-label="Collapse sidebar"
            className="hidden h-8 w-8 items-center justify-center rounded-lg text-[#5c5852] transition-colors hover:bg-[#e5e2dc] hover:text-[#1c1b19] md:inline-flex dark:text-[#9f998f] dark:hover:bg-[#272522] dark:hover:text-[#f2f0ec]"
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#5c5852] transition-colors hover:bg-[#e5e2dc] hover:text-[#1c1b19] md:hidden dark:text-[#9f998f] dark:hover:bg-[#272522] dark:hover:text-[#f2f0ec]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Primary New chat CTA */}
      <div className="px-3 pb-2.5">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="flex h-10 w-full items-center gap-2 rounded-lg bg-[#185d57] px-3.5 text-sm font-medium text-white transition-colors hover:bg-[#134a45] dark:bg-[#2a7d75] dark:hover:bg-[#329188]"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">New chat</span>
        </button>
      </div>

      {/* Search threads */}
      <div className="px-3 pb-3">
        <label htmlFor="thread-search" className="sr-only">
          Search conversations
        </label>
        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#78736b] dark:text-[#868077]"
            aria-hidden="true"
          />
          <input
            id="thread-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats"
            className="h-9 w-full rounded-lg border border-[#e0dcd5] bg-[#faf9f7] pl-8 pr-3 text-[13px] text-[#1c1b19] placeholder-[#78736b] transition-colors focus:border-[#185d57] focus:outline-none dark:border-[#2e2c28] dark:bg-[#141312] dark:text-[#f2f0ec] dark:placeholder-[#7d776f] dark:focus:border-[#4aa39a]"
          />
        </div>
      </div>

      {/* Conversation list */}
      <nav
        aria-label="Conversation history"
        className="subtle-scroll flex-1 overflow-y-auto px-2 pb-4"
      >
        {threads.length === 0 ? (
          <p className="px-3 py-6 text-center text-[13px] leading-5 text-[#6e6a63] dark:text-[#8f8980]">
            Your saved conversations will appear here.
          </p>
        ) : groups.length === 0 ? (
          <div className="px-3 py-6 text-center">
            <p className="text-[13px] text-[#6e6a63] dark:text-[#8f8980]">
              No chats match “{searchQuery}”.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-2 text-xs font-medium text-[#185d57] underline underline-offset-2 dark:text-[#66bdb3]"
            >
              Clear search
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {groups.map((group) => (
              <div key={group.label}>
                <h2 className="px-2.5 pb-1.5 text-[12px] font-medium text-[#6e6a63] dark:text-[#8f8980]">
                  {group.label}
                </h2>
                <ul className="space-y-0.5">
                  {group.threads.map((thread) => {
                    const isActive = thread.id === activeThreadId;
                    const isEditing = editingId === thread.id;

                    return (
                      <li key={thread.id} className="group relative">
                        {isEditing ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              commitRename();
                            }}
                            className="flex items-center gap-1 rounded-lg bg-white px-2 py-1 ring-1 ring-[#185d57] dark:bg-[#24221f] dark:ring-[#4aa39a]"
                          >
                            <label htmlFor={`rename-${thread.id}`} className="sr-only">
                              Rename conversation
                            </label>
                            <input
                              id={`rename-${thread.id}`}
                              ref={renameInputRef}
                              type="text"
                              value={draftTitle}
                              onChange={(e) => setDraftTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  setEditingId(null);
                                  setDraftTitle('');
                                }
                              }}
                              onBlur={commitRename}
                              maxLength={80}
                              className="h-7 flex-1 bg-transparent text-[13.5px] text-[#1c1b19] focus:outline-none dark:text-[#f2f0ec]"
                            />
                            <button
                              type="submit"
                              aria-label="Save title"
                              onMouseDown={(e) => e.preventDefault()}
                              className="inline-flex h-6 w-6 items-center justify-center rounded text-[#185d57] hover:bg-[#efece6] dark:text-[#66bdb3] dark:hover:bg-[#312e2a]"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </form>
                        ) : (
                          <div
                            className={`flex items-center rounded-lg transition-colors ${
                              isActive
                                ? 'bg-[#e4e0d9] text-[#171614] dark:bg-[#282622] dark:text-[#f7f5f2]'
                                : 'text-[#3c3934] hover:bg-[#eae7e1] dark:text-[#cfcac1] dark:hover:bg-[#22201d]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onSelectThread(thread.id);
                                onCloseMobile();
                              }}
                              aria-current={isActive ? 'page' : undefined}
                              className="min-w-0 flex-1 truncate px-2.5 py-2 text-left text-[13.5px] font-medium"
                            >
                              {thread.title}
                            </button>
                            <div
                              className={`flex shrink-0 items-center gap-0.5 pr-1 transition-opacity ${
                                isActive
                                  ? 'opacity-100'
                                  : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => handleStartRename(thread)}
                                aria-label={`Rename "${thread.title}"`}
                                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#635e56] transition-colors hover:bg-[#d8d3cb] hover:text-[#1c1b19] dark:text-[#9c968d] dark:hover:bg-[#34312c] dark:hover:text-[#f2f0ec]"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteThread(thread.id)}
                                aria-label={`Delete "${thread.title}"`}
                                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#635e56] transition-colors hover:bg-[#f2dede] hover:text-[#9e2626] dark:text-[#9c968d] dark:hover:bg-[#3d2424] dark:hover:text-[#f28b82]"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </nav>

      {/* Footer actions */}
      <div className="shrink-0 space-y-1 border-t border-[#e2ded7] px-3 py-3 dark:border-[#2a2824]">
        <button
          type="button"
          onClick={onToggleTheme}
          className="flex h-9 w-full items-center justify-between rounded-lg px-2.5 text-[13px] font-medium text-[#46423d] transition-colors hover:bg-[#e5e2dc] hover:text-[#1c1b19] dark:text-[#c7c2b9] dark:hover:bg-[#24221f] dark:hover:text-[#f2f0ec]"
        >
          <span>{theme === 'light' ? 'Dark mode' : 'Light mode'}</span>
          {theme === 'light' ? (
            <Moon className="h-4 w-4 text-[#635e56]" aria-hidden="true" />
          ) : (
            <Sun className="h-4 w-4 text-[#c7c2b9]" aria-hidden="true" />
          )}
        </button>

        {threads.length > 0 && !confirmClear ? (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="flex h-9 w-full items-center justify-between rounded-lg px-2.5 text-[13px] font-medium text-[#635e56] transition-colors hover:bg-[#ebe4df] hover:text-[#9e2626] dark:text-[#9c968d] dark:hover:bg-[#2f2322] dark:hover:text-[#f28b82]"
          >
            <span>Clear history</span>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}

        {confirmClear ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-[#e3c6c6] bg-[#faf2f2] px-2.5 py-2 dark:border-[#4b2d2d] dark:bg-[#241a1a]">
            <span className="text-[12px] font-medium text-[#8a2323] dark:text-[#f29b94]">
              Delete all?
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  onClearAllThreads();
                  setConfirmClear(false);
                }}
                className="rounded px-2 py-1 text-[12px] font-semibold text-[#8a2323] hover:bg-[#f0dada] dark:text-[#f6b1ab] dark:hover:bg-[#3a2222]"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded px-2 py-1 text-[12px] font-medium text-[#5c5852] hover:bg-[#ece9e4] dark:text-[#c7c2b9] dark:hover:bg-[#2f2d2a]"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar rail */}
      <aside
        aria-label="Sidebar"
        className={`hidden h-full shrink-0 overflow-hidden border-r border-[#e4e0d8] transition-[width] duration-200 md:block dark:border-[#292724] ${
          desktopOpen ? 'w-[268px]' : 'w-0 border-r-0'
        }`}
      >
        <div className="h-full w-[268px]">{sidebarContent}</div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <button
            type="button"
            aria-label="Close sidebar overlay"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/40"
          />
          <aside className="relative z-10 h-full w-[280px] max-w-[85vw] border-r border-[#e4e0d8] dark:border-[#292724]">
            {sidebarContent}
          </aside>
        </div>
      ) : null}
    </>
  );
}
