import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { openai } from "../utils/ai.js";
import { db } from "./utils.js";
import { flights, travel_docs } from "./schema.js";

const EMBEDDING_MODEL = "text-embedding-3-small";
const DOCS_DIR = path.join(import.meta.dirname, "docs");
const CHUNK_SIZE = 600;
const DAYS_AHEAD = 7;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const routes = [
  { destination: "london", price: 100, hours: 14 },
  { destination: "paris", price: 200, hours: 14 },
  { destination: "new york", price: 300, hours: 16 },
  { destination: "tokyo", price: 400, hours: 4 },
  { destination: "sydney", price: 500, hours: 8 },
  { destination: "melbourne", price: 600, hours: 8 },
  { destination: "brisbane", price: 700, hours: 7 },
  { destination: "perth", price: 800, hours: 5 },
  { destination: "adelaide", price: 900, hours: 7 },
];

function chunkText(text: string) {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let current = "";

  for (const paragraph of paragraphs) {
    if (current && current.length + paragraph.length > CHUNK_SIZE) {
      chunks.push(current);
      current = "";
    }
    current = current ? `${current}\n\n${paragraph}` : paragraph;
  }
  if (current) chunks.push(current);

  console.log({ chunks });

  return chunks;
}

async function loadDocChunks() {
  const files = (await readdir(DOCS_DIR)).filter((file) =>
    file.endsWith(".md"),
  );

  const docs = await Promise.all(
    files.map(async (file) => ({
      destination: path.basename(file, ".md").replaceAll("-", " "),
      text: await readFile(path.join(DOCS_DIR, file), "utf8"),
    })),
  );
  console.log({ docs });
  return docs.flatMap(({ destination, text }) =>
    chunkText(text).map((content) => ({ destination, content })),
  );
}

function upcomingFlights() {
  const firstDeparture = new Date();
  firstDeparture.setUTCHours(2, 0, 0, 0); // 10:00 AM in Manila

  return Array.from({ length: DAYS_AHEAD }, (_, day) =>
    routes.map(({ destination, price, hours }) => {
      const departureAt = new Date(
        firstDeparture.getTime() + (day + 1) * DAY_MS,
      );
      return {
        destination,
        price,
        departureAt,
        arrivalAt: new Date(departureAt.getTime() + hours * HOUR_MS),
      };
    }),
  ).flat();
}

const chunks = await loadDocChunks();

const { data } = await openai.embeddings.create({
  model: EMBEDDING_MODEL,
  input: chunks.map(
    ({ destination, content }) => `${destination}\n\n${content}`,
  ),
});

const docRows = chunks.map((chunk, i) => ({
  ...chunk,
  embedding: data[i]!.embedding,
}));

const flightRows = upcomingFlights();

await db.transaction(async (tx) => {
  await tx.delete(flights);
  await tx.delete(travel_docs);
  await tx.insert(flights).values(flightRows);
  await tx.insert(travel_docs).values(docRows);
});

console.log(
  `Seeded ${flightRows.length} flights and ${docRows.length} travel doc chunks.`,
);

await db.$client.end();
