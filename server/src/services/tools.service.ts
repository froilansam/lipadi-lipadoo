import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { db } from "../db/utils.js";
import { flights, travel_docs } from "../db/schema.js";
import {
  and,
  inArray,
  lt,
  lte,
  gte,
  sql,
  cosineDistance,
  desc,
} from "drizzle-orm";
import { type SelectFlightsSchema, selectFlightsSchema } from "../db/schema.js";
import { openai } from "../utils/ai.js";

const durationMinutes = sql<number>`extract(epoch from (${flights.arrivalAt} - ${flights.departureAt})) / 60`;

const destinationSchema = z
  .string()
  .min(1)
  .describe("City the traveler is flying to, e.g. Tokyo");

const dateSchema = z.iso.date().describe("Date in YYYY-MM-DD, Manila time");

export const payloadSchema = z.object({
  destinations: z.array(destinationSchema),
  departureAt: dateSchema
    .nullable()
    .describe(
      "Departure date in YYYY-MM-DD (Manila time), or null for any date",
    ),
  arrivalAt: dateSchema
    .nullable()
    .describe("Arrival date in YYYY-MM-DD (Manila time), or null for any date"),
  maxPrice: z.number().nullable().describe("Maximum price in USD, or null"),
  minPrice: z.number().nullable().describe("Minimum price in USD, or null"),
  maxDuration: z
    .number()
    .nullable()
    .describe("Maximum flight duration in minutes, or null"),
  minDuration: z
    .number()
    .nullable()
    .describe("Minimum flight duration in minutes, or null"),
});
type PayloadSchema = z.infer<typeof payloadSchema>;

const DAY_MS = 24 * 60 * 60 * 1000;

function onManilaDay(
  column: typeof flights.departureAt | typeof flights.arrivalAt,
  date: string,
) {
  const start = new Date(`${date}T00:00:00+08:00`);
  return and(
    gte(column, start),
    lt(column, new Date(start.getTime() + DAY_MS)),
  );
}

export const findAllFlights = async ({
  departureAt,
  destinations,
  arrivalAt,
  maxPrice,
  minPrice,
  maxDuration,
  minDuration,
}: PayloadSchema): Promise<SelectFlightsSchema[]> => {
  const conditions = [];
  if (destinations.length > 0) {
    conditions.push(
      inArray(
        flights.destination,
        destinations.map((destination) => destination.toLowerCase()),
      ),
    );
  }
  if (departureAt) {
    conditions.push(onManilaDay(flights.departureAt, departureAt));
  }
  if (arrivalAt) {
    conditions.push(onManilaDay(flights.arrivalAt, arrivalAt));
  }
  if (maxPrice != null) {
    conditions.push(lte(flights.price, maxPrice));
  }
  if (minPrice != null) {
    conditions.push(gte(flights.price, minPrice));
  }
  if (maxDuration != null) {
    conditions.push(lte(durationMinutes, maxDuration));
  }
  if (minDuration != null) {
    conditions.push(gte(durationMinutes, minDuration));
  }

  console.log(conditions);

  return z.array(selectFlightsSchema).parse(
    await db
      .select()
      .from(flights)
      .where(and(...conditions))
      .limit(200),
  );
};

export const travelDocPayloadSchema = z.object({
  keywords: z.array(z.string()).min(1),
});
type TravelDocPayloadSchema = z.infer<typeof travelDocPayloadSchema>;

const cosineSimilarity = (
  column: typeof travel_docs.embedding,
  embedding: number[],
) => sql<number>`1 - (${cosineDistance(column, embedding)})`;

export const getTravelDoc = async ({ keywords }: TravelDocPayloadSchema) => {
  if (keywords.length === 0) {
    return [];
  }

  const { data } = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: keywords.map((keyword) => keyword.toLowerCase()).join(" "),
  });

  const similarity = cosineSimilarity(
    travel_docs.embedding,
    data[0]!.embedding,
  );

  return db
    .select({
      destination: travel_docs.destination,
      content: travel_docs.content,
      similarity,
    })
    .from(travel_docs)
    .orderBy(desc(similarity))
    .limit(10);
};

export const generateImagePayloadSchema = z.object({
  prompt: z.string().min(1),
});
type GenerateImagePayloadSchema = z.infer<typeof generateImagePayloadSchema>;

export const generatedImagesDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../generated-images",
);

export const generateImage = async ({
  prompt,
}: GenerateImagePayloadSchema): Promise<{ url: string }> => {
  const { data } = await openai.images.generate({
    model: "gpt-image-2.5-sunburst",
    prompt,
    size: "1024x1024",
    n: 1,
  });

  const b64 = data?.[0]?.b64_json;
  if (!b64) throw new Error("Image generation returned no image data.");

  const fileName = `${crypto.randomUUID()}.png`;
  await mkdir(generatedImagesDir, { recursive: true });
  await writeFile(
    path.join(generatedImagesDir, fileName),
    Buffer.from(b64, "base64"),
  );

  return { url: `/api/images/${fileName}` };
};
