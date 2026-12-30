import { useState, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';
import { parseMarkdown, type BlockToken, type InlineToken } from '../utils/markdownParser';

interface MarkdownRendererProps {
  content: string;
  streaming?: boolean;
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-[#e3dfd7] bg-[#f4f2ee] dark:border-[#2e2c28] dark:bg-[#1b1a18]">
      <div className="flex items-center justify-between border-b border-[#e3dfd7] px-3.5 py-2 text-xs text-[#615d56] dark:border-[#2e2c28] dark:text-[#9c968d]">
        <span className="font-mono-code">{language || 'text'}</span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? 'Copied code' : `Copy ${language || 'code'} snippet`}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-[#4a4640] transition-colors hover:bg-[#e8e4dc] hover:text-[#1c1b19] dark:text-[#c7c2b9] dark:hover:bg-[#2a2824] dark:hover:text-[#f2f0ec]"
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
      </div>
      <pre className="subtle-scroll overflow-x-auto p-4 text-[13px] leading-6 text-[#1f1e1c] dark:text-[#ebe8e2]">
        <code className="font-mono-code">{code}</code>
      </pre>
    </div>
  );
}

function renderInlineTokens(tokens: InlineToken[], keyPrefix: string): ReactNode[] {
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (token.type) {
      case 'text':
        return <span key={key}>{token.value}</span>;
      case 'code':
        return (
          <code
            key={key}
            className="font-mono-code rounded-md bg-[#efece6] px-1.5 py-0.5 text-[0.87em] text-[#1c1b19] dark:bg-[#282623] dark:text-[#f0ede7]"
          >
            {token.value}
          </code>
        );
      case 'strong':
        return (
          <strong key={key} className="font-semibold text-[#171614] dark:text-[#f7f5f2]">
            {renderInlineTokens(token.children, key)}
          </strong>
        );
      case 'em':
        return (
          <em key={key} className="italic">
            {renderInlineTokens(token.children, key)}
          </em>
        );
      case 'strike':
        return (
          <del key={key} className="opacity-70">
            {renderInlineTokens(token.children, key)}
          </del>
        );
      case 'link':
        return (
          <a
            key={key}
            href={token.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[#185d57] underline decoration-[#185d57]/40 underline-offset-2 transition-colors hover:decoration-[#185d57] dark:text-[#66bdb3] dark:decoration-[#66bdb3]/40 dark:hover:decoration-[#66bdb3]"
          >
            {renderInlineTokens(token.children, key)}
          </a>
        );
    }
  });
}

function renderBlock(block: BlockToken, idx: number, isLast: boolean, streaming?: boolean): ReactNode {
  const key = `b-${idx}`;
  const showCaret = streaming && isLast && block.type === 'paragraph';

  switch (block.type) {
    case 'heading': {
      const children = renderInlineTokens(block.children, key);
      if (block.level === 1) {
        return (
          <h2 key={key} className="mt-6 mb-3 text-xl font-semibold tracking-tight text-[#171614] dark:text-[#f5f3ef]">
            {children}
          </h2>
        );
      }
      if (block.level === 2) {
        return (
          <h3 key={key} className="mt-5 mb-2.5 text-[18px] font-semibold tracking-tight text-[#171614] dark:text-[#f5f3ef]">
            {children}
          </h3>
        );
      }
      return (
        <h4 key={key} className="mt-4 mb-2 text-[15.5px] font-semibold text-[#171614] dark:text-[#f5f3ef]">
          {children}
        </h4>
      );
    }
    case 'paragraph':
      return (
        <p key={key} className="my-3 whitespace-pre-wrap leading-7 first:mt-0 last:mb-0">
          {renderInlineTokens(block.children, key)}
          {showCaret ? <span className="relay-caret" aria-hidden="true" /> : null}
        </p>
      );
    case 'codeblock':
      return <CodeBlock key={key} language={block.language} code={block.code} />;
    case 'ul':
      return (
        <ul key={key} className="my-3 list-disc space-y-1.5 pl-6 leading-7">
          {block.items.map((item, itemIdx) => (
            <li key={`${key}-li-${itemIdx}`} className="pl-0.5">
              {renderInlineTokens(item, `${key}-li-${itemIdx}`)}
            </li>
          ))}
        </ul>
      );
    case 'ol':
      return (
        <ol key={key} start={block.start} className="my-3 list-decimal space-y-1.5 pl-6 leading-7">
          {block.items.map((item, itemIdx) => (
            <li key={`${key}-li-${itemIdx}`} className="pl-0.5">
              {renderInlineTokens(item, `${key}-li-${itemIdx}`)}
            </li>
          ))}
        </ol>
      );
    case 'blockquote':
      return (
        <blockquote
          key={key}
          className="my-4 rounded-xl border border-[#e3dfd7] bg-[#f4f2ee]/70 px-4 py-3 text-[#46423d] dark:border-[#2e2c28] dark:bg-[#1e1c1a] dark:text-[#c7c2b9]"
        >
          {block.blocks.map((inner, innerIdx) =>
            renderBlock(inner, innerIdx, false, false),
          )}
        </blockquote>
      );
    case 'table':
      return (
        <div
          key={key}
          className="subtle-scroll my-4 overflow-x-auto rounded-xl border border-[#e3dfd7] dark:border-[#2e2c28]"
        >
          <table className="w-full border-collapse text-left text-[14px]">
            <thead className="bg-[#f2efe9] text-[#2a2824] dark:bg-[#201e1c] dark:text-[#ebe8e2]">
              <tr>
                {block.headers.map((header, hIdx) => (
                  <th
                    key={`${key}-h-${hIdx}`}
                    className="border-b border-[#e3dfd7] px-3.5 py-2.5 font-semibold dark:border-[#2e2c28]"
                  >
                    {renderInlineTokens(header, `${key}-h-${hIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ebe7e0] dark:divide-[#282623]">
              {block.rows.map((row, rIdx) => (
                <tr key={`${key}-r-${rIdx}`}>
                  {row.map((cell, cIdx) => (
                    <td key={`${key}-c-${rIdx}-${cIdx}`} className="px-3.5 py-2.5 align-top leading-6">
                      {renderInlineTokens(cell, `${key}-c-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'hr':
      return <hr key={key} className="my-5 border-[#e3dfd7] dark:border-[#2e2c28]" />;
  }
}

export function MarkdownRenderer({ content, streaming }: MarkdownRendererProps) {
  const blocks = parseMarkdown(content);

  if (blocks.length === 0) {
    return streaming ? <span className="relay-caret" aria-hidden="true" /> : null;
  }

  const lastBlock = blocks[blocks.length - 1];
  const needsTrailingCaret = streaming && lastBlock.type !== 'paragraph';

  return (
    <div className="text-[15.5px] text-[#23211e] dark:text-[#ebe8e2]">
      {blocks.map((block, idx) =>
        renderBlock(block, idx, idx === blocks.length - 1, streaming),
      )}
      {needsTrailingCaret ? (
        <span className="relay-caret mt-1" aria-hidden="true" />
      ) : null}
    </div>
  );
}
