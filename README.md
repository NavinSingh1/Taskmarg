# Taskmarg

Project management for teams: projects, tasks, boards, timelines, reports and live team chat, with six roles (founder, admin, manager, team lead, HR, employee). The name shown in the app is `APP_NAME` in `packages/shared/src/domain.ts`. Package and database names still use the earlier name, `trestle`.

## Run it on your computer

You need **Node.js 22.12 or newer** and **PostgreSQL 14 or newer**. The easiest way to get PostgreSQL is [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
docker compose up -d     # starts PostgreSQL (skip if you use your own)
npm install
npm run setup            # makes .env, creates the tables, adds the demo company
npm run dev
```

Open **http://localhost:3000**. Choose **Explore the app** for the demo, or **Start free** to make your own account.

**Your own PostgreSQL instead of Docker**

```sql
CREATE ROLE trestle LOGIN PASSWORD 'trestle' CREATEDB;
CREATE DATABASE trestle OWNER trestle;
CREATE DATABASE trestle_test OWNER trestle;   -- only for the tests
```

**Supabase as the database:** put its connection string (Connect, then Session pooler) in `DATABASE_URL` and run `npm run setup`. The tables are created for you. This project was tested with PostgreSQL 16, not with Supabase itself.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Website on 3000 and API on 4000, reloading when files change |
| `npm run build` then `npm start` | Production build and start |
| `npm run db:migrate` | Applies new files from `apps/api/prisma/migrations` |
| `npm run db:seed` | Rebuilds the demo company. Real workspaces are not touched. |
| `npm run db:reset` | **Deletes everything** and starts again. Refused in production. |
| `npm test` | Unit tests and API tests (uses `trestle_test`) |
| `npm run test:e2e` | Browser tests. Stop `npm run dev`, run `npm run build`, and once `npx playwright install chromium`. |
| `npm run typecheck` | Checks types everywhere |
| `npm run docs:api` | Writes `docs/API.md` again from the code |

API reference with "Try it" buttons: http://localhost:4000/api/docs (development only).

## Folders

```
packages/shared      Values and rules used by both sides: roles, plans, permissions, CSV reader, sample company
apps/api             NestJS API
  prisma/            Schema and SQL migrations
  scripts/           Migration runner, API reference
  src/<feature>/     One folder per feature: controller (routes), service (logic), dto (validation)
  test/              API tests
apps/web             Next.js website and app
  src/app/           Pages
  src/components/    ui (shared pieces), app (shell, dialogs), project (views), chat, settings, site (public pages)
  src/hooks/         Loading data, live updates, actions on tasks
  e2e/               Browser tests
docs/                API reference, design decisions, features, test report
```

## Turning on real services

Everything works without these. Put the keys in `.env`, never in the code. `.env.example` lists every variable.

| Service | Without keys | Variables |
|---|---|---|
| Email | Written to the log and `apps/api/.outbox` | `SMTP_URL`, `MAIL_FROM` |
| Google login | The button is hidden | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Payments | A checkout page marked "Test mode", no money moves | `BILLING_PROVIDER` and the `RAZORPAY_*` or `STRIPE_*` keys. Webhook address: `<WEB_URL>/api/v1/webhooks/razorpay` or `/stripe` |
| File storage | Files on the API's disk | `S3_*` (S3, Cloudflare R2, Supabase Storage) |
| Background jobs | Run inside the API | `REDIS_URL` |
| Slack | Each workspace adds its own webhook in Settings | none |
| AI chat summaries | The button is hidden | `ANTHROPIC_API_KEY` |
| Video call links | Links open a room on meet.jit.si | `MEETING_URL` |

## Putting it online

1. Use a managed PostgreSQL and set `DATABASE_URL`.
2. Set `NODE_ENV=production`, `WEB_URL=https://your-site`, a new `AUTH_SECRET`, `DEMO_MODE=false`, and `API_URL` as the address the web server uses to reach the API. `API_URL`, `NEXT_PUBLIC_LIVE_URL` and `MAX_UPLOAD_MB` are read by `npm run build`, so build again after changing them.
3. Live updates connect the browser straight to the API at `NEXT_PUBLIC_LIVE_URL`. The login cookie only reaches it on the same host name, so let your proxy send `https://your-site/socket.io/` to the API (with WebSocket upgrades) and set `NEXT_PUBLIC_LIVE_URL=https://your-site`.
4. Set `REDIS_URL` and `S3_BUCKET` if you run more than one API server.
5. Replace the draft texts in `src/app/privacy` and `src/app/terms`.
