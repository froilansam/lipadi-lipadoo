import type { RequestHandler } from "express";
import { z } from "zod";
import { buildMessages, streamReply } from "../services/ai.service.js";
import { getHistory, saveTurn } from "../services/history.service.js";
import { HttpError } from "../utils/HttpError.js";

const payloadSchema = z.object({
  prompt: z.string().trim().min(1).max(4000),
  conversationId: z.uuid().optional(),
});

export const chat: RequestHandler = async (req, res) => {
  const parsed = payloadSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "Send a prompt.");

  const { prompt, conversationId } = parsed.data;
  const id = conversationId ?? crypto.randomUUID();

  const messages = buildMessages(await getHistory(id), prompt);

  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  res.flushHeaders();

  let reply = "";
  for await (const chunk of streamReply(messages)) {
    reply += chunk;
    res.write(chunk);
  }

  await saveTurn(id, prompt, reply);
  res.end();
};
