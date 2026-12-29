<div align="center">

<img src="docs/logo.svg" alt="" width="72" />

# CORTEX

**Know what a pull request can break before you merge it.**

[![CI](https://github.com/CodeVoyager3/CORTEX/actions/workflows/ci.yml/badge.svg)](https://github.com/CodeVoyager3/CORTEX/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6)
![Next.js](https://img.shields.io/badge/Next.js-16-000000)
![Express](https://img.shields.io/badge/Express-5-444444)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169e1)

[Features](#features) · [Architecture](#architecture) · [Quick start](#quick-start) · [Configuration](#configuration) · [API](#api)

</div>

---

## Overview

A diff shows the lines that changed. It doesn't show who depends on them.

CORTEX indexes a repository into a symbol-level dependency graph. When a pull request opens or changes, it finds the callers of the changed symbols, checks your architecture rules and posts one review comment with a risk score.

## Features

| | |
|---|---|
| **Symbol-level impact** | TypeScript and JavaScript call edges resolved with `ts-morph`, followed up to 3 hops |
| **Python and C++** | Basic Tree-sitter analysis, matched by name and imports, so less precise |
| **Architecture rules** | Import boundaries from `.cortexrc.json`, always read from the base branch |
| **AI findings** | LLM review grounded in the diff and caller code. Deterministic findings still post if the LLM fails |
| **One PR comment** | Updated in place on every new push, not duplicated |
| **Dashboard** | Risk score, affected `file:line` call sites, findings and repository management |

## Architecture

<div align="center">
<img src="docs/architecture.svg" alt="CORTEX architecture diagram" width="100%" />
</div>

The server runs as **one process** by default: API, webhook receiver and workers together. They can also run separately (see [Scripts](#scripts)). Job queues live in PostgreSQL through `pg-boss`, so no Redis server is needed.

## How a review works

1. GitHub sends a `pull_request` event (`opened`, `synchronize` or `reopened`).
2. The webhook receiver verifies the signature and queues a job.
3. The review worker fetches the diff and the changed files at base and head.
4. It finds changed symbols, then walks the dependency graph to their callers.
5. It applies `.cortexrc.json` rules from the base branch.
6. An LLM reviews the diff with the affected caller code.
7. The result is saved and posted as a single PR comment.

A completed review of the same commit is reused. A review where the AI step failed is not.

### Risk score

```text
min(100, 12 × direct callers
       +  6 × 2-hop callers
       +  3 × 3-hop callers
       +  4 × affected files
       + 10 × findings)
```

It is a heuristic for ordering attention, not a probability of failure.

## Architecture rules

Add `.cortexrc.json` to the root of the repository being reviewed:

```json
{
  "rules": [
    {
      "name": "no-api-to-worker",
      "from": "app/api-service",
      "disallowImport": "worker-service",
      "severity": "high"
    }
  ]
}
```

| Field | Required | Meaning |
|---|---|---|
| `from` | yes | Files whose path contains this text |
| `disallowImport` | yes | Must not import a path containing this text |
| `severity` | no | `low`, `medium`, `high` (default) or `critical` |
| `name`, `message` | no | Label or custom message for the finding |

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16, React 19, Tailwind CSS 4, Three.js, Clerk |
| Backend | Node.js 22, Express 5, TypeScript |
| Analysis | Tree-sitter, ts-morph |
| Data | PostgreSQL 16, Prisma 7, pg-boss, Pinecone, Upstash Redis (optional) |
| AI | Groq, with Gemini and Cloudflare Workers AI as optional fallbacks |
| GitHub | GitHub App, Octokit, signed webhooks |

## Quick start

### Prerequisites

- Node.js 22
- Docker, or your own PostgreSQL 16
- A [Pinecone](https://www.pinecone.io/) serverless index: **1024 dimensions, cosine**
- A [Groq](https://console.groq.com/) API key
- A [Clerk](https://clerk.com/) application (the dashboard requires it)

### 1. Clone

```bash
git clone https://github.com/CodeVoyager3/CORTEX.git
cd CORTEX
```

### 2. Server

```bash
cd server
cp .env.example .env          # then fill in the values below
docker compose up -d postgres
npm ci
npx prisma generate
npx prisma migrate deploy
npm run dev                   # http://localhost:3001
```

With the bundled Docker database:

```env
DATABASE_URL=postgresql://postgres:password123@localhost:5432/cortex_db
```

### 3. Client

Create `client/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
```

```bash
cd client
npm ci
npm run dev                   # http://localhost:3000
```

## Configuration

Server variables (`server/.env`):

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection |
| `PINECONE_API_KEY`, `PINECONE_INDEX` | for indexing | Embeddings and vector search (index defaults to `cortex-index`) |
| `GROQ_API_KEY` | for AI | Primary LLM provider |
| `GITHUB_WEBHOOK_SECRET` | for webhooks | Verifies `x-hub-signature-256` |
| `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_APP_SLUG` | recommended | GitHub App access |
| `GITHUB_TOKEN` | no | Fallback token for local testing |
| `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY` | in production | API authentication |
| `ALLOWED_ORIGINS` | in production | Comma-separated dashboard origins |
| `GEMINI_API_KEY` | no | LLM fallback |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | no | LLM fallback |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | no | Shared cache |

> [!WARNING]
> Without the Clerk keys the API runs in **permissive mode** and every repository is visible to anyone who can reach it. Use that only on your own machine.

## GitHub App setup

1. [Create a GitHub App](https://github.com/settings/apps/new).
2. Set the webhook URL to `https://<your-server>/webhook` and choose a webhook secret.
3. Grant **Contents: Read**, **Pull requests: Read and write** and **Metadata: Read**.
4. Subscribe to **Push** and **Pull request** events.
5. Copy the App ID, private key and slug into `server/.env`.
6. Set the **Setup URL** to `https://<your-site>/setup` and tick **Redirect on update**, so people return to Cortex after choosing repositories.
7. Under **Account permissions**, grant **Email addresses: Read** (needed for sign-in).
8. Under **Optional features**, opt out of user token expiration.
9. If other people will install the App, make it public under **Advanced**.

### Sign in with GitHub (Clerk)

1. In Clerk, open **SSO connections**, enable **GitHub** and turn on **custom credentials**.
2. Copy Clerk's callback URL into the GitHub App's **Callback URL**.
3. Copy the App's **Client ID** and a new **client secret** into Clerk. Use the App's credentials, not a separate OAuth app: they let Cortex see installations made by a teammate.
4. Turn off Clerk's other sign-in methods and any extra required sign-up fields. Cortex only shows the GitHub button.

For local development, expose port 3001 with a tunnel such as `smee.io` or `ngrok`.

## API

All routes are under `/api`. Routes marked 🔒 need a signed-in user when Clerk is configured.

| Method | Route | Purpose |
|---|---|---|
| GET | `/health`, `/install-url`, `/stats` | Status, App install link and the caller's install status, totals |
| GET | `/repos`, `/repos/:id` | Repositories |
| POST | `/repos/index` 🔒 | Index a repository |
| DELETE | `/repos/:id` 🔒 | Remove a repository |
| GET | `/reviews`, `/reviews/:id` | Review reports |
| POST | `/reviews` 🔒 | Queue a PR review |
| GET | `/jobs/:queue/:id` 🔒 | Job progress |
| POST | `/chat` | Ask a question about indexed code |
| GET | `/dependencies`, `/dependencies/symbols`, `/dependencies/hotspots` | Dependency graph |
| GET | `/suggestions` | Suggested questions |

The webhook receiver is `POST /webhook`, outside `/api`.

## Project structure

```text
CORTEX/
├── client/                 Next.js app
│   ├── app/                Landing page, login, dashboard
│   ├── components/         Dashboard and landing components
│   └── lib/api.ts          Typed API client
├── server/
│   ├── index.ts            Single-process entry point
│   ├── app/
│   │   ├── api-service/    REST controllers and auth
│   │   ├── webhook-service/
│   │   └── worker-service/ Indexing, review and blast radius
│   ├── package/            AI, AST, cache, database, GitHub, queue
│   ├── prisma/             Schema and migrations
│   └── test/
├── .cortexrc.json          Rules CORTEX enforces on itself
└── .github/workflows/      CI
```

## Scripts

| Directory | Command | Does |
|---|---|---|
| `server` | `npm run dev` | API, webhooks and workers in one process |
| `server` | `npm run dev:api` · `dev:webhook` · `dev:worker` | Run one service on its own |
| `server` | `npm test` | Build and run unit tests |
| `server` | `npm run check:rules` | Check this repository against its rules |
| `server` | `npm run build && npm start` | Production server |
| `client` | `npm run lint` · `npm run build` | Lint and production build |

CI runs the schema check, migrations, tests and rules for the server, then type check, lint and build for the client.

## Limitations

- Precise call edges cover TypeScript and JavaScript only.
- Dynamic calls, reflection and runtime dependency injection may be missed.
- The dependency graph reflects the last indexed default branch.
- AI findings can be wrong. Treat them as suggestions.
