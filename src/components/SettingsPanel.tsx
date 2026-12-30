import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import {
  ASSISTANT_PRESETS,
  type AssistantPresetId,
  type ChatSettings,
  type ThinkingDepth,
} from '../utils/chatUtils';

interface SettingsPanelProps {
  open: boolean;
  settings: ChatSettings;
  onUpdate: (patch: Partial<ChatSettings>) => void;
  onClose: () => void;
}

const DEPTH_CHOICES: Array<{ id: ThinkingDepth; label: string; detail: string }> = [
  { id: 'quick', label: 'Quick', detail: 'Fastest replies for straightforward questions.' },
  { id: 'balanced', label: 'Balanced', detail: 'Thoughtful answers with responsive speed.' },
  { id: 'thorough', label: 'Thorough', detail: 'Deeper reasoning for complex problems.' },
];

export function SettingsPanel({ open, settings, onUpdate, onClose }: SettingsPanelProps) {
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#e0dcd5] bg-[#faf9f7] text-[#1c1b19] dark:border-[#2e2c28] dark:bg-[#1c1b19] dark:text-[#f2f0ec]">
        <div className="flex items-center justify-between border-b border-[#e4e0d8] px-5 py-4 dark:border-[#2a2824]">
          <h2 id="settings-title" className="text-[17px] font-semibold">
            Chat preferences
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close chat preferences"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#635e56] transition-colors hover:bg-[#ebe7e0] hover:text-[#1c1b19] dark:text-[#9c968d] dark:hover:bg-[#2a2824] dark:hover:text-[#f2f0ec]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="subtle-scroll max-h-[75vh] space-y-6 overflow-y-auto px-5 py-5">
          {/* Tone preset */}
          <div>
            <p className="mb-2.5 text-[13px] font-semibold text-[#3c3934] dark:text-[#d5d0c8]">
              Response style
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ASSISTANT_PRESETS.map((preset) => {
                const selected = settings.preset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onUpdate({ preset: preset.id as AssistantPresetId })}
                    aria-pressed={selected}
                    className={`rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                      selected
                        ? 'border-[#185d57] bg-[#edf4f3] text-[#123d39] dark:border-[#4aa39a] dark:bg-[#192927] dark:text-[#d7f0ec]'
                        : 'border-[#e0dcd5] bg-white text-[#2e2b27] hover:border-[#c8c3ba] dark:border-[#2e2c28] dark:bg-[#161513] dark:text-[#d5d0c8] dark:hover:border-[#423f3a]'
                    }`}
                  >
                    <div className="text-[13.5px] font-semibold">{preset.label}</div>
                    <div className="mt-0.5 text-[12px] leading-4 text-[#66625a] dark:text-[#9c968d]">
                      {preset.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Reasoning depth */}
          <div>
            <p className="mb-2.5 text-[13px] font-semibold text-[#3c3934] dark:text-[#d5d0c8]">
              Thinking depth
            </p>
            <div className="space-y-1.5">
              {DEPTH_CHOICES.map((choice) => {
                const selected = settings.thinkingDepth === choice.id;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() => onUpdate({ thinkingDepth: choice.id })}
                    aria-pressed={selected}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                      selected
                        ? 'border-[#185d57] bg-[#edf4f3] text-[#123d39] dark:border-[#4aa39a] dark:bg-[#192927] dark:text-[#d7f0ec]'
                        : 'border-[#e0dcd5] bg-white text-[#2e2b27] hover:border-[#c8c3ba] dark:border-[#2e2c28] dark:bg-[#161513] dark:text-[#d5d0c8] dark:hover:border-[#423f3a]'
                    }`}
                  >
                    <div>
                      <div className="text-[13.5px] font-semibold">{choice.label}</div>
                      <div className="text-[12px] text-[#66625a] dark:text-[#9c968d]">
                        {choice.detail}
                      </div>
                    </div>
                    <span className="text-[12px] font-medium whitespace-nowrap">
                      {selected ? 'Active' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom instructions */}
          <div>
            <label
              htmlFor="custom-instructions"
              className="mb-1.5 block text-[13px] font-semibold text-[#3c3934] dark:text-[#d5d0c8]"
            >
              Custom instructions
            </label>
            <p className="mb-2 text-[12px] text-[#66625a] dark:text-[#9c968d]">
              Optional guidance applied to every reply, like your preferred format or expertise level.
            </p>
            <textarea
              id="custom-instructions"
              rows={3}
              maxLength={2000}
              value={settings.customInstructions}
              onChange={(e) => onUpdate({ customInstructions: e.target.value })}
              placeholder="Example: Prefer TypeScript examples and keep explanations brief."
              className="subtle-scroll w-full rounded-xl border border-[#dedad2] bg-white px-3.5 py-2.5 text-[13.5px] leading-5 text-[#1c1b19] placeholder-[#78736b] focus:border-[#185d57] focus:outline-none dark:border-[#2e2c28] dark:bg-[#161513] dark:text-[#f2f0ec] dark:placeholder-[#7d776f] dark:focus:border-[#4aa39a]"
            />
          </div>
        </div>

        <div className="flex items-center justify-end border-t border-[#e4e0d8] px-5 py-3.5 dark:border-[#2a2824]">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg bg-[#185d57] px-4 text-[13.5px] font-medium text-white transition-colors hover:bg-[#134a45] dark:bg-[#2a7d75] dark:hover:bg-[#329188]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
