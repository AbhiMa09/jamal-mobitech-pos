# Graph Report - src  (2026-12-02)

## Corpus Check
- 55 files · ~53,441 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: .ico 1, .css 1)

## Summary
- 342 nodes · 1125 edges · 13 communities (12 shown, 1 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 1 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `f04c6c7b`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- inventory-manager.tsx
- cover-locator.tsx
- billing-counter.tsx
- pos-app.tsx
- getDb
- getSessionUser
- auth.ts
- BillingCounter
- dropdown-menu.tsx
- schema.ts
- ref_next
- index.ts
- layout.tsx

## God Nodes (most connected - your core abstractions)
1. `getDb()` - 40 edges
2. `InventoryManager()` - 37 edges
3. `BillingCounter()` - 36 edges
4. `getSessionUser()` - 34 edges
5. `SalesLogs()` - 33 edges
6. `Button()` - 30 edges
7. `CoverLocator()` - 29 edges
8. `DueManager()` - 26 edges
9. `SalesCalendar()` - 25 edges
10. `StaffSettings()` - 25 edges

## Surprising Connections (you probably didn't know these)
- `GET()` --calls--> `getDb()`  [EXTRACTED]
  src/app/api/health/route.ts → src/db/index.ts
- `POST()` --calls--> `getDb()`  [EXTRACTED]
  src/app/api/auth/login/route.ts → src/db/index.ts
- `POST()` --calls--> `getStoreSettings()`  [EXTRACTED]
  src/app/api/auth/login/route.ts → src/lib/pos-server.ts
- `GET()` --calls--> `getSessionUser()`  [EXTRACTED]
  src/app/api/auth/me/route.ts → src/lib/auth.ts
- `PATCH()` --calls--> `getDb()`  [EXTRACTED]
  src/app/api/bills/[id]/route.ts → src/db/index.ts

## Import Cycles
- None detected.

## Communities (13 total, 1 thin omitted)

### Community 0 - "inventory-manager.tsx"
Cohesion: 0.11
Nodes (32): InventoryManager(), DayBucket, SalesCalendar(), jumpToToday(), SalesCalendarProps, toDateKey(), SalesLogs(), SalesLogsProps (+24 more)

### Community 1 - "cover-locator.tsx"
Cohesion: 0.07
Nodes (38): VALID_TAGS, CoverLocator(), captureAndDetect(), handleAddModel(), handleAdjustQty(), handleSellCover(), stopCamera(), updateInventory() (+30 more)

### Community 2 - "billing-counter.tsx"
Cohesion: 0.12
Nodes (33): AdminDashboard(), AdminDashboardProps, BillingCounterProps, CartLine, LOGO_CATEGORIES, DueManagerProps, InventoryManagerProps, LoginScreen() (+25 more)

### Community 3 - "pos-app.tsx"
Cohesion: 0.08
Nodes (14): QueuedCoverItem, PosApp(), buttonVariants, ScrollArea(), ScrollBar(), SheetContent(), SheetOverlay(), SheetPortal() (+6 more)

### Community 4 - "getDb"
Cohesion: 0.22
Nodes (16): GET(), DELETE(), PATCH(), updateProductSchema, createProductSchema, GET(), POST(), GET() (+8 more)

### Community 5 - "getSessionUser"
Cohesion: 0.20
Nodes (15): DELETE(), PATCH(), createBillSchema, GET(), POST(), createDueSchema, currentIstMonthKey(), DEFAULT_MONTHLY_CATEGORIES (+7 more)

### Community 6 - "auth.ts"
Cohesion: 0.21
Nodes (12): loginSchema, POST(), POST(), clearSessionCookie(), createSessionToken(), getAuthSecret(), SessionUser, setSessionCookie() (+4 more)

### Community 7 - "BillingCounter"
Cohesion: 0.19
Nodes (14): BillingCounter(), addCustomToCart(), addToCart(), buildCustomLine(), clearCart(), handleSearchKeyDown(), registerCustomBillNow(), resetCustomForm() (+6 more)

### Community 9 - "schema.ts"
Cohesion: 0.16
Nodes (11): csvEscape(), GET(), GET(), billItems, bills, customerDues, monthlyExpenses, products (+3 more)

### Community 10 - "ref_next"
Cohesion: 0.21
Nodes (7): PATCH(), updateUserSchema, createUserSchema, GET(), POST(), seedIfEmpty(), hashPassword()

### Community 11 - "index.ts"
Cohesion: 0.18
Nodes (7): AppDatabase, createConnection(), DbGlobalState, DbMode, globalForDb, DEFAULT_PRODUCTS, SeedProduct

### Community 12 - "layout.tsx"
Cohesion: 0.28
Nodes (5): geistMono, metadata, montserrat, RootLayout(), Toaster()

## Knowledge Gaps
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `BillingCounter()` connect `BillingCounter` to `inventory-manager.tsx`, `cover-locator.tsx`, `billing-counter.tsx`, `pos-app.tsx`?**
  _High betweenness centrality (0.078) - this node is a cross-community bridge._
- **Should `inventory-manager.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.10909090909090909 - nodes in this community are weakly interconnected._
- **Why does `PosApp()` connect `pos-app.tsx` to `inventory-manager.tsx`, `cover-locator.tsx`, `billing-counter.tsx`, `getDb`, `BillingCounter`?**
  _High betweenness centrality (0.070) - this node is a cross-community bridge._
- **Should `cover-locator.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.06801346801346801 - nodes in this community are weakly interconnected._
- **Why does `CoverLocator()` connect `cover-locator.tsx` to `inventory-manager.tsx`, `billing-counter.tsx`, `pos-app.tsx`?**
  _High betweenness centrality (0.064) - this node is a cross-community bridge._
- **Should `billing-counter.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.12264150943396226 - nodes in this community are weakly interconnected._
- **Should `pos-app.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.07560975609756097 - nodes in this community are weakly interconnected._