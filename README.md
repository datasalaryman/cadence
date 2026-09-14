# Cadence

Cadence is a Solana DCA planner. It lets a user find tokens by name, symbol, or mint address, choose a purchase frequency and expiry, and submit a job to PostgreSQL. Jobs are queued for a future worker; execution is not implemented yet.

## Stack

- TanStack Start and React 19
- Tailwind CSS and shadcn/ui
- TanStack Form
- oRPC with Swagger OpenAPI documentation
- Drizzle ORM and PostgreSQL
- Redis caching
- Jupiter Tokens API V2 search
- Nitro with the Vercel Bun runtime
- Biome

## Local development

```bash
bun install
cp .env.example .env.local
bun run dev
```

The app runs at `http://localhost:3000`. API documentation is available at `http://localhost:3000/api/docs` and the OpenAPI document at `http://localhost:3000/api/openapi.json`.

PostgreSQL and Redis are optional for rendering the frontend. PostgreSQL is required for submitting jobs and for the job/plan persistence endpoints. `JUPITER_API_KEY` is required for token search and remains server-side.

## Database

All application tables use the `cadence_` prefix so the database can safely be shared with other applications.

```bash
bun run db:migrate
```

The initial migration is included in `drizzle/` and creates both jobs and plans. Set `DATABASE_URL` in `.env.local` before migrating. If your development database already has tables created with `db:push`, use `bun run db:push` to sync it instead of applying the initial migration over those tables. For future schema changes, run `bun run db:generate` and commit the generated migrations.

## Jobs API

The frontend uses typed oRPC calls at `/api/rpc`. The same procedures are available as REST endpoints, with a separate interactive **Swagger UI at `/api/docs`**. Open a Jobs operation and use **Try it out** to submit requests. The OpenAPI specification is at `/api/openapi.json`.

| Method | Path | Operation |
| --- | --- | --- |
| POST | `/api/jobs` | Create a queued job (201) |
| GET | `/api/jobs` | List jobs, newest first |
| GET | `/api/jobs/{id}` | Read one job |
| PATCH | `/api/jobs/{id}` | Partially update a queued job |
| DELETE | `/api/jobs/{id}` | Permanently delete a queued job; returns `{ id }` |

Create requires `type`, `payload` (a JSON object), and `payloadVersion` (a nonempty string). Payload contents are opaque to this API; the future worker will interpret them using the job type and version. When PATCH includes `payload`, it replaces the entire payload. Omitted fields are preserved; `expiresAt` and `recurrence` can be cleared with `null`. Empty patches and unknown write fields are rejected.

Worker metadata is stored in top-level columns:

| Fields | Meaning / defaults |
| --- | --- |
| `id` | Generated UUID |
| `type`, `queue` | Handler and routing queue (`default`) |
| `priority` | 0–100, higher first among eligible jobs; default 0 |
| `runAt`, `expiresAt` | Earliest execution time (now) and optional expiry (null) |
| `recurrence` | Optional `daily`, `weekly`, `biweekly`, or `monthly` cadence |
| `maxAttempts` | Total attempt budget, 1–100; default 3 |
| `status`, `attempts` | Worker-owned lifecycle state (`queued`) and attempt count (0) |
| `lockedBy`, `lockedAt` | Worker ownership / lease timestamp; initially null |
| `startedAt`, `completedAt`, `lastError` | Worker execution tracking; initially null |
| `createdAt`, `updatedAt` | Server-managed timestamps |

Timestamps use ISO 8601 strings with a timezone and are stored as PostgreSQL `timestamptz`. Expiry must be after `runAt`. Recurrence is stored as scheduling intent; recurrence calculation and worker claiming/retries are future worker responsibilities. A polling index covers queue, status, run time, and priority. The future worker should claim eligible rows atomically (for example, using `FOR UPDATE SKIP LOCKED`) and maintain the worker-owned fields and `updatedAt`.

Public clients cannot set status, attempt counts, locks, or execution timestamps. Status values are `queued`, `running`, `succeeded`, `failed`, and `cancelled`. Edits/deletes lock the row and return **409** once it is no longer queued. Missing IDs return **404**; invalid input returns **400**. The API currently follows the application's unauthenticated access model; jobs are shared across callers.

List accepts `status`, `queue`, `type`, `limit` (default 25, maximum 100), and `offset` (default 0), and returns `{ items, nextOffset }`. Use `nextOffset` for the next page; null means the end. Offset pagination reflects current database contents and is not a snapshot across concurrent writes.

```bash
curl http://localhost:3000/api/jobs \
  -H 'Content-Type: application/json' \
  -d '{
    "type": "example",
    "payloadVersion": "1",
    "payload": { "message": "hello", "options": { "enabled": true } },
    "queue": "default",
    "priority": 10,
    "maxAttempts": 3
  }'
```

Frontend usage (the DCA planner already submits through this client):

```ts
import { client, orpc } from '#/orpc/client'

const job = await client.jobs.create({
  type: 'example',
  payloadVersion: '1',
  payload: { message: 'hello' },
})
await client.jobs.get({ id: job.id })
await client.jobs.update({ id: job.id, priority: 5 })
await client.jobs.delete({ id: job.id })

// TanStack Query: useQuery(orpc.jobs.list.queryOptions({ input: {} }))
// TanStack mutations: useMutation(orpc.jobs.create.mutationOptions())
```

## Quality checks

```bash
bun run check
bun run typecheck
bun run build
```

Job integration tests apply migrations to a disposable PostgreSQL database and exercise the real OpenAPI and RPC handlers, JSON persistence, validation, pagination, and edit/delete conflicts:

```bash
TEST_DATABASE_URL=postgres://postgres:password@localhost:5432/cadence_test bun run test:jobs
```

Nitro detects Vercel during deployment and uses the configured Bun 1.x function runtime.
