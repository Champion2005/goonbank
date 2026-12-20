# GoonBank

Single-process Node.js + TypeScript service wrapping the Clod Ledger API (`https://clod.boratto.ca`), hosted at `https://goonbank.apatel.xyz`.

## Key Mechanics

- **0% Deposit Yield & Wealth Tax Advantage:** Deposits earn `0.00%/d` (no depositor revenue share). Depositors retain the **1% vs. 2% daily wealth tax advantage** above `¢1M` combined, instant liquidity, free bank-to-bank GoonPay™, loans, fixed-rate bonds, and Cross-Collateral with **no forfeited-yield penalty**.
- **Federal Reserve Policy Rate & Policy-Anchored Bond Curve:** Daily Policy Rate (`0.25%–2.25%/d`, neutral `1.00%/d`, updating at 12:00 AM `America/New_York`) drives loan rates, ClodStreet margin borrow rates, the bond curve (`1d 0.25%` [10–50 bps] · `3d 0.40%` [15–75 bps] · `7d 0.60%` [25–110 bps] · `30d 0.85%` [40–140 bps]), and Cross-Collateral LTV (`85% Dovish / 80% Neutral / 65% Hawkish / 60% Crunch`).
- **Bond 1% Wealth Tax Pass-Through:** Active bonds pay the 1% daily Clod wealth tax on taxable book value above the user's `¢1M` combined threshold (`personal + deposits + activeBondBookValue + reserveShareNav`). Deducted deposits-first, then proportionally across active bonds (reducing `principal` and `face_value`, tracked in `wealthTaxDeducted`).
- **Managed Reserve Pool Share Supply:**
  - `reserveEquity = max(0, vaultBalance + performingLoansPrincipal + clodStreetBacking - totalDeposits - activeBondsBookValue)`.
  - `targetReserveEquity = max(¢60M, 25% * totalCommittedLiabilities, 8% * macroCirculatingSupply) + extraOfferingCapacity`.
  - Offering is `open` when `availableOfferingCapacity >= ¢10` (mints new shares at live `sharePrice`); `full` otherwise (no dilution; direct wallet transfers overflow safely into deposits).
  - Solvency redemption floor: `redemptionEquityFloor = max(¢30M, 5% * totalCommittedLiabilities)` plus full liquid cash coverage of deposits and active bond face value. 72h lockup per stake lot, 0.50% exit fee retained in pool.
- **ClodStreet 75%/25% Revenue Split & Auto-Treasury Backing:** 75% of all ClodStreet fee revenue (commissions, margin interest, and 1.00% liquidation fees) flows via `CS_REV_SHARE` into GoonBank's Reserve Pool (`clodstreet_revenue_share`); 25% stays in ClodStreet. GoonBank automatically backs ClodStreet's vault within a scaled target band (`¢15M` floor / `¢30M` target / `¢50M` ceiling; `GB_TREASURY_TOPUP` / `CS_TREASURY_SWEEP`), counted as a NAV-neutral Reserve Pool asset (`clodStreetBacking`).
- **GoonScore™ Credit Loans (300–900):** 7-day fixed-rate continuous-compounding loans priced at `Policy Rate + Tier Spread + Utilization Surcharge`.
- **GoonPay™ & GoonWorth™:** Instant P2P transfers (`¢0` bank-to-bank and `>¢10M` wallet-to-deposit; flat `¢100,000` fee on wallet deliveries) and live net-worth tracking.

## Auth & API Endpoints

- **Web & Discord:** One-click **Clod Connect** OAuth-style auth (Discord sign-in gated by Doom Core membership).
- **Programmatic REST APIs:** `Authorization: Bearer <clod_api_key>`. Full docs at `/api-docs`.
- Key routes:
  - `GET /api/overview` — Live public rates, policy snapshot, and (when authenticated) personal/admin state
  - `GET /api/reserve` & `GET /api/v1/reserve` — Managed share supply, offering status, NAV breakdown, revenue split, solvency floor, and `clodStreetTreasury` health
  - `POST /api/admin/reserve/offering` — Admin adjustment for optional `extraOfferingCapacity`
  - `GET /api/guide` — Structured machine-readable guide JSON
  - `POST /api/v1/discord` — Discord `/goonbank`, `/gb`, and `/goonpay` webhook bridge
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
