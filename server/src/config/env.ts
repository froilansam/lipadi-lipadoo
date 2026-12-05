export const env = {
  port: Number(process.env.PORT ?? 3000),
  nodeEnv: process.env.NODE_ENV ?? "development",
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:5173",
} as const;

export const isProduction = env.nodeEnv === "production";
export const openaiApiKey = process.env.OPENAI_API_KEY ?? "";
export const openaiModel = process.env.OPENAI_MODEL ?? "gpt-6-luna";
export const openaiApiUrl =
  process.env.OPENAI_API_URL ?? "https://api.openai.com/v1";
export const openaiApiVersion = process.env.OPENAI_API_VERSION ?? "2026-07-14";
export const redisUrl = process.env.REDIS_URL ?? "redis://localhost:6379";
export const databaseUrl = process.env.DATABASE_URL ?? "";
