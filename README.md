# Cadence

Cadence is a mock Solana DCA planner. It lets a user find tokens by name, symbol, or mint address, then choose a purchase frequency and expiry. Execution is intentionally disabled in this first version.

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

PostgreSQL and Redis are optional for rendering the mock frontend. PostgreSQL is required when calling the plan persistence endpoints. `JUPITER_API_KEY` is required for token search and remains server-side.

## Database

All application tables use the `cadence_` prefix so the database can safely be shared with other applications.

```bash
bun run db:generate
bun run db:migrate
```

## Quality checks

```bash
bun run check
bun run typecheck
bun run build
```

Nitro detects Vercel during deployment and uses the configured Bun 1.x function runtime.
