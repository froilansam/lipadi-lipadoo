import { createClient } from "redis";
import { redisUrl } from "../config/env.js";

export const redis = createClient({
  url: redisUrl,
});

await redis.connect();
