import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent } from 'react';
import { ArrowUp, Paperclip, Square, X } from 'lucide-react';
import {
  createId,
  MAX_ATTACHMENTS_PER_MESSAGE,
  validateImageMeta,
  type ImageAttachment,
  type ThinkingDepth,
} from '../utils/chatUtils';

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  attachments: ImageAttachment[];
  onAttachmentsChange: (attachments: ImageAttachment[]) => void;
  thinkingDepth: ThinkingDepth;
  onThinkingDepthChange: (depth: ThinkingDepth) => void;
  isStreaming: boolean;
  onSubmit: () => void;
  onStop: () => void;
  onValidationError: (message: string | null) => void;
}

const DEPTH_OPTIONS: Array<{ value: ThinkingDepth; label: string }> = [
  { value: 'quick', label: 'Quick' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'thorough', label: 'Thorough' },
];

export function Composer({
  value,
  onChange,
  attachments,
  onAttachmentsChange,
  thinkingDepth,
  onThinkingDepthChange,
  isStreaming,
  onSubmit,
  onStop,
  onValidationError,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  const canSend = !isStreaming && (value.trim().length > 0 || attachments.length > 0);

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const remaining = MAX_ATTACHMENTS_PER_MESSAGE - attachments.length;
    if (remaining <= 0) {
      onValidationError(`You can attach up to ${MAX_ATTACHMENTS_PER_MESSAGE} images per message.`);
      return;
    }

    const next: ImageAttachment[] = [];
    for (const file of files.slice(0, remaining)) {
      const check = validateImageMeta(file.type, file.size);
      if (!check.ok) {
        onValidationError(check.reason);
        continue;
      }

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });

      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
      if (!base64) continue;

      next.push({
        id: createId('img'),
        name: file.name || 'image',
        mimeType: check.mimeType,
        data: base64,
        sizeBytes: file.size,
      });
    }

    if (next.length > 0) {
      onValidationError(null);
      onAttachmentsChange([...attachments, ...next]);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      void processFiles(e.target.files);
      e.target.value = '';
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) {
      void processFiles(e.dataTransfer.files);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (canSend) {
        onSubmit();
      }
    }
  };

  const removeAttachment = (id: string) => {
    onAttachmentsChange(attachments.filter((a) => a.id !== id));
  };

  return (
    <div className="mx-auto w-full max-w-[780px] px-4 pb-4 pt-2 sm:px-6">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`rounded-2xl border bg-white transition-colors dark:bg-[#1c1b19] ${
          dragging
            ? 'border-[#185d57] ring-2 ring-[#185d57]/20 dark:border-[#4aa39a] dark:ring-[#4aa39a]/20'
            : 'border-[#dedad2] focus-within:border-[#185d57] dark:border-[#2e2c28] dark:focus-within:border-[#4aa39a]'
        }`}
      >
        {attachments.length > 0 ? (
          <div className="flex flex-wrap gap-2 px-3.5 pt-3">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="relative flex h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-[#e3dfd7] dark:border-[#34312c]"
              >
                <img
                  src={`data:${att.mimeType};base64,${att.data}`}
                  alt={att.name}
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => removeAttachment(att.id)}
                  aria-label={`Remove ${att.name}`}
                  className="absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#1c1b19]/80 text-white transition-colors hover:bg-[#1c1b19]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        ) : null}

        <label htmlFor="chat-composer" className="sr-only">
          Message Relay
        </label>
        <textarea
          id="chat-composer"
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Message Relay..."
          className="subtle-scroll block max-h-[200px] min-h-[52px] w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[15.5px] leading-6 text-[#1c1b19] placeholder-[#78736b] focus:outline-none dark:text-[#f2f0ec] dark:placeholder-[#7d776f]"
        />

        <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5 pt-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              multiple
              onChange={handleFileChange}
              className="hidden"
              tabIndex={-1}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach image"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#5c5852] transition-colors hover:bg-[#f2f0ec] hover:text-[#1c1b19] dark:text-[#9c968d] dark:hover:bg-[#282622] dark:hover:text-[#f2f0ec]"
            >
              <Paperclip className="h-4 w-4" aria-hidden="true" />
            </button>

            <div
              role="group"
              aria-label="Response depth"
              className="flex items-center rounded-lg bg-[#f2f0ec] p-0.5 dark:bg-[#24221f]"
            >
              {DEPTH_OPTIONS.map((option) => {
                const active = thinkingDepth === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => onThinkingDepthChange(option.value)}
                    aria-pressed={active}
                    className={`rounded-md px-2.5 py-1 text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-white text-[#171614] dark:bg-[#322f2b] dark:text-[#f5f3ef]'
                        : 'text-[#66625a] hover:text-[#1c1b19] dark:text-[#9c968d] dark:hover:text-[#ebe8e2]'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop generating"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#1c1b19] px-3 text-[13px] font-medium text-white transition-colors hover:bg-[#353330] dark:bg-[#ebe8e2] dark:text-[#161513] dark:hover:bg-white"
            >
              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSubmit}
              disabled={!canSend}
              aria-label="Send message"
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                canSend
                  ? 'bg-[#185d57] text-white hover:bg-[#134a45] dark:bg-[#2a7d75] dark:hover:bg-[#329188]'
                  : 'cursor-not-allowed bg-[#e6e3dd] text-[#9a958d] dark:bg-[#2a2824] dark:text-[#5d5952]'
              }`}
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <p className="mt-2 text-center text-[12px] text-[#736e66] dark:text-[#868077]">
        Relay can make mistakes. Double-check important details.
      </p>
    </div>
  );
}
