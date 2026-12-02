import { NextResponse } from "next/server";
import { and, asc, desc, eq, ilike, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { roundCurrency } from "@/lib/pos-types";

const DEFAULT_MONTHLY_CATEGORIES = [
  { category: "salary", label: "Abhi (Employee Salary)" },
  { category: "electricity", label: "Electricity Due" },
  { category: "rent", label: "Rent Due" },
] as const;

function currentIstMonthKey(): string {
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export async function GET(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const isAdmin = session.role === "admin";

  try {
    const { searchParams } = new URL(request.url);
    const includeExpenses = searchParams.get("includeExpenses") !== "false";
    const monthParam = searchParams.get("month")?.trim() || currentIstMonthKey();
    const monthKey = /^\d{4}-\d{2}$/.test(monthParam)
      ? monthParam
      : currentIstMonthKey();

    const { db } = await getDb();

    let expenses: Array<{
      id: number;
      monthKey: string;
      category: string;
      label: string;
      amount: number;
      status: "due" | "paid";
      notes: string | null;
      updatedAt: string;
    }> = [];

    if (isAdmin && includeExpenses) {
      let expenseRows = await db
        .select()
        .from(schema.monthlyExpenses)
        .where(eq(schema.monthlyExpenses.monthKey, monthKey))
        .orderBy(asc(schema.monthlyExpenses.id));

      const existingCats = new Set(expenseRows.map((e) => e.category));
      const missing = DEFAULT_MONTHLY_CATEGORIES.filter(
        (d) => !existingCats.has(d.category)
      );
      if (missing.length > 0) {
        await db.insert(schema.monthlyExpenses).values(
          missing.map((m) => ({
            monthKey,
            category: m.category,
            label: m.label,
            amount: "0.00",
            status: "due",
          }))
        );
        expenseRows = await db
          .select()
          .from(schema.monthlyExpenses)
          .where(eq(schema.monthlyExpenses.monthKey, monthKey))
          .orderBy(asc(schema.monthlyExpenses.id));
      }

      expenses = expenseRows.map((e) => ({
        id: e.id,
        monthKey: e.monthKey,
        category: e.category,
        label: e.label,
        amount: Number(e.amount),
        status: e.status as "due" | "paid",
        notes: e.notes,
        updatedAt: e.updatedAt.toISOString(),
      }));
    }

    const dueRows = await db
      .select()
      .from(schema.customerDues)
      .orderBy(asc(schema.customerDues.status), desc(schema.customerDues.dueDate));

    return NextResponse.json({
      monthKey,
      expenses,
      customerDues: dueRows.map((d) => ({
        id: d.id,
        sourceBillId: d.sourceBillId,
        customerName: d.customerName,
        customerPhone: d.customerPhone,
        itemName: d.itemName,
        ...(isAdmin
          ? {
              buyPrice: Number(d.buyPrice),
              profit: Number(d.profit),
            }
          : {}),
        sellPrice: Number(d.sellPrice),
        dueDate: d.dueDate.toISOString(),
        status: d.status as "pending" | "paid",
        paidAt: d.paidAt ? d.paidAt.toISOString() : null,
        notes: d.notes,
      })),
    });
  } catch (error) {
    console.error("GET /api/dues error:", error);
    return NextResponse.json(
      { error: "Failed to load dues and monthly expenses" },
      { status: 500 }
    );
  }
}

const createDueSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("customer_due"),
    customerName: z.string().trim().min(1).max(100),
    customerPhone: z.string().trim().max(25).optional().nullable(),
    itemName: z.string().trim().min(1).max(120),
    buyPrice: z.coerce.number().min(0).default(0),
    sellPrice: z.coerce.number().min(0),
    dueDate: z.string().trim().optional().nullable(),
    notes: z.string().trim().max(300).optional().nullable(),
  }),
  z.object({
    type: z.literal("expense"),
    monthKey: z.string().regex(/^\d{4}-\d{2}$/),
    label: z.string().trim().min(1).max(100),
    amount: z.coerce.number().min(0).default(0),
    status: z.enum(["due", "paid"]).default("due"),
    notes: z.string().trim().max(300).optional().nullable(),
  }),
]);

export async function POST(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = createDueSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid payload" },
        { status: 400 }
      );
    }

    const { db } = await getDb();
    const data = parsed.data;

    if (data.type === "customer_due") {
      let buy = session.role === "admin" ? roundCurrency(data.buyPrice) : 0;
      if (buy === 0) {
        const [matchedProd] = await db
          .select({ buyPrice: schema.products.buyPrice })
          .from(schema.products)
          .where(ilike(schema.products.name, data.itemName))
          .limit(1);
        if (matchedProd) {
          buy = roundCurrency(Number(matchedProd.buyPrice));
        }
      }
      const sell = roundCurrency(data.sellPrice);
      const profit = roundCurrency(sell - buy);
      const dueDate =
        data.dueDate && !Number.isNaN(new Date(data.dueDate).getTime())
          ? new Date(data.dueDate)
          : new Date();

      const [row] = await db
        .insert(schema.customerDues)
        .values({
          customerName: data.customerName,
          customerPhone: data.customerPhone || null,
          itemName: data.itemName,
          buyPrice: buy.toFixed(2),
          sellPrice: sell.toFixed(2),
          profit: profit.toFixed(2),
          dueDate,
          status: "pending",
          notes: data.notes || null,
        })
        .returning();

      return NextResponse.json({ ok: true, id: row.id }, { status: 201 });
    }

    if (session.role !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const [row] = await db
      .insert(schema.monthlyExpenses)
      .values({
        monthKey: data.monthKey,
        category: "other",
        label: data.label,
        amount: roundCurrency(data.amount).toFixed(2),
        status: data.status,
        notes: data.notes || null,
      })
      .returning();

    return NextResponse.json({ ok: true, id: row.id }, { status: 201 });
  } catch (error) {
    console.error("POST /api/dues error:", error);
    return NextResponse.json(
      { error: "Failed to save record" },
      { status: 500 }
    );
  }
}

const patchDueSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("expense"),
    id: z.coerce.number().int().positive(),
    amount: z.coerce.number().min(0).optional(),
    status: z.enum(["due", "paid"]).optional(),
    notes: z.string().trim().max(300).optional().nullable(),
  }),
  z.object({
    type: z.literal("customer_due"),
    id: z.coerce.number().int().positive(),
    status: z.enum(["pending", "paid"]),
    paymentMethod: z.enum(["cash", "upi", "card"]).optional(),
  }),
]);

export async function PATCH(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = patchDueSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid payload" },
        { status: 400 }
      );
    }

    const { db } = await getDb();
    const data = parsed.data;

    if (data.type === "expense") {
      if (session.role !== "admin") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const updates: Record<string, unknown> = { updatedAt: new Date() };
      if (data.amount !== undefined) {
        updates.amount = roundCurrency(data.amount).toFixed(2);
      }
      if (data.status !== undefined) {
        updates.status = data.status;
      }
      if (data.notes !== undefined) {
        updates.notes = data.notes;
      }
      await db
        .update(schema.monthlyExpenses)
        .set(updates)
        .where(eq(schema.monthlyExpenses.id, data.id));

      return NextResponse.json({ ok: true });
    }

    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(716761)`);
      const [due] = await tx
        .select()
        .from(schema.customerDues)
        .where(eq(schema.customerDues.id, data.id))
        .limit(1)
        .for("update");

      if (!due) {
        return { notFound: true as const };
      }

      const wasPending = due.status === "pending";
      if (data.status === "paid" && !wasPending) {
        return { notFound: false as const, billNo: null };
      }
      if (due.sourceBillId !== null) {
        if (data.status !== "paid") throw new Error("LINKED_DUE");
        const [bill] = await tx.select().from(schema.bills)
          .where(eq(schema.bills.id, due.sourceBillId)).limit(1);
        if (bill?.status !== "completed") throw new Error("LINKED_DUE");
        await tx.update(schema.customerDues).set({
          status: "paid", paidAt: new Date(), settledMethod: data.paymentMethod ?? "cash",
        }).where(eq(schema.customerDues.id, due.id));
        return { notFound: false as const, billNo: bill.billNo };
      }

      await tx
        .update(schema.customerDues)
        .set({
          status: data.status,
          paidAt: data.status === "paid" ? new Date() : null,
        })
        .where(eq(schema.customerDues.id, data.id));

      let generatedBillNo: number | null = null;
      if (data.status === "paid" && wasPending) {
        const [{ maxBillNo }] = await tx
          .select({
            maxBillNo: sql<number>`COALESCE(MAX(${schema.bills.billNo}), 1000)`,
          })
          .from(schema.bills);
        generatedBillNo = Number(maxBillNo) + 1;

        const sell = roundCurrency(Number(due.sellPrice));
        const buy = roundCurrency(Number(due.buyPrice));
        const profit = roundCurrency(sell - buy);

        const [billRow] = await tx
          .insert(schema.bills)
          .values({
            billNo: generatedBillNo,
            staffId: session.id,
            staffName: session.displayName,
            customerName: due.customerName,
            customerPhone: due.customerPhone,
            paymentMethod: data.paymentMethod ?? "cash",
            subtotal: sell.toFixed(2),
            discount: "0.00",
            totalSale: sell.toFixed(2),
            totalCost: buy.toFixed(2),
            totalProfit: profit.toFixed(2),
            notes: `Due settled: ${due.itemName}`,
            status: "completed",
            createdAt: new Date(),
          })
          .returning();

        await tx.insert(schema.billItems).values({
          billId: billRow.id,
          productId: null,
          code: "DUE",
          name: due.itemName,
          category: "Customer Due",
          quantity: 1,
          warranty: false,
          unitBuy: buy.toFixed(2),
          unitSell: sell.toFixed(2),
          lineTotal: sell.toFixed(2),
          lineProfit: profit.toFixed(2),
        });
      }

      return { notFound: false as const, billNo: generatedBillNo };
    });

    if (result.notFound) {
      return NextResponse.json({ error: "Due record not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, billNo: result.billNo });
  } catch (error) {
    if (error instanceof Error && error.message === "LINKED_DUE") {
      return NextResponse.json({ error: "This balance is tied to its original bill and cannot be reopened independently." }, { status: 409 });
    }
    console.error("PATCH /api/dues error:", error);
    return NextResponse.json(
      { error: "Failed to update record" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");
    const id = Number(searchParams.get("id"));
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
    }

    const { db } = await getDb();
    if (type === "customer_due") {
      const [deleted] = await db
        .delete(schema.customerDues)
        .where(and(eq(schema.customerDues.id, id), sql`${schema.customerDues.sourceBillId} IS NULL`))
        .returning();
      if (!deleted) return NextResponse.json({ error: "This due is missing or tied to a bill." }, { status: 409 });
      return NextResponse.json({ ok: true });
    }
    if (type === "expense") {
      await db
        .delete(schema.monthlyExpenses)
        .where(
          and(
            eq(schema.monthlyExpenses.id, id),
            eq(schema.monthlyExpenses.category, "other")
          )
        );
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Invalid type" }, { status: 400 });
  } catch (error) {
    console.error("DELETE /api/dues error:", error);
    return NextResponse.json(
      { error: "Failed to delete record" },
      { status: 500 }
    );
  }
}
