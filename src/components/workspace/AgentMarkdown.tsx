// ---------------------------------------------------------------------------
// AgentMarkdown — the agent's answer, formatted the way people read it.
//
// The model answers in Markdown (headings, lists, tables, code, links).
// Rendering it raw left literal ** and ``` marks in the chat; this renders
// it with the workspace's semantic tokens. Raw HTML is never rendered
// (react-markdown escapes it) and links are limited to safe protocols.
// ---------------------------------------------------------------------------

import { memo, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy } from "lucide-react";

const SAFE_URL = /^(https?:|mailto:|#|\/)/i;

function safeUrl(url: string): string {
  // Browsers strip tabs/newlines from URLs, so judge the URL after
  // stripping control characters: `java\tscript:` must fail the test, and
  // `ht\ttps:` must pass it as the https URL the browser will navigate to.
  const u = url.replace(/[\x00-\x1f\x7f]+/g, "").trim();
  return SAFE_URL.test(u) ? u : "";
}

function CodeBlock({ code, lang }: { code: string; lang?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      /* clipboard can be blocked; the code stays selectable */
    }
  };
  return (
    <div className="agent-md-code group/code relative my-2 overflow-hidden rounded-xl border border-border bg-muted/60">
      <div className="flex items-center justify-between border-b border-border px-3 py-1">
        <span className="font-mono text-[10.5px] uppercase tracking-wide text-muted-foreground">
          {lang || "code"}
        </span>
        <button
          type="button"
          onClick={copy}
          aria-label={copied ? "Copied" : "Copy code"}
          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
        </button>
      </div>
      <pre className="workspace-scroll overflow-x-auto px-3 py-2.5 font-mono text-[12px] leading-5 text-foreground">
        <code>{code}</code>
      </pre>
    </div>
  );
}

const components: Components = {
  p: ({ children }) => <p className="my-1.5 first:mt-0 last:mb-0">{children}</p>,
  h1: ({ children }) => <h3 className="mb-1.5 mt-3 text-[15px] font-semibold first:mt-0">{children}</h3>,
  h2: ({ children }) => <h3 className="mb-1.5 mt-3 text-[14.5px] font-semibold first:mt-0">{children}</h3>,
  h3: ({ children }) => <h4 className="mb-1 mt-2.5 text-[13.5px] font-semibold first:mt-0">{children}</h4>,
  h4: ({ children }) => <h4 className="mb-1 mt-2 text-[13.5px] font-semibold first:mt-0">{children}</h4>,
  ul: ({ children }) => <ul className="my-1.5 list-disc space-y-1 pl-5 marker:text-muted-foreground">{children}</ul>,
  ol: ({ children }) => <ol className="my-1.5 list-decimal space-y-1 pl-5 marker:text-muted-foreground">{children}</ol>,
  li: ({ children }) => <li className="pl-0.5">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  blockquote: ({ children }) => (
    <blockquote className="my-2 border-l-2 border-border pl-3 text-muted-foreground">{children}</blockquote>
  ),
  hr: () => <hr className="my-3 border-border" />,
  a: ({ href, children }) => {
    const url = safeUrl(String(href ?? ""));
    if (!url) return <span>{children}</span>;
    // Protocol-relative URLs (//host/…) resolve to another origin, so they
    // are external links too — previously they opened in the same tab.
    const external = /^(https?:|\/\/)/i.test(url);
    return (
      <a
        href={url}
        target={external ? "_blank" : undefined}
        rel={external ? "noopener noreferrer" : undefined}
        className="font-medium text-foreground underline decoration-border underline-offset-2 transition-colors hover:decoration-foreground"
      >
        {children}
      </a>
    );
  },
  img: ({ src, alt }) => {
    const url = typeof src === "string" ? safeUrl(src) : "";
    if (!url) return null;
    return (
      <img
        src={url}
        alt={alt ?? ""}
        loading="lazy"
        className="my-2 max-h-80 w-auto max-w-full rounded-xl border border-border object-contain"
      />
    );
  },
  table: ({ children }) => (
    <div className="workspace-scroll my-2 overflow-x-auto rounded-xl border border-border">
      <table className="w-full border-collapse text-[12.5px]">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-muted/60">{children}</thead>,
  th: ({ children }) => (
    <th className="border-b border-border px-2.5 py-1.5 text-left font-semibold">{children}</th>
  ),
  td: ({ children }) => <td className="border-b border-border px-2.5 py-1.5 align-top last:border-b-0">{children}</td>,
  pre: ({ children }) => <>{children}</>,
  code: ({ className, children }) => {
    const text = String(children ?? "");
    const lang = /language-([\w-]+)/.exec(className ?? "")?.[1];
    // Fenced blocks carry a language class or span lines; everything else is inline.
    if (lang || text.includes("\n")) {
      return <CodeBlock code={text.replace(/\n$/, "")} lang={lang} />;
    }
    return (
      <code className="rounded-md border border-border bg-muted/70 px-1 py-px font-mono text-[12px]">
        {children}
      </code>
    );
  },
};

export const AgentMarkdown = memo(function AgentMarkdown({ text }: { text: string }) {
  if (!text.trim()) return null;
  return (
    <div className="agent-md break-words text-[13.5px] leading-6 text-foreground">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components} urlTransform={(u) => safeUrl(u)}>
        {text}
      </ReactMarkdown>
    </div>
  );
});
