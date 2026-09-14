# Cadence

Cadence is a Solana DCA planner. It lets a user find tokens by name, symbol, or mint address, choose a purchase frequency and expiry, and submit a job to PostgreSQL. A worker simulates execution by logging jobs, waiting two seconds, and scheduling their next occurrence.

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

## Repository layout

This monorepo uses a single root `package.json` and `bun.lock` so both apps use the same dependency versions. Install and run all commands from the repository root.

```text
apps/
  web/                  # Full-stack TanStack Start app and API
  worker/               # PostgreSQL job polling service (Bun runtime)
db/                     # Shared connection, tables, queries, and job schemas
drizzle/                # Shared SQL migrations and metadata
drizzle.config.ts
package.json            # All dependencies and scripts
tsconfig.json           # Shared TypeScript settings and aliases
.env.example
.env.local              # Shared local environment (gitignored)
```

TypeScript and Biome configuration live at the repository root. Both apps and shared database code use the same `tsconfig.json`, which includes browser and Bun types. App directories have no separate package manifests or TypeScript configs.

## Local development

```bash
bun install
cp .env.example .env.local
bun run dev
```

The app runs at `http://localhost:3000`. API documentation is available at `http://localhost:3000/api/docs` and the OpenAPI document at `http://localhost:3000/api/openapi.json`.

`bun run dev` (or `bun run dev:web`) starts the web app; run `bun run dev:worker` in another terminal to start the worker with file watching. Use `build:web`, `build:worker`, `start:web`, and `start:worker` for app-specific builds and startup.

Environment files belong at the repository root. Bun loads them for both apps when using the root scripts, Vite's `envDir` points to the root, and Drizzle loads `.env.local` before `.env`. Deployment environment variables can be supplied directly by the host.

PostgreSQL and Redis are optional for rendering the frontend. PostgreSQL is required for submitting jobs and for the job/plan persistence endpoints. `JUPITER_API_KEY` is required for token search and remains server-side.

## Database

All application tables use the `cadence_` prefix so the database can safely be shared with other applications.

```bash
bun run db:migrate
```

The initial migration is included in `drizzle/` and creates both jobs and plans. Set `DATABASE_URL` in `.env.local` before migrating. If your development database already has tables created with `db:push`, use `bun run db:push` to sync it instead of applying the initial migration over those tables. For future schema changes, run `bun run db:generate` and commit the generated migrations.

Both apps can import the same database modules using `#db/*`, configured in the root package imports and TypeScript paths:

```ts
import { getDb } from '#db/index'
import { jobs } from '#db/schema'

const rows = await getDb().select().from(jobs).limit(25)
```

Database modules are for server/worker code. Shared job validation and types live in `db/jobs.schema.ts`, with no dependency on the web app. The `#/...` alias remains specific to web source files.

## Jobs API

The frontend uses typed oRPC calls at `/api/rpc`. The same procedures are available as REST endpoints, with a separate interactive **Swagger UI at `/api/docs`**. Open a Jobs operation and use **Try it out** to submit requests. The OpenAPI specification is at `/api/openapi.json`.

| Method | Path | Operation |
| --- | --- | --- |
| POST | `/api/jobs` | Create a queued job (201) |
| GET | `/api/jobs` | List jobs, newest first |
| GET | `/api/jobs/{id}` | Read one job |
| PATCH | `/api/jobs/{id}` | Partially update a queued job |
| DELETE | `/api/jobs/{id}` | Permanently delete a queued job; returns `{ id }` |

Create requires `type`, `payload` (a JSON object), and `payloadVersion` (a nonempty string). Payload contents are opaque to this API; the worker currently logs them without executing type-specific handlers. When PATCH includes `payload`, it replaces the entire payload. Omitted fields are preserved; `expiresAt` and `recurrence` can be cleared with `null`. Empty patches and unknown write fields are rejected.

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

Timestamps use ISO 8601 strings with a timezone and are stored as PostgreSQL `timestamptz`. Expiry must be after `runAt`. A polling index covers queue, status, run time, and priority.

## Worker

Set `DATABASE_URL` in the root `.env.local`, apply migrations, and run:

```bash
bun run dev:worker
# Or build and run:
bun run build:worker
bun run start:worker
```

The worker polls all queues, selecting the oldest due `queued` job by `createdAt` (then ID), ignoring priority for this initial FIFO implementation. Future jobs remain queued without blocking due jobs. When idle or after an error, it waits one second before polling again.

For each due job, it logs the full job details once per processing attempt, waits two seconds, creates a successor if `recurrence` is set, marks the original `succeeded` with `completedAt`, and logs completion after the transaction commits. Successors preserve the job's type, queue, payload/version, priority, recurrence, expiry, and attempt budget; their status and execution metadata use fresh defaults.

Recurrence is calculated from completion in UTC: daily adds one day, weekly seven, biweekly fourteen, and monthly one calendar month, clamping to the month's last day. Jobs without recurrence run once. Expired jobs are cancelled, and successors at or beyond expiry are not created.

The selection, simulated work, successor insertion, and completion share a transaction using `FOR UPDATE SKIP LOCKED`. Concurrent workers cannot claim the same row. Errors or crashes roll back database changes so the job remains available; a retry may repeat its processing log. `running` is transaction-local until completion, and bounded retries/leases are not implemented. SIGINT/SIGTERM finish the current job and close the database pool.

## Additional Jobs API details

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

`check` runs Biome across the repository. `typecheck` checks both apps and shared database code using the root `tsconfig.json`. `build` builds both apps. The local web output is `.output/` at the repository root; start it with `bun run start:web`. Bun bundles worker source and shared local imports into `apps/worker/dist/`, leaving third-party packages external; start it with `bun run start:worker` using the root dependency installation.

Job integration tests apply migrations to a disposable PostgreSQL database and exercise the real OpenAPI and RPC handlers, JSON persistence, validation, pagination, and edit/delete conflicts:

```bash
TEST_DATABASE_URL=postgres://postgres:password@localhost:5432/cadence_test bun run test:jobs
TEST_DATABASE_URL=postgres://postgres:password@localhost:5432/cadence_worker_test bun run test:worker
```

Worker tests require a separate empty, disposable database (test jobs are deleted during cleanup). They cover FIFO/due selection, the two-second delay, recurrence, expiry, and concurrent claiming, plus UTC calendar edge cases.

For Vercel, use the repository root as the project Root Directory, `bun install --frozen-lockfile` as the install command, and `bun run build:web` as the build command. Nitro detects Vercel during deployment, writes `.vercel/output/` at the repository root, and uses the configured Bun 1.x function runtime.
