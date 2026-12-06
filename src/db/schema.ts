import {
  boolean,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  displayName: text("display_name").notNull(),
  role: text("role").notNull().default("executive"), // 'admin' | 'executive'
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  buyPrice: numeric("buy_price", { precision: 10, scale: 2 }).notNull(),
  noWarrantyPrice: numeric("no_warranty_price", { precision: 10, scale: 2 }),
  warrantyPrice: numeric("warranty_price", { precision: 10, scale: 2 }),
  stock: integer("stock").notNull().default(0),
  minStock: integer("min_stock").notNull().default(5),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const bills = pgTable("bills", {
  id: serial("id").primaryKey(),
  billNo: integer("bill_no").notNull().unique(),
  staffId: integer("staff_id").references(() => users.id, { onDelete: "set null" }),
  staffName: text("staff_name").notNull(),
  customerName: text("customer_name"),
  customerPhone: text("customer_phone"),
  paymentMethod: text("payment_method").notNull().default("cash"), // 'cash' | 'upi' | 'card'
  subtotal: numeric("subtotal", { precision: 12, scale: 2 }).notNull(),
  discount: numeric("discount", { precision: 12, scale: 2 }).notNull().default("0"),
  totalSale: numeric("total_sale", { precision: 12, scale: 2 }).notNull(),
  totalCost: numeric("total_cost", { precision: 12, scale: 2 }).notNull(),
  totalProfit: numeric("total_profit", { precision: 12, scale: 2 }).notNull(),
  amountReceived: numeric("amount_received", { precision: 12, scale: 2 }),
  clientRequestId: text("client_request_id").unique(),
  costPending: boolean("cost_pending").notNull().default(false),
  notes: text("notes"),
  status: text("status").notNull().default("completed"), // 'completed' | 'voided'
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const billItems = pgTable("bill_items", {
  id: serial("id").primaryKey(),
  billId: integer("bill_id")
    .notNull()
    .references(() => bills.id, { onDelete: "cascade" }),
  productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
  code: text("code").notNull(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  quantity: integer("quantity").notNull().default(1),
  warranty: boolean("warranty").notNull().default(false),
  unitBuy: numeric("unit_buy", { precision: 10, scale: 2 }).notNull(),
  unitSell: numeric("unit_sell", { precision: 10, scale: 2 }).notNull(),
  lineTotal: numeric("line_total", { precision: 12, scale: 2 }).notNull(),
  lineProfit: numeric("line_profit", { precision: 12, scale: 2 }).notNull(),
  costPending: boolean("cost_pending").notNull().default(false),
});

export const stockMovements = pgTable("stock_movements", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
  productCode: text("product_code").notNull(),
  changeQty: integer("change_qty").notNull(),
  reason: text("reason").notNull(), // 'initial' | 'sale' | 'restock' | 'adjustment' | 'void_restore'
  reference: text("reference"),
  actor: text("actor").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const storeSettings = pgTable("store_settings", {
  id: serial("id").primaryKey(),
  storeName: text("store_name").notNull().default("Jamal Mobitech POS"),
  currencySymbol: text("currency_symbol").notNull().default("₹"),
  noWarMultiplier: numeric("no_war_multiplier", { precision: 5, scale: 2 })
    .notNull()
    .default("2.00"),
  warMultiplier: numeric("war_multiplier", { precision: 5, scale: 2 })
    .notNull()
    .default("3.00"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const monthlyExpenses = pgTable("monthly_expenses", {
  id: serial("id").primaryKey(),
  monthKey: text("month_key").notNull(), // YYYY-MM
  category: text("category").notNull(), // 'salary' | 'electricity' | 'rent' | 'other'
  label: text("label").notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull().default("0.00"),
  status: text("status").notNull().default("due"), // 'due' | 'paid'
  notes: text("notes"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const customerDues = pgTable("customer_dues", {
  id: serial("id").primaryKey(),
  customerName: text("customer_name").notNull(),
  customerPhone: text("customer_phone"),
  itemName: text("item_name").notNull(),
  buyPrice: numeric("buy_price", { precision: 10, scale: 2 }).notNull().default("0.00"),
  sellPrice: numeric("sell_price", { precision: 10, scale: 2 }).notNull(),
  profit: numeric("profit", { precision: 10, scale: 2 }).notNull().default("0.00"),
  dueDate: timestamp("due_date", { withTimezone: true }).notNull().defaultNow(),
  status: text("status").notNull().default("pending"), // 'pending' | 'paid'
  paidAt: timestamp("paid_at", { withTimezone: true }),
  sourceBillId: integer("source_bill_id").references(() => bills.id, { onDelete: "cascade" }).unique(),
  settledMethod: text("settled_method"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const restockMemos = pgTable("restock_memos", {
  id: serial("id").primaryKey(),
  supplierName: text("supplier_name").notNull(),
  memoDate: text("memo_date").notNull(), // YYYY-MM-DD
  paymentMethod: text("payment_method").notNull().default("cash"), // 'cash' | 'upi' | 'due'
  totalAmount: numeric("total_amount", { precision: 12, scale: 2 }).notNull().default("0.00"),
  paidAmount: numeric("paid_amount", { precision: 12, scale: 2 }).notNull().default("0.00"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const restockItems = pgTable("restock_items", {
  id: serial("id").primaryKey(),
  memoId: integer("memo_id")
    .notNull()
    .references(() => restockMemos.id, { onDelete: "cascade" }),
  productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
  itemName: text("item_name").notNull(),
  qty: integer("qty").notNull().default(1),
  unitRate: numeric("unit_rate", { precision: 10, scale: 2 }).notNull().default("0.00"),
  lineTotal: numeric("line_total", { precision: 12, scale: 2 }).notNull().default("0.00"),
});
