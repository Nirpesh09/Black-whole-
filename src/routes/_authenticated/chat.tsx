// Chat with Black Whole — ChatGPT-style chat with the site's own model.
//
// Signed-in only: this route lives under /_authenticated, whose beforeLoad
// redirects visitors to /auth. The page calls POST /api/own-chat (not
// build-chat): one message in, one plain-text reply out, no agent run, no
// file changes. History lives in page state only — no DB persistence in
// this slice.
//
// The header names the model "Black Whole" plainly (owner's explicit
// order). An answer carries the "Black Whole" label only when the own
// model actually served it (source "own"); a silent pool-fallback answer
// (source "pool") is shown with no own-model label.
import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Send } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { CosmicWordmark } from "@/components/cosmic/cosmic-logo";
import { UserMenu } from "@/components/cosmic/user-menu";

export const Route = createFileRoute("/_authenticated/chat")({
  component: BlackWholeChatPage,
});

type ChatMsg = {
  role: "user" | "assistant";
  text: string;
  /** "own" = the owner's GLM model answered; "pool" = silent pool fallback. */
  source?: "own" | "pool";
};

const STARTERS = [
  "What is the capital of France and why is it famous?",
  "Explain photosynthesis in two simple sentences.",
  "Write a Python function that reverses a linked list.",
];

function BlackWholeChatPage() {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const tokenRef = useRef<string>("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      tokenRef.current = data.session?.access_token ?? "";
    });
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, busy]);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || busy) return;
    setMessages((prev) => [...prev, { role: "user", text }]);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/own-chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenRef.current}`,
        },
        body: JSON.stringify({ message: text }),
      });
      const body = (await res.json().catch(() => null)) as {
        ok?: boolean;
        data?: { reply?: string; source?: "own" | "pool" };
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.ok) {
        toast.error(body?.error?.message ?? "Black Whole could not answer. Try again.");
        setMessages((prev) => prev.slice(0, -1));
        setInput(text);
        return;
      }
      const reply = body.data?.reply;
      if (typeof reply !== "string") {
        toast.error("Black Whole could not answer. Try again.");
        setMessages((prev) => prev.slice(0, -1));
        setInput(text);
        return;
      }
      const source = body.data?.source ?? "pool";
      setMessages((prev) => [...prev, { role: "assistant", text: reply, source }]);
    } catch {
      toast.error("Black Whole could not answer. Check your connection and try again.");
      setMessages((prev) => prev.slice(0, -1));
      setInput(text);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }, [input, busy]);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Nav */}
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-border/60 bg-background/80 px-6 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <Link to="/dashboard" aria-label="Back to dashboard" className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <Link to="/">
            <CosmicWordmark size={24} />
          </Link>
          <span className="text-sm text-muted-foreground">/ Chat with Black Whole</span>
        </div>
        <UserMenu />
      </header>

      {/* Thread */}
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center px-6 py-16 text-center">
            <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
              Chat with Black Whole
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
              Ask anything — a question, an idea, or a bit of code. You are talking to Black
              Whole, the model built by Nirpesh for this website.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
              {STARTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setInput(s);
                    inputRef.current?.focus();
                  }}
                  className="rounded-full border border-border bg-muted/60 px-3.5 py-1.5 text-[13px] text-foreground transition-colors hover:border-foreground/30"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6 px-6 py-8">
            {messages.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="flex justify-end">
                  <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-primary px-4 py-3 text-[15px] leading-relaxed text-primary-foreground">
                    {m.text}
                  </div>
                </div>
              ) : (
                <div key={i} className="space-y-1.5">
                  {m.source === "own" && (
                    <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                      Black Whole
                    </p>
                  )}
                  <div className="whitespace-pre-wrap text-[15px] leading-[1.7] text-foreground">
                    {m.text}
                  </div>
                </div>
              ),
            )}
            {busy && messages[messages.length - 1]?.role === "user" && (
              <div className="space-y-1.5">
                <div className="text-[15px] leading-[1.7] text-foreground">
                  <span className="inline-flex gap-1">
                    <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground [animation-delay:0ms]" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground [animation-delay:150ms]" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground [animation-delay:300ms]" />
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t border-border/60 bg-background px-6 py-4">
        <div className="mx-auto max-w-3xl">
          <div className="flex items-end gap-2 rounded-xl border border-border bg-muted/40 p-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              rows={1}
              maxLength={4000}
              placeholder="Ask Black Whole anything…"
              aria-label="Message Black Whole"
              className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-[15px] text-foreground outline-none placeholder:text-muted-foreground"
            />
            <button
              type="button"
              onClick={() => void send()}
              disabled={!input.trim() || busy}
              aria-label="Send"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground transition-opacity disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 text-center text-xs text-muted-foreground">
            Black Whole can make mistakes — check important answers.
          </p>
        </div>
      </div>
    </div>
  );
}
