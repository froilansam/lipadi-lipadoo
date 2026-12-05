import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { databaseUrl } from "../config/env.js";
import * as schema from "../db/schema.js";

export const db = drizzle(postgres(databaseUrl), { schema });
