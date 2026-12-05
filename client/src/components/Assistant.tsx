import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useChat } from "./useChat.ts";

type Theme = "light" | "dark";

const STARTERS = [
  "Cheapest flight from Manila to Tokyo next month",
  "How much carry-on can I bring on a budget airline?",
  "Is PR 102 on time today?",
];

function useTheme() {
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.dataset.theme === "dark" ? "dark" : "light",
  );

  function toggleTheme() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("theme", next);
    setTheme(next);
  }

  return { theme, toggleTheme };
}

function PlaneIcon({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        fill="currentColor"
        d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"
      />
    </svg>
  );
}

export default function Assistant() {
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const { theme, toggleTheme } = useTheme();
  const { messages, error, isReplying, send, retry, reset } = useChat();

  const isEmpty = messages.length === 0 && !error;
  const isWaiting = isReplying && messages.at(-1)?.role === "user";

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (isReplying || !draft.trim()) return;
    send(draft);
    setDraft("");
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing)
      return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages, error]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col px-5 sm:px-8">
      <header className="flex items-end justify-between gap-6 border-b-2 border-dashed border-rule pt-8 pb-5">
        <div>
          <p className="text-xs font-bold tracking-[0.16em] text-accent uppercase">
            Flight assistant
          </p>
          <p className="mt-1 font-display text-2xl font-bold tracking-tight">
            Lipadi Lipadoo
          </p>
        </div>
        <div className="flex shrink-0 gap-5 text-sm text-muted">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={reset}
              disabled={isReplying}
              className="underline decoration-rule underline-offset-4 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              New trip
            </button>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            aria-pressed={theme === "dark"}
            className="underline decoration-rule underline-offset-4 hover:text-ink"
          >
            {theme === "dark" ? "Day sky" : "Night sky"}
          </button>
        </div>
      </header>

      <main className="flex-1 py-10">
        {isEmpty ? (
          <section className="rise">
            <h1 className="font-display text-4xl leading-none font-bold tracking-tight sm:text-5xl">
              Where are we flying?
            </h1>
            <p className="mt-4 max-w-md text-lg leading-relaxed text-muted">
              Ask about fares, routes, baggage, or a flight you are already on.
            </p>
            <ul className="mt-10 border-t-2 border-dashed border-rule">
              {STARTERS.map((starter) => (
                <li key={starter}>
                  <button
                    type="button"
                    onClick={() => send(starter)}
                    className="group flex w-full items-center justify-between gap-4 border-b-2 border-dashed border-rule py-4 text-left hover:text-accent"
                  >
                    {starter}
                    <PlaneIcon className="h-4 w-4 shrink-0 rotate-90 text-muted group-hover:text-accent" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <>
            <h1 className="sr-only">Conversation with Lipadi Lipadoo</h1>
            <ol role="log" aria-busy={isReplying} className="flex flex-col gap-8">
              {messages.map((message, index) =>
                message.role === "user" ? (
                  <li
                    key={index}
                    className="rise ml-auto max-w-[85%] rounded-md bg-cloud px-4 py-3 whitespace-pre-wrap"
                  >
                    <span className="sr-only">You: </span>
                    {message.content}
                  </li>
                ) : (
                  <li key={index} className="rise">
                    <span className="sr-only">Lipadi Lipadoo: </span>
                    <div className="reply-prose prose max-w-none">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                          a: ({ href, children }) => (
                            <a href={href} target="_blank" rel="noreferrer">
                              {children}
                            </a>
                          ),
                          table: ({ children }) => (
                            <div className="overflow-x-auto">
                              <table>{children}</table>
                            </div>
                          ),
                        }}
                      >
                        {message.content}
                      </ReactMarkdown>
                    </div>
                  </li>
                ),
              )}
            </ol>

            {isWaiting && (
              <div role="status" className="rise mt-8 flex items-center gap-4">
                <div className="relative h-4 w-24">
                  <div className="absolute inset-x-0 top-1/2 border-t-2 border-dashed border-rule" />
                  <PlaneIcon className="fly absolute top-0 left-0 h-4 w-4 rotate-90 text-accent" />
                </div>
                <span className="text-sm text-muted">Checking the skies…</span>
              </div>
            )}

            {error && (
              <div role="alert" className="rise mt-8 flex flex-wrap items-baseline gap-x-4 gap-y-2">
                <p className="text-accent">{error}</p>
                <button
                  type="button"
                  onClick={retry}
                  className="text-sm underline decoration-rule underline-offset-4 hover:text-accent"
                >
                  Try again
                </button>
              </div>
            )}
          </>
        )}
        <div ref={endRef} />
      </main>

      <footer className="sticky bottom-0 bg-paper pt-3 pb-5">
        <form
          onSubmit={handleSubmit}
          className="flex items-end gap-2 rounded-md border-2 border-rule bg-paper p-2 focus-within:border-accent"
        >
          <label htmlFor="message" className="sr-only">
            Message Lipadi Lipadoo
          </label>
          <textarea
            id="message"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            placeholder="Ask about a flight"
            className="field-sizing-content max-h-48 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-ink placeholder:text-muted focus:outline-none"
          />
          <button
            type="submit"
            disabled={isReplying || !draft.trim()}
            aria-label="Send"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-ink text-paper hover:bg-accent disabled:cursor-not-allowed disabled:opacity-30"
          >
            <PlaneIcon className="h-5 w-5 rotate-90" />
          </button>
        </form>
        <p className="mt-2 text-xs text-muted">Shift + Enter for a new line.</p>
      </footer>
    </div>
  );
}
