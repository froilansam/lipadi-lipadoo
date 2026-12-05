<h1 align="center">Lipadi Lipadoo</h1>

<p align="center">
  An AI flight assistant that searches real flight data, reads travel guides by meaning, and streams its answers.
</p>

<p align="center">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React_19-149ECA?logo=react&logoColor=white">
  <img alt="Express 5" src="https://img.shields.io/badge/Express_5-000000?logo=express&logoColor=white">
  <img alt="PostgreSQL with pgvector" src="https://img.shields.io/badge/Postgres_+_pgvector-4169E1?logo=postgresql&logoColor=white">
  <img alt="Redis" src="https://img.shields.io/badge/Redis-DC382D?logo=redis&logoColor=white">
  <img alt="OpenAI" src="https://img.shields.io/badge/OpenAI-412991?logo=openai&logoColor=white">
</p>

<p align="center">
  <img src="docs/home.png" alt="The Lipadi Lipadoo home screen: a 'Where are we flying?' heading, suggested questions, and a message box" width="720">
</p>

"Lipad" is Filipino for "fly". Ask Lipadi Lipadoo which flights go to Tokyo on a given day, which destination is cheaper, or how to get from the airport to the city. The model decides which tools to call, the server runs them against Postgres, and the answer streams back to the page as Markdown.

## Features

- **Tool calling with a streaming loop.** The model can call several tools in one turn, in parallel. The server runs them, feeds the results back, and keeps streaming until the model writes its final answer.
- **Flight search with filters.** Search by destination, departure or arrival date (in Manila time), price range, and flight duration. Every filter is optional.
- **Semantic search over travel guides (RAG).** Long Markdown guides are split into chunks, embedded with OpenAI, and stored in pgvector. Questions are matched by meaning, not keywords.
- **Destination images.** The model can generate a travel photo for the places in the conversation.
- **Conversation memory.** Each conversation's history lives in Redis for 24 hours, keyed by a conversation id the page creates.
- **Markdown replies.** Tables, lists, and links render in the page with `react-markdown` and GitHub-flavored Markdown.

## How it works

```mermaid
flowchart LR
    Browser["React page<br/>(Vite)"] -->|"POST /api/ai/chat<br/>prompt + conversationId"| API["Express API"]
    API -->|"streamed text"| Browser
    API <-->|"chat history<br/>(24h TTL)"| Redis[("Redis")]
    API <-->|"chat completions<br/>embeddings, images"| OpenAI["OpenAI API"]
    API <-->|"flights<br/>travel_docs + vectors"| Postgres[("Postgres<br/>+ pgvector")]
```

### One chat turn

The server streams the model's reply. When the model asks for tools instead of text, the server runs them, appends the results to the conversation, and calls the model again. This repeats until the model answers in text.

```mermaid
sequenceDiagram
    autonumber
    participant P as Page
    participant S as Express API
    participant R as Redis
    participant M as OpenAI model
    participant D as Postgres

    P->>S: POST /api/ai/chat { prompt, conversationId }
    S->>R: Load history for conversationId
    S->>M: System prompt + history + prompt + tool schemas
    M-->>S: finish_reason = tool_calls (findAllFlights, getTravelDoc)
    S->>D: Run each tool's query
    D-->>S: Rows
    S->>M: Same messages + assistant tool_calls + tool results
    M-->>S: Answer, streamed token by token
    S-->>P: Stream text as it arrives
    S->>R: Save the user prompt and the reply
```

### Travel guide search (RAG)

```mermaid
flowchart TB
    subgraph Seed["npm run db:seed (once)"]
        direction LR
        MD["server/src/db/docs/*.md<br/>one guide per city"] --> Chunk["Split into chunks<br/>by paragraph, up to 600 chars"]
        Chunk --> Embed1["Embed each chunk<br/>text-embedding-3-small"]
        Embed1 --> Store[("travel_docs<br/>content + vector(1536)")]
    end

    subgraph Ask["getTravelDoc (every question)"]
        direction LR
        Q["Keywords from the model<br/>e.g. narita, train, city"] --> Embed2["Embed the keywords"]
        Embed2 --> Rank["Rank chunks by<br/>cosine similarity"]
        Rank --> Top["Most similar chunks<br/>go back to the model"]
    end

    Store -.-> Rank
```

## Tools the model can call

| Tool | What it does | Backed by |
| --- | --- | --- |
| `findAllFlights` | Searches flights by destinations, departure date, arrival date, min and max price, and min and max duration. Any filter can be `null`. | `flights` table |
| `getTravelDoc` | Embeds the model's keywords and returns the travel guide chunks closest in meaning. | `travel_docs` table and pgvector |
| `generateImage` | Generates a realistic travel photo of the destination and returns a URL under `/api/images`. | OpenAI Images |

Tool inputs are Zod schemas, converted to JSON Schema with `toJSONSchema()` and sent with `strict: true`. In strict mode every field must be listed as required, so optional filters use `.nullable()` instead of `.optional()`.

## Quick start

### Prerequisites

- Node.js 20 or newer
- Docker, for Postgres and Redis
- An OpenAI API key

### 1. Install

```bash
git clone https://github.com/froilansam/lipadi-lipadoo.git
cd lipadi-lipadoo
npm install
```

### 2. Configure

```bash
cp server/.env.example server/.env
```

Open `server/.env` and set `OPENAI_API_KEY`. The database URLs already match the Docker setup below.

### 3. Start Postgres and Redis

```bash
docker compose up -d
```

This starts Postgres 17 with the pgvector extension enabled, and Redis.

### 4. Create the tables and load the data

```bash
npm run db:push -w server
npm run db:seed -w server
```

`db:push` creates the `flights` and `travel_docs` tables from `server/src/db/schema.ts`. `db:seed` adds a week of daily flights to nine cities, starting tomorrow, then chunks and embeds the travel guides.

```text
Seeded 63 flights and 26 travel doc chunks.
```

### 5. Run

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The API runs on [http://localhost:3000](http://localhost:3000), and the page proxies `/api` to it.

Try asking:

- "What flights go to Tokyo on December 8, and how much are they?"
- "Tokyo or Brisbane, which is cheaper?"
- "How do I get from Narita to the city?"
- "Show me flights under 5 hours."

## Scripts

Run these from the project root.

| Script | What it does |
| --- | --- |
| `npm run dev` | Starts the API and the page together |
| `npm run build` | Builds both |
| `npm start` | Runs the built app; the API also serves the page on one port |
| `npm run typecheck` | Type-checks both |
| `npm run db:push -w server` | Creates or updates the tables from the Drizzle schema |
| `npm run db:seed -w server` | Replaces all flights and travel guide chunks with fresh seed data |

The seeded flights start the day after you seed. Run `db:seed` again after a week to get upcoming flights.

## Environment

Set these in `server/.env`.

| Variable | Required | Default |
| --- | --- | --- |
| `OPENAI_API_KEY` | Yes | |
| `DATABASE_URL` | | `postgres://lipadi:lipadi@localhost:5432/lipadi` in `.env.example` |
| `REDIS_URL` | | `redis://localhost:6379` |
| `PORT` | | `3000` |
| `CORS_ORIGIN` | | `http://localhost:5173` |
| `OPENAI_API_URL` | | `https://api.openai.com/v1` |
| `OPENAI_API_VERSION` | | Sent as the `OpenAI-Beta` header |
| `OPENAI_MODEL` | | Read in `server/src/config/env.ts` |

The chat model is set in `streamReply` in `server/src/services/ai.service.ts`. The embedding model, `text-embedding-3-small`, is set in both `seed.ts` and `tools.service.ts`, and the two must match.

## Data model

```mermaid
erDiagram
    flights {
        serial id PK
        text destination "indexed, lowercase"
        integer price "USD"
        timestamptz departure_at
        timestamptz arrival_at
    }
    travel_docs {
        serial id PK
        text destination
        text content "one chunk of a guide"
        vector embedding "1536 dimensions, HNSW cosine index"
        timestamptz created_at
    }
```

Times are stored in UTC. Date filters treat a date like `2026-12-08` as a full day in Manila time.

## API

### `POST /api/ai/chat`

```json
{
  "prompt": "What flights go to Tokyo on December 8?",
  "conversationId": "3f2b8c1e-5a4d-4e7b-9c2a-1d6e8f0a7b3c"
}
```

| Field | Rules |
| --- | --- |
| `prompt` | Required, 1 to 4,000 characters |
| `conversationId` | Optional UUID. Send the same id to continue a conversation. The page creates a new one on every load and on "New trip". |

The reply streams back as plain text (`text/plain`), containing Markdown. A bad body returns `400` with `{ "error": { "message": "..." } }`.

### `GET /api/health`

Returns `{ "status": "ok", "uptime": ..., "timestamp": ... }`.

### `GET /api/images/:file`

Serves images created by the `generateImage` tool.

## Add a travel guide

1. Create a Markdown file in `server/src/db/docs/`. The file name becomes the destination: `new-york.md` becomes `new york`.
2. Write it as plain paragraphs separated by blank lines. Each paragraph should cover one topic, such as arriving, getting around, money, weather, or things to do.
3. Run `npm run db:seed -w server`.

To offer flights to the new city as well, add it to `routes` in `server/src/db/seed.ts`.

## Project structure

```text
.
├── client/                         React page (Vite, Tailwind 4)
│   └── src/components/
│       ├── Assistant.tsx           The chat page and Markdown rendering
│       └── useChat.ts              Conversation state and the streamed reply
├── server/                         Express API
│   └── src/
│       ├── controller/
│       │   └── ai.controller.ts    POST /api/ai/chat: validate, stream, save
│       ├── services/
│       │   ├── ai.service.ts       System prompt, tool registry, streaming tool loop
│       │   ├── tools.service.ts    findAllFlights, getTravelDoc, generateImage
│       │   └── history.service.ts  Chat history in Redis
│       ├── db/
│       │   ├── schema.ts           Drizzle tables and drizzle-zod schemas
│       │   ├── seed.ts             Flights, guide chunking, and embeddings
│       │   ├── docs/               Travel guides, one Markdown file per city
│       │   ├── drizzle.config.ts   drizzle-kit config
│       │   └── utils.ts            Postgres client
│       └── utils/                  OpenAI and Redis clients
├── docker/postgres-init.sql        Enables the vector extension
└── docker-compose.yml              Postgres with pgvector, and Redis
```

## Troubleshooting

**`ports are not available` when starting Docker.** Something else already uses port 5432 or 6379, often a local Postgres install. In `docker-compose.yml`, change `"5432:5432"` to `"5433:5432"`, and set the port in `DATABASE_URL` to `5433`.

**`type "vector" does not exist`.** The extension was not enabled. This happens if the Postgres volume was created before `docker/postgres-init.sql` existed. Run:

```bash
docker compose exec postgres psql -U lipadi -d lipadi -c "CREATE EXTENSION IF NOT EXISTS vector;"
```

**`relation "flights" does not exist`.** The tables were not created yet. Run `npm run db:push -w server`.

**The assistant finds no flights.** The seeded flights may be in the past. Run `npm run db:seed -w server` again.

**`400 Invalid schema for function ...: 'required' ... Missing '...'`.** A tool schema uses `.optional()`. With `strict: true`, use `.nullable()` instead.

**`context_length_exceeded`.** The conversation grew too long for the model. Click "New trip" to start a new conversation.

## Stack

| Area | Tools |
| --- | --- |
| API | Node.js, TypeScript, Express 5, OpenAI SDK, Zod, Helmet, CORS, Morgan |
| Data | PostgreSQL 17, pgvector, Drizzle ORM and drizzle-kit, drizzle-zod, Redis |
| Page | React 19, Vite, Tailwind CSS 4 with the typography plugin, react-markdown, remark-gfm |
| Tooling | tsx, concurrently, npm workspaces, Docker Compose |
