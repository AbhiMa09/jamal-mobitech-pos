import { count, sql } from "drizzle-orm";
import { drizzle as drizzlePg, NodePgDatabase } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite, PgliteDatabase } from "drizzle-orm/pglite";
import { Pool } from "pg";
import * as schema from "./schema";
import { hashPassword } from "@/lib/auth";

export type AppDatabase =
  | NodePgDatabase<typeof schema>
  | PgliteDatabase<typeof schema>;

export type DbMode = "postgres" | "pglite-local" | "pglite-memory";

interface DbGlobalState {
  db?: AppDatabase;
  mode?: DbMode;
  initPromise?: Promise<void>;
  rawExecute?: (sqlText: string) => Promise<void>;
}

const globalForDb = globalThis as unknown as { __jmPosDbState?: DbGlobalState };
if (!globalForDb.__jmPosDbState) {
  globalForDb.__jmPosDbState = {};
}
const state = globalForDb.__jmPosDbState;

async function createConnection(): Promise<{
  db: AppDatabase;
  mode: DbMode;
  rawExecute: (sqlText: string) => Promise<void>;
}> {
  const connectionString =
    process.env.DATABASE_URL || process.env.POSTGRES_URL || "";

  if (connectionString) {
    const pool = new Pool({
      connectionString,
      max: 10,
      ssl:
        connectionString.includes("localhost") ||
        connectionString.includes("127.0.0.1")
          ? undefined
          : { rejectUnauthorized: false },
    });
    const db = drizzlePg(pool, { schema });
    return {
      db,
      mode: "postgres",
      rawExecute: async (sqlText: string) => {
        await pool.query(sqlText);
      },
    };
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const isVercel = process.env.VERCEL === "1";
  const client = isVercel ? new PGlite() : new PGlite("./.pgdata");
  await client.waitReady;
  const db = drizzlePglite(client, { schema });

  return {
    db,
    mode: isVercel ? "pglite-memory" : "pglite-local",
    rawExecute: async (sqlText: string) => {
      await client.exec(sqlText);
    },
  };
}

const BOOTSTRAP_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'executive',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  buy_price NUMERIC(10, 2) NOT NULL,
  no_warranty_price NUMERIC(10, 2),
  warranty_price NUMERIC(10, 2),
  stock INTEGER NOT NULL DEFAULT 0,
  min_stock INTEGER NOT NULL DEFAULT 5,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bills (
  id SERIAL PRIMARY KEY,
  bill_no INTEGER NOT NULL UNIQUE,
  staff_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  staff_name TEXT NOT NULL,
  customer_name TEXT,
  customer_phone TEXT,
  payment_method TEXT NOT NULL DEFAULT 'cash',
  subtotal NUMERIC(12, 2) NOT NULL,
  discount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_sale NUMERIC(12, 2) NOT NULL,
  total_cost NUMERIC(12, 2) NOT NULL,
  total_profit NUMERIC(12, 2) NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'completed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bill_items (
  id SERIAL PRIMARY KEY,
  bill_id INTEGER NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  warranty BOOLEAN NOT NULL DEFAULT FALSE,
  unit_buy NUMERIC(10, 2) NOT NULL,
  unit_sell NUMERIC(10, 2) NOT NULL,
  line_total NUMERIC(12, 2) NOT NULL,
  line_profit NUMERIC(12, 2) NOT NULL
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id SERIAL PRIMARY KEY,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  product_code TEXT NOT NULL,
  change_qty INTEGER NOT NULL,
  reason TEXT NOT NULL,
  reference TEXT,
  actor TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS store_settings (
  id SERIAL PRIMARY KEY,
  store_name TEXT NOT NULL DEFAULT 'Jamal Mobitech POS',
  currency_symbol TEXT NOT NULL DEFAULT '₹',
  no_war_multiplier NUMERIC(5, 2) NOT NULL DEFAULT 2.00,
  war_multiplier NUMERIC(5, 2) NOT NULL DEFAULT 3.00,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS monthly_expenses (
  id SERIAL PRIMARY KEY,
  month_key TEXT NOT NULL,
  category TEXT NOT NULL,
  label TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'due',
  notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customer_dues (
  id SERIAL PRIMARY KEY,
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  item_name TEXT NOT NULL,
  buy_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  sell_price NUMERIC(10, 2) NOT NULL,
  profit NUMERIC(10, 2) NOT NULL DEFAULT 0,
  due_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'pending',
  paid_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_active ON products(is_active);
CREATE INDEX IF NOT EXISTS idx_bills_created_at ON bills(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bill_items_bill_id ON bill_items(bill_id);
CREATE INDEX IF NOT EXISTS idx_monthly_expenses_month ON monthly_expenses(month_key);
CREATE INDEX IF NOT EXISTS idx_customer_dues_status ON customer_dues(status);

CREATE TABLE IF NOT EXISTS restock_memos (
  id SERIAL PRIMARY KEY,
  supplier_name TEXT NOT NULL,
  memo_date TEXT NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'cash',
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  paid_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS restock_items (
  id SERIAL PRIMARY KEY,
  memo_id INTEGER NOT NULL REFERENCES restock_memos(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  item_name TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 1,
  unit_rate NUMERIC(10, 2) NOT NULL DEFAULT 0,
  line_total NUMERIC(12, 2) NOT NULL DEFAULT 0
);
`;

async function seedIfEmpty(db: AppDatabase): Promise<void> {
  const [{ value: userCount }] = await db
    .select({ value: count() })
    .from(schema.users);

  if (Number(userCount) === 0) {
    await db
      .insert(schema.users)
      .values([
        {
          username: "admin",
          passwordHash: hashPassword("admin123"),
          displayName: "Admin",
          role: "admin",
          isActive: true,
        },
        {
          username: "excutive",
          passwordHash: hashPassword("exu123"),
          displayName: "Executive",
          role: "executive",
          isActive: true,
        },
      ])
      .onConflictDoNothing();
  }

  const [{ value: settingsCount }] = await db
    .select({ value: count() })
    .from(schema.storeSettings);

  if (Number(settingsCount) === 0) {
    await db.insert(schema.storeSettings).values({
      storeName: "Jamal Mobitech POS",
      currencySymbol: "₹",
      noWarMultiplier: "2.00",
      warMultiplier: "3.00",
    });
  }
}

export async function getDb(): Promise<{ db: AppDatabase; mode: DbMode }> {
  if (!state.initPromise) {
    state.initPromise = (async () => {
      const conn = await createConnection();
      state.db = conn.db;
      state.mode = conn.mode;
      state.rawExecute = conn.rawExecute;
      let needsBootstrap = true;
      if (conn.mode === "postgres") {
        try {
          const [{ value: existingCount }] = await conn.db
            .select({ value: count() })
            .from(schema.products);
          if (Number(existingCount) > 0) {
            needsBootstrap = false;
          }
        } catch {
          needsBootstrap = true;
        }
      }
      if (needsBootstrap) {
        await conn.rawExecute(BOOTSTRAP_SQL);
      }
      try {
        await conn.rawExecute("SELECT amount_received, client_request_id, cost_pending FROM bills LIMIT 0; SELECT cost_pending FROM bill_items LIMIT 0; SELECT source_bill_id, settled_method FROM customer_dues LIMIT 0;");
      } catch (error) {
        const code = (error as { code?: string }).code;
        if (code !== "42703" && code !== "42P01") throw error;
        if (code === "42P01") await conn.rawExecute(BOOTSTRAP_SQL);
        await conn.rawExecute(`
          ALTER TABLE bills ADD COLUMN IF NOT EXISTS amount_received NUMERIC(12, 2);
          ALTER TABLE bills ADD COLUMN IF NOT EXISTS client_request_id TEXT UNIQUE;
          ALTER TABLE bills ADD COLUMN IF NOT EXISTS cost_pending BOOLEAN NOT NULL DEFAULT FALSE;
          ALTER TABLE bill_items ADD COLUMN IF NOT EXISTS cost_pending BOOLEAN NOT NULL DEFAULT FALSE;
          ALTER TABLE customer_dues ADD COLUMN IF NOT EXISTS source_bill_id INTEGER UNIQUE REFERENCES bills(id) ON DELETE CASCADE;
          ALTER TABLE customer_dues ADD COLUMN IF NOT EXISTS settled_method TEXT;
        `);
      }
      if (needsBootstrap) {
        await seedIfEmpty(conn.db);
      } else if (conn.mode === "postgres") {
        // Ensure monthly_expenses & customer_dues tables exist
        let duesNeedBootstrap = false;
        try {
          await conn.db.select({ value: count() }).from(schema.customerDues);
        } catch {
          duesNeedBootstrap = true;
        }
        if (duesNeedBootstrap) {
          await conn.rawExecute(`
            CREATE TABLE IF NOT EXISTS monthly_expenses (
              id SERIAL PRIMARY KEY,
              month_key TEXT NOT NULL,
              category TEXT NOT NULL,
              label TEXT NOT NULL,
              amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
              status TEXT NOT NULL DEFAULT 'due',
              notes TEXT,
              updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE TABLE IF NOT EXISTS customer_dues (
              id SERIAL PRIMARY KEY,
              customer_name TEXT NOT NULL,
              customer_phone TEXT,
              item_name TEXT NOT NULL,
              buy_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
              sell_price NUMERIC(10, 2) NOT NULL,
              profit NUMERIC(10, 2) NOT NULL DEFAULT 0,
              due_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
              status TEXT NOT NULL DEFAULT 'pending',
              paid_at TIMESTAMPTZ,
              notes TEXT,
              created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
          `);
        }
        const [{ value: duesCount }] = await conn.db
          .select({ value: count() })
          .from(schema.customerDues);
        if (Number(duesCount) === 0) {
          await conn.db.insert(schema.customerDues).values([
            {
              customerName: "Aftar Mama",
              itemName: "Mi 20K Power Bank",
              buyPrice: "800.00",
              sellPrice: "1600.00",
              profit: "800.00",
              status: "pending",
            },
            {
              customerName: "Aftar Mama",
              itemName: "Display",
              buyPrice: "950.00",
              sellPrice: "950.00",
              profit: "0.00",
              status: "pending",
              notes: "No profit",
            },
            {
              customerName: "On Dot Restaurant",
              itemName: "Tablet Stand",
              buyPrice: "600.00",
              sellPrice: "1000.00",
              profit: "400.00",
              status: "pending",
            },
          ]);
        }
        // Ensure restock_memos & restock_items exist on warm DBs
        let restocksNeedBootstrap = false;
        try {
          await conn.db.select({ value: count() }).from(schema.restockMemos);
        } catch {
          restocksNeedBootstrap = true;
        }
        if (restocksNeedBootstrap) {
          await conn.rawExecute(`
            CREATE TABLE IF NOT EXISTS restock_memos (
              id SERIAL PRIMARY KEY,
              supplier_name TEXT NOT NULL,
              memo_date TEXT NOT NULL,
              payment_method TEXT NOT NULL DEFAULT 'cash',
              total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
              paid_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
              notes TEXT,
              created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE TABLE IF NOT EXISTS restock_items (
              id SERIAL PRIMARY KEY,
              memo_id INTEGER NOT NULL REFERENCES restock_memos(id) ON DELETE CASCADE,
              product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
              item_name TEXT NOT NULL,
              qty INTEGER NOT NULL DEFAULT 1,
              unit_rate NUMERIC(10, 2) NOT NULL DEFAULT 0,
              line_total NUMERIC(12, 2) NOT NULL DEFAULT 0
            );
          `);
        }
      }
    })().catch((err) => {
      state.initPromise = undefined;
      throw err;
    });
  }

  await state.initPromise;
  return {
    db: state.db!,
    mode: state.mode!,
  };
}
