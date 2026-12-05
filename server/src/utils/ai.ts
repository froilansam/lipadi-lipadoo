import { OpenAI } from "openai";
import { openaiApiKey, openaiApiUrl, openaiApiVersion } from "../config/env.js";

export const openai = new OpenAI({
  apiKey: openaiApiKey,
  baseURL: openaiApiUrl,
});
