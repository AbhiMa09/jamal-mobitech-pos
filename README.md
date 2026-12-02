# Jamal Mobitech POS

A full-stack retail Point of Sale, inventory, and rack-locator system built for a mobile accessories & repair shop — combining a **Next.js** web dashboard, a **Flutter** Android & mobile web app, and a shared **Neon PostgreSQL** backend.

**Live Web POS:** [jamal-mobitech-pos.vercel.app](https://jamal-mobitech-pos.vercel.app)  
**Mobile Web App (`/mobile`):** [jamal-mobitech-pos.vercel.app/mobile](https://jamal-mobitech-pos.vercel.app/mobile)  
**Latest Android APK:** [GitHub Releases](https://github.com/AbhiMa09/jamal-mobitech-pos/releases/latest)

---

## What I Built

### 1. Visual 30-Rack Cover Locator & Camera Cutout Matcher
Finding a phone cover on a 30-peg wall without physical barcodes used to mean scanning every row manually. I built a visual locator in both the web POS and Flutter app:
- **Instant Model & Compatibility Search:** Type any partial model name (e.g. `Note 12 Pro`, `V50`, `Reno 14`) to jump straight to its exact rack (`L2-R1`) and see all cross-compatible models on that peg.
- **Camera Cutout Shape Picker:** Match a customer's phone visually using 18 custom-drawn rear camera cutout shapes (3-circle, 4-circle, squircle, iPhone, Samsung vertical, horizontal, etc.), with an optional live camera viewfinder on web.
- **Interactive 4-Line Wall Grid (`L1`–`L4`):** Highlights matching pegs in place and opens a one-handed peg drawer for stock adjustments and one-tap billing.

### 2. Billing Counter, Dues & Profit Analytics
- **Role-Based Access:** Staff (`Executive`) can bill customers and check stock without ever seeing wholesale buying costs or profit margins; `Admin` gets full inventory, margin analytics, and user management.
- **Transactional Checkout:** Sequential bill numbering, `Cash` / `UPI` / `Card` payment modes, custom per-item pricing, discounts, and atomic stock deduction in PostgreSQL.
- **Customer Dues & Sales Calendar:** Track partial payments/balances, settle dues, void bills with automatic stock restoration, and export bills to CSV.

### 3. Flutter Mobile App (`mobile/`) + Automated CI
- Built a thumb-friendly Flutter companion app supporting **Android APK** and **Flutter Web** (`/mobile`), synced with the same live API.
- **GitHub Actions CI:** Every push to `codex/mobile-release` runs `flutter analyze`, `flutter test`, builds Android debug/release APKs and iOS Simulator `.app`, and boots an Android emulator to verify the APK installs and launches cleanly.
- **In-App Update Checker:** Built-in **Check for updates** in **Settings** that checks GitHub Releases and links straight to the latest APK.

---

## Tech Stack

- **Web & API:** Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, Drizzle ORM
- **Mobile:** Flutter (Dart), Material 3, CustomPainter cutout icons
- **Database:** PostgreSQL (Neon in production, `@electric-sql/pglite` fallback locally)
- **Deployment & CI:** Vercel + GitHub Actions

---

## Running Locally

### Web POS
```bash
npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000). Locally, it falls back to embedded PostgreSQL (`@electric-sql/pglite`) automatically if `DATABASE_URL` is not set.

### Flutter Mobile App
```bash
cd mobile
flutter pub get
flutter test
flutter run
```
