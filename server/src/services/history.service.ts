import { redis } from "../utils/redis.js";
import type { ChatMessage } from "./ai.service.js";

const HISTORY_TTL_SECONDS = 60 * 60 * 24;

function historyKey(conversationId: string) {
  return `chat:${conversationId}`;
}

export async function getHistory(conversationId: string) {
  const items = await redis.lRange(historyKey(conversationId), 0, -1);
  return items.map((item) => JSON.parse(item) as ChatMessage);
}

export async function saveTurn(
  conversationId: string,
  prompt: string,
  reply: string,
) {
  const key = historyKey(conversationId);
  await redis.rPush(key, [
    JSON.stringify({ role: "user", content: prompt }),
    JSON.stringify({ role: "assistant", content: reply }),
  ]);
  await redis.expire(key, HISTORY_TTL_SECONDS);
}
