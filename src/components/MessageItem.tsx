import { useState } from 'react';
import { AlertCircle, Check, Copy, RotateCw } from 'lucide-react';
import {
  formatTimeLabel,
  getThinkingLabel,
  type ChatMessage,
} from '../utils/chatUtils';
import { MarkdownRenderer } from './MarkdownRenderer';

interface MessageItemProps {
  message: ChatMessage;
  isStreaming?: boolean;
  isLastAssistant?: boolean;
  onCopy: (content: string) => void;
  onRegenerate?: () => void;
  onRetry?: () => void;
}

export function MessageItem({
  message,
  isStreaming,
  isLastAssistant,
  onCopy,
  onRegenerate,
  onRetry,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    onCopy(message.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  if (message.role === 'user') {
    return (
      <article aria-label="Your message" className="flex flex-col items-end">
        {message.attachments && message.attachments.length > 0 ? (
          <div className="mb-2 flex flex-wrap justify-end gap-2">
            {message.attachments.map((att) =>
              att.data ? (
                <img
                  key={att.id}
                  src={`data:${att.mimeType};base64,${att.data}`}
                  alt={`Attached image: ${att.name}`}
                  className="max-h-56 max-w-[260px] rounded-xl border border-[#e3dfd7] object-cover dark:border-[#302e2a]"
                />
              ) : (
                <div
                  key={att.id}
                  className="rounded-lg border border-[#e3dfd7] bg-[#f2f0ec] px-3 py-1.5 text-xs text-[#5c5852] dark:border-[#302e2a] dark:bg-[#23211e] dark:text-[#a8a29a]"
                >
                  {att.name}
                </div>
              ),
            )}
          </div>
        ) : null}

        {message.content.trim() ? (
          <div className="max-w-[82%] rounded-2xl bg-[#efece6] px-4 py-3 text-[15.5px] leading-7 text-[#1c1b19] whitespace-pre-wrap dark:bg-[#252320] dark:text-[#f2f0ec]">
            {message.content}
          </div>
        ) : null}
      </article>
    );
  }

  return (
    <article aria-label="Relay response" className="group flex flex-col items-start">
      <div className="w-full min-w-0">
        {message.error ? (
          <div
            role="alert"
            className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#e5c5c5] bg-[#fbf3f3] px-4 py-3.5 text-[14px] text-[#842020] dark:border-[#532e2e] dark:bg-[#241919] dark:text-[#f5aaa3]"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="leading-6">{message.error}</p>
            </div>
            {onRetry ? (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#d9b2b2] bg-white px-3 text-[13px] font-medium text-[#7c1d1d] transition-colors hover:bg-[#f6e8e8] dark:border-[#6a3b3b] dark:bg-[#312121] dark:text-[#f7c1bc] dark:hover:bg-[#3e2929]"
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            ) : null}
          </div>
        ) : isStreaming && !message.content ? (
          <div className="flex items-center gap-2 py-1 text-[14.5px] text-[#66625a] dark:text-[#9c968d]">
            <span>Thinking</span>
            <span className="relay-caret" aria-hidden="true" />
          </div>
        ) : (
          <MarkdownRenderer content={message.content} streaming={isStreaming} />
        )}
      </div>

      {!isStreaming && !message.error && message.content.trim() ? (
        <div className="mt-2 flex flex-wrap items-center gap-3 text-[12px] text-[#6e6a63] dark:text-[#8f8980]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleCopy}
              aria-label={copied ? 'Copied response' : 'Copy response'}
              className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-[#635e56] transition-colors hover:bg-[#efece6] hover:text-[#1c1b19] dark:text-[#9c968d] dark:hover:bg-[#24221f] dark:hover:text-[#f2f0ec]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>

            {isLastAssistant && onRegenerate ? (
              <button
                type="button"
                onClick={onRegenerate}
                aria-label="Regenerate response"
                className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-[#635e56] transition-colors hover:bg-[#efece6] hover:text-[#1c1b19] dark:text-[#9c968d] dark:hover:bg-[#24221f] dark:hover:text-[#f2f0ec]"
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Regenerate</span>
              </button>
            ) : null}
          </div>

          <span aria-hidden="true" className="text-[#c5c0b8] dark:text-[#423f3a]">
            ·
          </span>
          <span className="tabular-nums">{formatTimeLabel(message.createdAt)}</span>
          {message.thinkingDepth ? (
            <>
              <span aria-hidden="true" className="text-[#c5c0b8] dark:text-[#423f3a]">
                ·
              </span>
              <span>{getThinkingLabel(message.thinkingDepth)}</span>
            </>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
