<div align="center">

<img src="docs/logo.svg" alt="" width="72" />

# CORTEX

**See what depends on a change before you merge it.**

[![CI](https://github.com/CodeVoyager3/CORTEX/actions/workflows/ci.yml/badge.svg)](https://github.com/CodeVoyager3/CORTEX/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-5-cdb4f5?labelColor=141513)
![Next.js](https://img.shields.io/badge/Next.js-16-cdb4f5?labelColor=141513)
![Express](https://img.shields.io/badge/Express-5-cdb4f5?labelColor=141513)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-cdb4f5?labelColor=141513)

[Live site](https://cortex-ten-umber.vercel.app) · [Case study](docs/case-study.md) · [How it works](#how-a-review-works) · [Quick start](#quick-start) · [Deploy](#deploy) · [API](#api)

<img src="docs/landing.jpg" alt="The Cortex landing page: a sprinting cheetah leaving a trail of characters behind it" width="100%" />

</div>

## Overview

A diff shows the lines that changed. It doesn't show who depends on them.

CORTEX reads a repository into a graph of which function calls which. When a pull request opens or changes, it finds the code that depends on the change, checks your architecture rules and posts one comment with a risk score.

There is no AI involved. Every result comes from the structure of your code and the rules you set.

## Features

| | |
|---|---|
| **What depends on a change** | Follows the callers of each changed function up to three steps away, with `file:line` for every one |
| **Architecture rules** | Import boundaries from `.cortexrc.json`, always read from the base branch, so a pull request can't switch them off |
| **Untested changes** | Flags a change that affects three or more places without touching a test, and names the tests to run |
| **You choose** | Cortex reads and checks only the repositories you add, even if GitHub gives it access to all of them |
| **One comment** | Updated in place on every push, never duplicated |
| **Private by default** | People see only the repositories GitHub lets them see. Code isn't sent to an AI provider |

| Language | How callers are found |
|---|---|
| TypeScript, JavaScript | Resolved by type with `ts-morph` |
| Python | Resolved by type with [Pyright](https://github.com/microsoft/pyright). What Python only decides while running, such as a call on an object of unknown type, is marked `basic` |
| C, C++ | Resolved by type with [clangd](https://clangd.llvm.org), without building the project. Calls it can't work out, such as those in code for another system or using libraries it can't see, are matched by name and marked `basic` |

How many of the files that really broke Cortex had listed, on projects not used for tuning ([method](server/eval/README.md#rename-test)):

| TypeScript | Python | C | C++ |
|---|---|---|---|
| 93% (120 of 129) | 96% (227 of 237) | 100% (156 of 156, one project) | 86% (124 of 144) |

This test renames code, which tests and type checkers usually catch as well. Against 77 real breakages that did reach the main branch, Cortex helped far less: 8 were in a file the change hadn't touched, and it named 2 of those. Read the [case study](docs/case-study.md).

Your code is only read, never run. If the server is short of memory, or a repository takes too long, Python and C++ are matched by name between files that import each other.

### Dashboard

<img src="docs/dashboard.jpg" alt="The dashboard: open pull requests, the ones that need a look first, each with callers affected, findings and a risk score" width="100%" />

- **Repositories**: pick what to watch, and remove many at once
- **Pull requests**, live from GitHub, with the risky ones first. Each one shows what depends on it as a 3D graph
- **Findings** across every open pull request
- **Code explorer**: pick any function to see what depends on it, as a 3D graph or a list
- **Usage**: repositories, storage and pull requests per GitHub account, next to the limits of the Free plan. Limits are off unless you [switch them on](#limits)
- **Search** pull requests, functions and repositories with <kbd>⌘K</kbd> or <kbd>Ctrl K</kbd>

<details>
<summary>What one review looks like</summary>
<br />
<img src="docs/review.jpg" alt="One review: the risk score, tests to run, findings, and the affected code one, two and three steps away" width="100%" />
</details>

Screenshots show sample data.

<img src="docs/explorer.jpg" alt="The code explorer: a 3D graph with Headers.get in the middle and everything that depends on it in rings around it. One function two steps away is selected, and the way the change reaches it is lit up." width="100%" />

Each ring is one step further from the function you picked, and each line is a real use in your code. Pick a dot to see how a change gets there. On a pull request, everything it changed sits in the middle, and picking one change shows what that one reaches.

## Architecture

<img src="docs/architecture.svg" alt="Architecture: GitHub sends events to the Cortex server, which queues jobs. The review worker reads the change, walks the symbol graph in PostgreSQL and posts one comment back. The website uses the server's REST API." width="100%" />

The API, webhook receiver and both workers run as **one process** by default, and can also [run separately](#scripts). Job queues live in PostgreSQL, so no Redis server is needed.

### How a review works

The numbers match the diagram.

1. **A pull request opens or gets new commits.** GitHub sends an event to the webhook receiver.
2. **The signature is checked** and the job is queued.
3. **The review worker picks it up.**
4. **It fetches the diff and the changed files**, finds the functions that changed, follows their callers through the graph, checks your rules and scores the risk.
5. **It saves the review and posts one comment.** Later pushes update that same comment.

Checking the same commit again reuses the saved review.

### Risk score

```text
raw   = 12 × direct callers + 6 × 2-hop callers + 3 × 3-hop callers
      +  4 × affected files + finding weights
score = 100 × raw / (raw + 80)
```

| Finding | Weight | Lowest possible score |
|---|---|---|
| Critical | 35 | 65 |
| High | 25 | 40 |
| Medium | 12 | |
| Low | 5 | |

Below 30 is low, 30 to 64 is moderate and 65 or more is high. The score says where to look first. It is not the chance of a failure.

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
| Frontend | Next.js 16, React 19, Tailwind CSS 4, GSAP and Lenis for scroll |
| Backend | Node.js 22, Express 5, TypeScript |
| Analysis | Tree-sitter, ts-morph, Pyright, clangd |
| Data | PostgreSQL 16, Prisma 7, pg-boss, Upstash Redis (optional) |
| GitHub | GitHub App, Octokit, signed webhooks |

## Quick start

### Prerequisites

- Node.js 22
- Docker, or your own PostgreSQL 16
- A [GitHub App](#github-app-setup), for sign-in and pull request checks. To look around without one, set `AUTH_DISABLED=true`

### 1. Clone

```bash
git clone https://github.com/CodeVoyager3/CORTEX.git
cd CORTEX
```

### 2. Server

```bash
cd server
cp .env.example .env          # set DATABASE_URL and GITHUB_WEBHOOK_SECRET
docker compose up -d postgres
npm ci
npx prisma generate
npx prisma migrate deploy
npm run dev                   # http://localhost:3001
```

With the bundled Docker database, in `server/.env`:

```env
DATABASE_URL=postgresql://postgres:password123@localhost:5432/cortex_db
GITHUB_WEBHOOK_SECRET=any-value-for-local-use
```

### 3. Client

Create `client/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:3001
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
| `GITHUB_WEBHOOK_SECRET` | yes | Verifies that events come from GitHub. The server won't start without it; locally, any value works |
| `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_APP_SLUG` | recommended | GitHub App access |
| `GITHUB_TOKEN` | no | Fallback token for local testing |
| `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET` | for sign-in | Sign in with GitHub. The secret also encrypts session cookies |
| `AUTH_DISABLED` | no | `true` skips sign-in, for local use only |
| `ALLOWED_ORIGINS` | in production | Comma-separated site addresses people can sign in from |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | no | Shared cache, useful when you run more than one server |
| `MAX_INDEX_FILES`, `MAX_INDEX_BYTES` | no | Largest repository to read. Defaults: 2,500 files and 25 MB |
| `FREE_LIMITS` | no | `on` applies the [Free plan's limits](#limits). Off by default |
| `UNLIMITED_ACCOUNTS` | no | Comma-separated GitHub names the limits never apply to, such as your own |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | to sell Pro | See [payments](#payments) |
| `RAZORPAY_PLAN_PRO_INR`, `RAZORPAY_PLAN_PRO_USD` | to sell Pro | The plans people pay for, `plan_…`. One is enough |
| `MAX_DATABASE_MB` | no | Size your database plan allows. With limits on, new repositories are refused once 80% is used |
| `PYTHON_ANALYSIS` | no | `off` matches Python by name instead of starting Pyright, which needs at least 700 MB of free memory |
| `PYTHON_ANALYSIS_SECONDS` | no | Longest Pyright may take on one repository. Default: 300 |
| `CPP_ANALYSIS`, `CPP_ANALYSIS_SECONDS` | no | The same two settings for C and C++ |
| `CLANGD_PATH` | no | Your own clangd. Without it, the server downloads one (25 MB, checked against a fixed hash) the first time it reads C or C++ |

The client needs one: `NEXT_PUBLIC_API_URL`, the server's address. It is read at build time.

> [!WARNING]
> With `AUTH_DISABLED=true` every repository is visible to anyone who can reach the API. Use that only on your own machine.

## GitHub App setup

1. [Create a GitHub App](https://github.com/settings/apps/new).
2. Set the webhook URL to `https://<your-server>/webhook` and choose a webhook secret.
3. Grant **Contents: Read**, **Pull requests: Read and write** and **Metadata: Read**.
4. Subscribe to **Push** and **Pull request** events.
5. Copy the App ID, private key and slug into `server/.env`.
6. Untick **Request user authorization (OAuth) during installation**, then set the **Setup URL** to `https://<your-site>/setup` and tick **Redirect on update**, so people return to Cortex after choosing repositories.
7. Set the **Callback URL** to `https://<your-site>/api/auth/callback`. For local work, add `http://localhost:3000/api/auth/callback` too.
8. Copy the **Client ID** and a new **client secret** into `server/.env` as `GITHUB_APP_CLIENT_ID` and `GITHUB_APP_CLIENT_SECRET`.
9. Under **Optional features**, opt out of user token expiration. Otherwise people sign in again every 8 hours.
10. If other people will install the App, make it public under **Advanced**.

For local development, expose port 3001 with a tunnel such as `smee.io` or `ngrok`.

## Deploy

The website and the server deploy separately from this one repository.

| | Website | Server |
|---|---|---|
| Runs on | Vercel, or any Next.js host | Railway, or any Node.js 22 host |
| Root directory | `client` | `server` |
| Build | `npm run build` | `npm run build` |
| Start | `npm start` | `npm start` |
| Set | `NEXT_PUBLIC_API_URL` | The [server variables](#configuration) |

1. Run `npx prisma migrate deploy` against the production database before each release that adds a migration.
2. Add the website's address to `ALLOWED_ORIGINS` on the server, or sign-in is refused.
3. Point the GitHub App's webhook at the server, and its callback and setup URLs at the website. If you move the server to a new host, update the webhook URL too, or new pull requests stop being checked.

To check it, open `https://<your-site>/api/me`. It answers `{"user":null}` when you're signed out.

### Uptime

`/uptime` shows whether Cortex is ready and how the last 24 hours and 30 days went. The server checks itself, its database, its job queue and GitHub once a minute. Minutes without a check are minutes it wasn't running, so outages show up afterwards even though nothing could be recorded during them.

While the server is down, the page still says so and shows the last saved history. To keep that copy fresh without visitors, the server opens the page every ten minutes. For that it needs the website's address as the first one in `ALLOWED_ORIGINS`.

To be told about outages, point a monitor such as UptimeRobot at `https://<your-site>/api/ready`. It answers 200 when Cortex can work and 503 when it can't.

## API

All routes are under `/api`. Routes marked 🔒 need a signed-in user.

| Method | Route | Purpose |
|---|---|---|
| GET | `/auth/login`, `/auth/callback`, `/me` | GitHub sign-in, current user |
| POST | `/auth/logout` | Sign out |
| GET | `/uptime`, `/ready` | What works right now with the last 30 days, and a plain 200 or 503 for monitors |
| GET | `/health`, `/install-url`, `/stats` | Status, App install link and the caller's install status, totals |
| GET | `/repos`, `/repos/:id` | Repositories |
| POST | `/installations/sync` 🔒 | Ask GitHub which repositories the caller can add. `add` names the ones to add and read |
| POST | `/repos/index` 🔒 | Index a repository |
| DELETE | `/repos/:id` 🔒 | Remove a repository |
| GET | `/pulls` | Recent pull requests, live from GitHub |
| GET | `/reviews`, `/reviews/:id` | Review reports |
| GET | `/findings` | Findings from the latest review of each pull request |
| POST | `/reviews` 🔒 | Queue a PR review |
| GET | `/jobs/:queue/:id` 🔒 | Job progress |
| GET | `/dependencies`, `/dependencies/symbols`, `/dependencies/hotspots` | Dependency graph |

The webhook receiver is `POST /webhook`, outside `/api`. The browser reaches `/api` through the website's own address, which keeps the sign-in cookie first-party.

## Project structure

```text
CORTEX/
├── client/                 Next.js app
│   ├── app/                Landing page, sign-in, setup, dashboard
│   ├── components/
│   │   ├── brand/          Logo, and tokens.ts: every brand colour and font
│   │   ├── dashboard/      Sidebar, search and review views
│   │   └── signal/         Landing page and its cheetah film
│   └── lib/api.ts          Typed API client
├── server/
│   ├── index.ts            Single-process entry point
│   ├── app/
│   │   ├── api-service/    REST controllers and auth
│   │   ├── webhook-service/
│   │   └── worker-service/ Indexing, review and blast radius
│   ├── package/            AST, auth, cache, database, GitHub, queue
│   ├── prisma/             Schema and migrations
│   └── test/
├── docs/                   Diagram and screenshots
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
| `server` | `npm run build && npm run usage` | List what every account uses, to help choose limits. Only reads the database |
| `server` | `npm run eval` | Score accuracy against [hand-labelled pull requests](server/eval/README.md) |
| `server` | `npm run build && npm start` | Production server |
| `client` | `npm run lint` · `npm run build` | Lint and production build |

CI runs the schema check, migrations, tests and rules for the server, then type check, lint and build for the client.

## Limits

Off by default. With `FREE_LIMITS=on`, every GitHub account (a person or an organization, however many people are in it) gets:

| | Free | Pro | When it's reached |
|---|---|---|---|
| Repositories | 3 | 15 | No more can be added until one is removed. Those already added stay |
| Storage | 50 MB, about 230,000 lines of code | 500 MB | A new repository that doesn't fit isn't stored. One already added may grow 10% past the limit, then reviews keep using its earlier code and say so |
| Pull requests | 50 a month | 500 a month | New ones aren't checked, and one comment on each says so. One that was already checked this month can be checked again freely |

The numbers are in [`server/package/usage/limits.ts`](server/package/usage/limits.ts). If something about a limit can't be worked out, Cortex goes ahead.

Jobs take turns between accounts, whether limits are on or not, and a newer push replaces older ones still waiting.

## Payments

Pro is sold through [Razorpay Subscriptions](https://razorpay.com/docs/payments/subscriptions/), in rupees, US dollars or both. It's on sale once the limits are on and these are set:

1. In the Razorpay dashboard, create one **monthly** plan per currency. Their prices are the ones Cortex shows. Put their IDs in `RAZORPAY_PLAN_PRO_INR` and `RAZORPAY_PLAN_PRO_USD`.
2. Generate an API key and set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
3. Add a webhook to `https://<your-server>/webhook/razorpay` for all `subscription.*` events. Choose a long random secret and set the same one as `RAZORPAY_WEBHOOK_SECRET`.

Start with Razorpay's test mode: its keys, plans and webhook are separate from the live ones. Dollar prices also need international payments switched on in your Razorpay account.

People enter payment details only in Razorpay's own checkout. Who is on Pro is always what Razorpay says: its notifications only tell Cortex to ask. A failed payment leaves Pro on for a week while Razorpay retries. Cancelling keeps it until the paid month ends, and nothing is deleted afterwards.

### Policy pages

Razorpay asks for terms, privacy, refunds, delivery and contact pages before it allows live payments. They're written, but stay hidden until you fill in who runs your copy in [`client/lib/business.ts`](client/lib/business.ts). Then they appear at `/terms`, `/privacy`, `/refunds`, `/delivery` and `/contact`, and are linked from the footer, pricing, sign-in and checkout.

They describe how this version of Cortex handles data. If you change what it stores or which services it uses, change them too, and have a lawyer read them before you rely on them.

## Limitations

- C and C++ are read without building them. Generated headers, code for another system and heavy templates are traced less reliably.
- Dynamic calls, reflection and runtime dependency injection may be missed.
- Three or fewer repositories are added automatically. With more, you pick them in the dashboard.
- The graph reflects the default branch as last read.
- Files over 500 KB or 15,000 lines are skipped, and so are generated folders such as `dist` and `vendor`.

## Credits

- Hero film: adapted from [Cheetahs on the Edge (Director's Cut)](https://commons.wikimedia.org/wiki/File:Cheetahs_on_the_Edge_(Director%27s_Cut).ogv) by Gregory Wilson, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). One stride was cut out and looped; the background was blurred, extended and graded.
- Code samples on the landing page: [ky](https://github.com/sindresorhus/ky), MIT licence.
