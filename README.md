# Jamal Mobitech POS!

I built this for a mobile accessories and repair shop to handle daily counter billing, stock tracking, and finding phone covers on a 30-rack wall without using barcode stickers. It runs as a Next.js web app, a Flutter app for Android and mobile web, and a PostgreSQL backend.

- **Web POS:** https://jamal-mobitech-pos.vercel.app
- **Mobile Web (`/mobile`):** https://jamal-mobitech-pos.vercel.app/mobile
- **Android APK:** https://github.com/AbhiMa09/jamal-mobitech-pos/releases/latest

## Features

### Cover Rack Locator
When you have 30 pegs of phone covers (`L1`–`L4`) and no barcodes, finding the right case takes too long.
- **Model search:** Typing part of a phone name (like `Note 12 Pro`, `V50`, or `Reno 14`) highlights the peg (`L2-R1`) and lists other models that fit the same cover.
- **Camera cutout filter:** If you are not sure of the exact phone model, you can pick from 18 rear camera cutout shapes (or use the web camera viewfinder) to narrow down the rack.
- **Quick peg drawer:** Tap a peg to adjust stock or add the cover straight to a bill.

### Billing, Dues, and Profit Tracking
- **Staff vs Admin views:** Counter staff (`Executive`) can create bills and check stock without seeing purchase prices or margins. `Admin` gets full inventory editing, profit/margin reports, and user management.
- **Checkout & dues:** Supports Cash, UPI, and Card, custom per-item prices, discounts, partial payments/customer dues, voiding bills (restores stock), and CSV export.

### Flutter Mobile App (`mobile/`)
- Companion Android app and `/mobile` web build backed by the same API routes.
- Includes an update check in Settings that links to the latest GitHub Release APK.
- GitHub Actions runs `flutter analyze`, `flutter test`, and builds the Android APKs.

## Tech Stack

- **Web & API:** Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, Drizzle ORM
- **Mobile:** Flutter (Dart), Material 3
- **Database:** PostgreSQL (Neon in production; falls back to `@electric-sql/pglite` locally)
- **Hosting & CI:** Vercel, GitHub Actions

## Running Locally

### Web App
```bash
npm install
npm run dev
```
Open http://localhost:3000. If `DATABASE_URL` is not set in `.env`, it automatically uses embedded PGlite in `./.pgdata` so you do not need a local Postgres server to test it.

### Flutter App
```bash
cd mobile
flutter pub get
flutter test
flutter run
```
