import {
  pgTable,
  index,
  integer,
  serial,
  text,
  vector,
  timestamp,
} from "drizzle-orm/pg-core";
import { z } from "zod";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";

export const flights = pgTable(
  "flights",
  {
    id: serial("id").primaryKey(),
    destination: text("destination").notNull(),
    price: integer("price").notNull(),
    departureAt: timestamp("departure_at", { withTimezone: true }).notNull(),
    arrivalAt: timestamp("arrival_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("flights_destination_idx").on(table.destination)],
);

export const travel_docs = pgTable(
  "travel_docs",
  {
    id: serial("id").primaryKey(),
    destination: text("destination").notNull(),
    content: text("content").notNull(),
    embedding: vector("embedding", { dimensions: 1536 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("travel_docs_embedding_idx").using(
      "hnsw",
      table.embedding.op("vector_cosine_ops"),
    ),
  ],
);

export const insertFlightsSchema = createInsertSchema(flights);
export type InsertFlightsSchema = z.infer<typeof insertFlightsSchema>;
export const selectFlightsSchema = createSelectSchema(flights);
export type SelectFlightsSchema = z.infer<typeof selectFlightsSchema>;
export const insertTravelDocsSchema = createInsertSchema(travel_docs);
export type InsertTravelDocsSchema = z.infer<typeof insertTravelDocsSchema>;
export const selectTravelDocsSchema = createSelectSchema(travel_docs);
export type SelectTravelDocsSchema = z.infer<typeof selectTravelDocsSchema>;
