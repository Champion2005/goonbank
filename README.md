# GoonBank

Single-process Node.js + TypeScript service wrapping the Clod Ledger API (`https://clod.boratto.ca`) with:

- Automated deposit ingestion from `/entries` (10s poll, deduplicated by `clod_entry_id`)
- Reserve seeding support (transfers with memo starting with `SEED`, or from `TREASURY_OWNERS`, increase vault liquidity without creating user liabilities or earning interest)
- Automated withdrawal fulfillment via `/requests`, `/request/pay`, and `/request/cancel` with atomic LIFO/FIFO deduction and crash/timeout reconciliation
- Daily **1% compounding interest** at **12:00 AM `America/New_York`** with a 24-hour deposit lockup and idempotent `interest_runs`
- Embedded **read-only dashboard & bot integration API** hosted at `https://goonbank.apatel.xyz`:
  - `GET /` — Read-only reserve dashboard & How-To / Bot Integration Guide
  - `GET /api/overview` — Live vault snapshot, liabilities, reserve ratio, accounts, interest runs, and recent activity
  - `GET /api/accounts/:clodOwner` — Individual balance breakdown (`total`, `eligible`, `locked`, `estimatedDailyInterest`) and recent history
  - `GET /health` — Service health and Clod connection status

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
