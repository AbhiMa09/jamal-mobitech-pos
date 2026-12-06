import { NextResponse } from "next/server";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { roundCurrency } from "@/lib/pos-types";

const createRestockSchema = z.object({
  supplierName: z.string().trim().min(1, "Supplier name is required").max(120),
  memoDate: z.string().trim().min(1).max(30),
  paymentMethod: z.enum(["cash", "upi", "due"]).default("cash"),
  paidAmount: z.coerce.number().min(0).optional(),
  notes: z.string().trim().max(300).optional().nullable(),
  applyStock: z.boolean().default(true),
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive().nullable().optional(),
        itemName: z.string().trim().min(1).max(140),
        qty: z.coerce.number().int().min(1).max(5000).default(1),
        unitRate: z.coerce.number().min(0).default(0),
        lineTotal: z.coerce.number().min(0).optional(),
      })
    )
    .min(1, "Add at least one item to the restock memo.")
    .max(150),
});

export async function GET() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { db } = await getDb();
    const memos = await db
      .select()
      .from(schema.restockMemos)
      .orderBy(desc(schema.restockMemos.memoDate), desc(schema.restockMemos.id))
      .limit(200);

    const memoIds = memos.map((m) => m.id);
    const items =
      memoIds.length > 0
        ? await db
            .select()
            .from(schema.restockItems)
            .where(inArray(schema.restockItems.memoId, memoIds))
        : [];

    const byMemo = new Map<number, typeof items>();
    for (const it of items) {
      const list = byMemo.get(it.memoId) ?? [];
      list.push(it);
      byMemo.set(it.memoId, list);
    }

    const nowIst = new Date(Date.now() + 330 * 60 * 1000);
    const todayStr = nowIst.toISOString().slice(0, 10);
    const monthStr = todayStr.slice(0, 7);

    let todaySpend = 0;
    let monthSpend = 0;
    let totalSpend = 0;
    let pendingDue = 0;

    const formatted = memos.map((m) => {
      const total = Number(m.totalAmount);
      const paid = Number(m.paidAmount);
      totalSpend += total;
      if (m.memoDate === todayStr) todaySpend += total;
      if (m.memoDate.startsWith(monthStr)) monthSpend += total;
      if (total > paid) pendingDue += total - paid;

      return {
        id: m.id,
        supplierName: m.supplierName,
        memoDate: m.memoDate,
        paymentMethod: m.paymentMethod,
        totalAmount: roundCurrency(total),
        paidAmount: roundCurrency(paid),
        notes: m.notes,
        createdAt: m.createdAt.toISOString(),
        items: (byMemo.get(m.id) ?? []).map((it) => ({
          id: it.id,
          productId: it.productId,
          itemName: it.itemName,
          qty: it.qty,
          unitRate: roundCurrency(Number(it.unitRate)),
          lineTotal: roundCurrency(Number(it.lineTotal)),
        })),
      };
    });

    return NextResponse.json({
      memos: formatted,
      summary: {
        todaySpend: roundCurrency(todaySpend),
        monthSpend: roundCurrency(monthSpend),
        totalSpend: roundCurrency(totalSpend),
        pendingDue: roundCurrency(pendingDue),
        memoCount: formatted.length,
      },
    });
  } catch (error) {
    console.error("GET /api/restocks error:", error);
    return NextResponse.json(
      { error: "Failed to load restock memos." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = createRestockSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid restock memo" },
        { status: 400 }
      );
    }

    const {
      supplierName,
      memoDate,
      paymentMethod,
      paidAmount,
      notes,
      applyStock,
      items,
    } = parsed.data;

    const computedItems = items.map((it) => {
      const total =
        it.lineTotal !== undefined
          ? roundCurrency(it.lineTotal)
          : roundCurrency(it.qty * it.unitRate);
      const rate =
        it.unitRate > 0
          ? roundCurrency(it.unitRate)
          : it.qty > 0
          ? roundCurrency(total / it.qty)
          : 0;
      return {
        productId: it.productId ?? null,
        itemName: it.itemName,
        qty: it.qty,
        unitRate: rate,
        lineTotal: total,
      };
    });

    const totalAmount = roundCurrency(
      computedItems.reduce((s, it) => s + it.lineTotal, 0)
    );
    const resolvedPaid =
      paidAmount !== undefined
        ? roundCurrency(Math.min(totalAmount, paidAmount))
        : paymentMethod === "due"
        ? 0
        : totalAmount;

    const { db } = await getDb();

    const created = await db.transaction(async (tx) => {
      const [memo] = await tx
        .insert(schema.restockMemos)
        .values({
          supplierName,
          memoDate,
          paymentMethod,
          totalAmount: totalAmount.toFixed(2),
          paidAmount: resolvedPaid.toFixed(2),
          notes: notes || null,
        })
        .returning();

      for (const it of computedItems) {
        await tx.insert(schema.restockItems).values({
          memoId: memo.id,
          productId: it.productId,
          itemName: it.itemName,
          qty: it.qty,
          unitRate: it.unitRate.toFixed(2),
          lineTotal: it.lineTotal.toFixed(2),
        });

        if (applyStock && it.productId) {
          const [prod] = await tx
            .select()
            .from(schema.products)
            .where(eq(schema.products.id, it.productId))
            .limit(1);
          if (prod) {
            await tx
              .update(schema.products)
              .set({
                stock: sql`${schema.products.stock} + ${it.qty}`,
                ...(it.unitRate > 0
                  ? { buyPrice: it.unitRate.toFixed(2) }
                  : {}),
                updatedAt: new Date(),
              })
              .where(eq(schema.products.id, it.productId));

            await tx.insert(schema.stockMovements).values({
              productId: it.productId,
              productCode: prod.code,
              changeQty: it.qty,
              reason: "restock_memo",
              reference: `Restock #${memo.id} (${supplierName})`,
              actor: session.displayName,
            });
          }
        }
      }

      return memo;
    });

    return NextResponse.json(
      {
        memo: {
          id: created.id,
          supplierName: created.supplierName,
          memoDate: created.memoDate,
          paymentMethod: created.paymentMethod,
          totalAmount,
          paidAmount: resolvedPaid,
          notes: created.notes,
          items: computedItems,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/restocks error:", error);
    return NextResponse.json(
      { error: "Failed to save restock memo." },
      { status: 500 }
    );
  }
}
