# GoonBank

Single-process Node.js + TypeScript service wrapping the Clod Ledger API (`https://clod.boratto.ca`) with:

- Automated deposit ingestion from `/entries` (10s poll, deduplicated by `clod_entry_id`)
- Automated withdrawal fulfillment via `/requests`, `/request/pay`, and `/request/cancel` with atomic LIFO/FIFO deduction and crash/timeout reconciliation
- Daily **1% compounding interest** at **12:00 AM `America/New_York`** with a 24-hour deposit lockup and idempotent `interest_runs`
- Optional Discord slash command bot (`/link`, `/balance`, `/history`, `/bank-stats`)
- Embedded **read-only dashboard** & health check (`/`, `/health`, `/api/overview`) hosted at `https://goonbank.apatel.xyz`

## Storage
Uses Node's built-in `node:sqlite` (`DatabaseSync`) in WAL mode persisted to `/data/goonbank.db` — zero native addons.

## Local Development
```bash
cp .env.example .env
npm install
npm test
npm run dev
```

## Docker
```bash
docker compose up -d --build
```
