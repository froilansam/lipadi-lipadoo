import { useState } from "react";

export interface IMessage {
  role: "user" | "assistant";
  content: string;
}

const NO_REPLY = "No reply came back. Try again.";

async function readReply(
  prompt: string,
  conversationId: string,
  onText: (text: string) => void,
) {
  const res = await fetch("/api/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, conversationId }),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(
      body?.error?.message ?? `Request failed: ${res.status} ${res.statusText}`,
    );
  }
  if (!res.body) throw new Error(NO_REPLY);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    onText(text);
  }
}

export function useChat() {
  const [messages, setMessages] = useState<IMessage[]>([]);
  const [conversationId, setConversationId] = useState(() =>
    crypto.randomUUID(),
  );
  const [error, setError] = useState<string | null>(null);
  const [isReplying, setIsReplying] = useState(false);

  async function ask(history: IMessage[], prompt: string) {
    setMessages(history);
    setError(null);
    setIsReplying(true);

    try {
      await readReply(prompt, conversationId, (reply) =>
        setMessages([...history, { role: "assistant", content: reply }]),
      );
    } catch (err) {
      setMessages(history);
      setError(err instanceof Error ? err.message : NO_REPLY);
    } finally {
      setIsReplying(false);
    }
  }

  function send(content: string) {
    const text = content.trim();
    if (!text || isReplying) return;
    ask([...messages, { role: "user", content: text }], text);
  }

  function retry() {
    const last = messages.at(-1);
    if (last?.role !== "user") return;
    ask(messages, last.content);
  }

  function reset() {
    setMessages([]);
    setError(null);
    setConversationId(crypto.randomUUID());
  }

  return { messages, error, isReplying, send, retry, reset };
}
