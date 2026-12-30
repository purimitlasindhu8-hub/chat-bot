import { ArrowUpRight } from 'lucide-react';
import { STARTER_PROMPTS } from '../utils/chatUtils';

interface WelcomeScreenProps {
  onPickPrompt: (prompt: string) => void;
}

export function WelcomeScreen({ onPickPrompt }: WelcomeScreenProps) {
  return (
    <div className="mx-auto flex w-full max-w-[780px] flex-1 flex-col justify-center px-4 py-10 sm:px-6">
      <div className="max-w-xl">
        <h1 className="font-display text-balance text-[clamp(2rem,3.6vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.02em] text-[#171614] dark:text-[#f5f3ef]">
          What would you like to work through?
        </h1>
        <p className="mt-3 text-[15.5px] leading-6 text-[#5f5b54] dark:text-[#a8a29a]">
          Ask a question, paste code, or attach an image to get started.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {STARTER_PROMPTS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onPickPrompt(item.prompt)}
            className="group flex flex-col justify-between rounded-xl border border-[#e3dfd7] bg-white p-4 text-left transition-colors hover:border-[#b9b3a8] hover:bg-[#fcfbf9] dark:border-[#2a2824] dark:bg-[#1a1917] dark:hover:border-[#423f3a] dark:hover:bg-[#201f1c]"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-[14px] font-semibold text-[#1c1b19] dark:text-[#f2f0ec]">
                {item.label}
              </span>
              <ArrowUpRight
                className="h-4 w-4 shrink-0 text-[#857f76] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#185d57] dark:group-hover:text-[#66bdb3]"
                aria-hidden="true"
              />
            </div>
            <p className="mt-1.5 text-[13.5px] leading-5 text-[#66625a] dark:text-[#9c968d]">
              {item.prompt}
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}
