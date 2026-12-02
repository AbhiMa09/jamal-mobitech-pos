# Jamal Mobitech POS

An online, SQL-backed Point of Sale (POS), inventory management, and profit analytics web application built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **shadcn/ui**, and **PostgreSQL / Drizzle ORM**.

## Features

- **Role-Based Authentication (HTTP-only signed sessions + scrypt password hashing)**
  - **Executive** (`excutive` / `exu123`): Accesses Billing Counter only; buying costs and profit margins are never exposed by the API.
  - **Admin** (`admin` / `admin123`): Full access to Billing Counter, Admin Business Dashboard, Inventory Management, Sales & Profit Logs, CSV Export, and Staff & Store Settings.
- **SQL Backend & Future Compatibility (`src/db/schema.ts`)**
  - Relational PostgreSQL schema via Drizzle ORM: `users`, `products`, `bills`, `bill_items`, `stock_movements`, and `store_settings`.
  - Transactional billing (`POST /api/bills`) with automatic stock deduction, sequential bill numbers (`#1001+`), optional customer info, payment methods (`cash`, `upi`, `card`), discounts, and stock audit trail.
  - Supports **Bill Voiding** (`PATCH /api/bills/[id]`) with automatic stock restoration, **Custom Per-SKU Price Overrides**, **Configurable Multipliers**, and **Staff Account Management**.
  - **Zero-Config Local + Cloud SQL**: Uses `DATABASE_URL` / `POSTGRES_URL` (Neon, Supabase, Vercel Postgres, or any PostgreSQL) when configured, and automatically falls back to embedded PostgreSQL (`@electric-sql/pglite` in `./.pgdata`) locally.

## Getting Started Locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Deploying to Vercel

1. Add a PostgreSQL database (such as **Neon**, **Supabase**, or **Vercel Postgres**) in Vercel Storage so `DATABASE_URL` (or `POSTGRES_URL`) is injected.
2. Set `AUTH_SECRET` in Vercel Environment Variables to a long random secret.
3. Deploy — tables and the initial 122-item catalog + default staff accounts seed automatically on first request.
