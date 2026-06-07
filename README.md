# assets-db

Financial assets tracker with event visualization (payments, bonuses, amortizations) for Brazilian fixed-income securities — CRI, CRA, LCI, LCA, and Debêntures.

> Note: the application domain (UI labels, models, comments) is in Portuguese, as it models Brazilian fixed-income instruments.

## Tech stack

- **Monorepo:** pnpm workspaces
- **Web:** Next.js 15 + React 19, TanStack Query, Tailwind CSS, Radix UI / shadcn
- **API:** Fastify 5, Prisma 5, Zod
- **Database:** PostgreSQL 16 (via Docker)
- **Shared:** TypeScript package with domain types and validation shared between web and API

## Repository structure

```
.
├── apps/
│   ├── api/        # Fastify REST API + Prisma schema/migrations
│   └── web/        # Next.js frontend
├── packages/
│   └── shared/     # Shared domain types, Zod validators, helpers
├── docker-compose.yml
├── pnpm-workspace.yaml
└── package.json    # Root scripts (db, api, web)
```

## Prerequisites

- **Node.js** >= 22
- **pnpm** >= 9 (`corepack enable` is the easiest way to get it)
- **Docker** (for the PostgreSQL database)

## Getting started

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure environment variables

Copy the example env files and adjust if needed (the defaults work out of the box with the bundled Docker database):

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.local.example apps/web/.env.local
```

| File | Variable | Default | Description |
|------|----------|---------|-------------|
| `apps/api/.env` | `DATABASE_URL` | `postgresql://assets:assets@localhost:5432/assets_db?schema=public` | PostgreSQL connection string |
| `apps/api/.env` | `PORT` | `3001` | API port |
| `apps/web/.env.local` | `NEXT_PUBLIC_API_URL` | `http://localhost:3001` | Base URL the frontend uses to reach the API |

### 3. Start the database

```bash
pnpm db:up
```

### 4. Run migrations and seed data

```bash
pnpm db:migrate   # apply Prisma migrations
pnpm db:seed      # populate sample data
```

### 5. Start the apps

In separate terminals:

```bash
pnpm api:dev      # API on http://localhost:3001
pnpm web:dev      # Web on http://localhost:3000
```

Open [http://localhost:3000](http://localhost:3000).

## Available scripts

Run from the repository root:

| Script | Description |
|--------|-------------|
| `pnpm db:up` | Start the PostgreSQL container |
| `pnpm db:down` | Stop the PostgreSQL container |
| `pnpm db:logs` | Tail PostgreSQL logs |
| `pnpm db:psql` | Open a `psql` shell in the container |
| `pnpm db:migrate` | Apply Prisma migrations (dev) |
| `pnpm db:seed` | Seed the database with sample data |
| `pnpm db:studio` | Open Prisma Studio |
| `pnpm api:dev` | Start the API in watch mode |
| `pnpm web:dev` | Start the Next.js dev server |

Each workspace also exposes its own scripts (`build`, `typecheck`, `test`, `lint`). For example:

```bash
pnpm --filter @assets-db/api typecheck
pnpm --filter @assets-db/web test
pnpm --filter @assets-db/shared test
```

## Contributing

This is an open fork — you are free to work on it however you like, with any tools or workflow you prefer. Fork it, branch off, and open a pull request.

## License

[MIT](LICENSE)
