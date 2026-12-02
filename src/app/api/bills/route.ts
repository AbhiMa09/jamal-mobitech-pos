import { NextResponse } from "next/server";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/pos-server";
import {
  AnalyticsSummaryDTO,
  BillDTO,
  roundCurrency,
} from "@/lib/pos-types";

const createBillSchema = z.object({
  items: z
    .array(
      z.union([
        z.object({
          productId: z.coerce.number().int().positive(),
          warranty: z.boolean().default(false),
          quantity: z.coerce.number().int().min(1).max(500).default(1),
          unitSell: z.coerce.number().min(0).optional(),
          costPrice: z.boolean().optional(),
        }),
        z.object({
          customName: z.string().trim().min(1).max(120),
          unitBuy: z.number().min(0).nullable().optional(),
          unitSell: z.coerce.number().min(0),
          warranty: z.boolean().default(false),
          quantity: z.coerce.number().int().min(1).max(500).default(1),
        }),
      ])
    )
    .min(1, "Add at least one item to register a bill.").max(100),
  customerName: z.string().trim().max(100).optional().nullable(),
  customerPhone: z.string().trim().max(25).optional().nullable(),
  paymentMethod: z.enum(["cash", "upi", "card"]).default("cash"),
  discount: z.coerce.number().min(0).default(0),
  notes: z.string().trim().max(300).optional().nullable(),
  billDate: z.string().trim().optional().nullable(),
  clientRequestId: z.string().uuid().optional(),
  expectedTotal: z.number().min(0).max(9999999999).optional(),
  amountReceived: z.number().min(0).max(9999999999).optional(),
});

export async function GET(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const range = searchParams.get("range") || "all"; // 'today' | 'yesterday' | '7d' | '30d' | 'all'

    const { db } = await getDb();

    const conditions = [];
    const now = new Date();
    const IST_OFFSET_MS = 330 * 60 * 1000;
    const istNow = new Date(now.getTime() + IST_OFFSET_MS);
    const startOfTodayIst = new Date(
      Date.UTC(
        istNow.getUTCFullYear(),
        istNow.getUTCMonth(),
        istNow.getUTCDate()
      ) - IST_OFFSET_MS
    );
    if (range === "today") {
      conditions.push(gte(schema.bills.createdAt, startOfTodayIst));
    } else if (range === "yesterday") {
      const startOfYesterdayIst = new Date(
        startOfTodayIst.getTime() - 24 * 60 * 60 * 1000
      );
      conditions.push(gte(schema.bills.createdAt, startOfYesterdayIst));
      conditions.push(
        lte(schema.bills.createdAt, new Date(startOfTodayIst.getTime() - 1))
      );
    } else if (range === "7d") {
      const d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      conditions.push(gte(schema.bills.createdAt, d));
    } else if (range === "30d") {
      const d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      conditions.push(gte(schema.bills.createdAt, d));
    }

    const billRows = await db
      .select()
      .from(schema.bills)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(schema.bills.billNo))
      .limit(500);

    const billIds = billRows.map((b) => b.id);
    const itemRows =
      billIds.length > 0
        ? await db
            .select()
            .from(schema.billItems)
            .where(inArray(schema.billItems.billId, billIds))
        : [];

    const itemsByBill = new Map<number, typeof itemRows>();
    for (const item of itemRows) {
      const list = itemsByBill.get(item.billId) || [];
      list.push(item);
      itemsByBill.set(item.billId, list);
    }
    const linkedDues = billIds.length ? await db.select().from(schema.customerDues)
      .where(inArray(schema.customerDues.sourceBillId, billIds)) : [];
    const duesByBill = new Map(linkedDues.map((due) => [due.sourceBillId, due]));

    const bills: BillDTO[] = billRows.map((b) => {
      const due = duesByBill.get(b.id);
      const settledPayment = due?.status === "paid" && due.settledMethod
        ? { amount: Number(due.sellPrice), method: due.settledMethod }
        : undefined;
      const amountReceived = roundCurrency(Number(b.amountReceived ?? b.totalSale) +
        (settledPayment?.amount ?? 0));
      return ({
      id: b.id,
      billNo: b.billNo,
      staffName: b.staffName,
      customerName: b.customerName,
      customerPhone: b.customerPhone,
      paymentMethod: b.paymentMethod,
      subtotal: Number(b.subtotal),
      discount: Number(b.discount),
      totalSale: Number(b.totalSale),
      amountReceived,
      balanceDue: roundCurrency(Math.max(0, Number(b.totalSale) - amountReceived)),
      settledPayment,
      costPending: b.costPending,
      totalCost: b.costPending ? undefined : Number(b.totalCost),
      totalProfit: b.costPending ? undefined : Number(b.totalProfit),
      notes: b.notes,
      status: b.status,
      createdAt: b.createdAt.toISOString(),
      items: (itemsByBill.get(b.id) || []).map((i) => ({
        id: i.id,
        productId: i.productId,
        code: i.code,
        name: i.name,
        category: i.category,
        quantity: i.quantity,
        warranty: i.warranty,
        unitBuy: i.costPending ? undefined : Number(i.unitBuy),
        unitSell: Number(i.unitSell),
        lineTotal: Number(i.lineTotal),
        lineProfit: i.costPending ? undefined : Number(i.lineProfit),
        costPending: i.costPending,
      })),
      });
    });

    // Analytics from non-voided bills
    const activeBills = bills.filter((b) => b.status === "completed");
    let totalRevenue = 0;
    let totalProfit = 0;
    let totalUnits = 0;

    const itemMap = new Map<
      string,
      {
        code: string;
        name: string;
        category: string;
        qty: number;
        revenue: number;
        profit: number;
      }
    >();

    const paymentMap = new Map<
      string,
      { method: string; bills: number; revenue: number }
    >();

    for (const b of activeBills) {
      totalRevenue += b.totalSale;
      totalProfit += b.totalProfit ?? 0;

      const payEntry = paymentMap.get(b.paymentMethod) || {
        method: b.paymentMethod,
        bills: 0,
        revenue: 0,
      };
      payEntry.bills += 1;
      const laterPayment = b.settledPayment?.amount ?? 0;
      payEntry.revenue = roundCurrency(payEntry.revenue + (b.amountReceived ?? b.totalSale) - laterPayment);
      paymentMap.set(b.paymentMethod, payEntry);
      if (b.settledPayment) {
        const { method } = b.settledPayment;
        const entry = paymentMap.get(method) || { method, bills: 0, revenue: 0 };
        entry.revenue = roundCurrency(entry.revenue + laterPayment);
        paymentMap.set(method, entry);
      }

      for (const it of b.items) {
        totalUnits += it.quantity;
        const itemKey =
          it.code === "CUSTOM" ? `CUSTOM:${it.name}` : it.code;
        const existing = itemMap.get(itemKey) || {
          code: it.code,
          name: it.name,
          category: it.category,
          qty: 0,
          revenue: 0,
          profit: 0,
        };
        existing.qty += it.quantity;
        existing.revenue = roundCurrency(existing.revenue + it.lineTotal);
        existing.profit = roundCurrency(
          existing.profit + (it.lineProfit ?? 0)
        );
        itemMap.set(itemKey, existing);
      }
    }

    const lowStockRows = await db
      .select({ id: schema.products.id })
      .from(schema.products)
      .where(
        and(
          eq(schema.products.isActive, true),
          lte(schema.products.stock, schema.products.minStock)
        )
      );

    const summary: AnalyticsSummaryDTO = {
      totalRevenue: roundCurrency(totalRevenue),
      totalProfit: roundCurrency(totalProfit),
      pendingCostBills: activeBills.filter((bill) => bill.costPending).length,
      totalBills: activeBills.length,
      totalUnits,
      lowStockCount: lowStockRows.length,
      itemBreakdown: Array.from(itemMap.values()).sort(
        (a, b) => b.revenue - a.revenue
      ),
      paymentBreakdown: Array.from(paymentMap.values()),
    };

    return NextResponse.json({ bills, summary });
  } catch (error) {
    console.error("GET /api/bills error:", error);
    return NextResponse.json(
      { error: "Failed to load bills" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = createBillSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid bill payload" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const { db } = await getDb();
    const settings = await getStoreSettings();

    const uniqueIds = Array.from(
      new Set(
        data.items
          .filter((item): item is { productId: number; warranty: boolean; quantity: number } => "productId" in item)
          .map((item) => item.productId)
      )
    );

    const createdBill = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(716761)`);
      if (data.clientRequestId) {
        const [existing] = await tx.select().from(schema.bills)
          .where(eq(schema.bills.clientRequestId, data.clientRequestId)).limit(1);
        if (existing) {
          if (existing.staffId !== session.id) throw new Error("REQUEST_CONFLICT");
          const insertedItems = await tx.select().from(schema.billItems)
            .where(eq(schema.billItems.billId, existing.id));
          return {billRow: existing, insertedItems};
        }
      }
      const productRows =
        uniqueIds.length > 0
          ? await tx
              .select()
              .from(schema.products)
              .where(
                and(
                  inArray(schema.products.id, uniqueIds),
                  eq(schema.products.isActive, true)
                )
              )
          : [];

      const productMap = new Map(productRows.map((p) => [p.id, p]));

      let subtotal = 0;
      let totalCost = 0;

      const resolvedLines: Array<{
        productId: number | null;
        code: string;
        name: string;
        category: string;
        quantity: number;
        warranty: boolean;
        unitBuy: number;
        unitSell: number;
        lineTotal: number;
        lineProfit: number;
        costPending: boolean;
      }> = [];

      const stockDeductions = new Map<number, number>();

      for (const reqItem of data.items) {
        if ("customName" in reqItem) {
          const costPending = reqItem.unitBuy == null;
          const unitBuy = roundCurrency(reqItem.unitBuy ?? 0);
          const unitSell = roundCurrency(reqItem.unitSell);
          const lineTotal = roundCurrency(unitSell * reqItem.quantity);
          const lineCost = roundCurrency(unitBuy * reqItem.quantity);
          const lineProfit = costPending ? 0 : roundCurrency(lineTotal - lineCost);
          subtotal = roundCurrency(subtotal + lineTotal);
          totalCost = roundCurrency(totalCost + lineCost);
          resolvedLines.push({
            productId: null,
            code: "CUSTOM",
            name: reqItem.customName,
            category: "Custom Item",
            quantity: reqItem.quantity,
            warranty: reqItem.warranty,
            unitBuy,
            unitSell,
            lineTotal,
            lineProfit,
            costPending,
          });
          continue;
        }

        const prod = productMap.get(reqItem.productId);
        if (!prod) {
          throw new Error(`PRODUCT_NOT_FOUND:${reqItem.productId}`);
        }
        const unitBuy = Number(prod.buyPrice);
        const unitSell =
          reqItem.costPrice ? unitBuy : reqItem.unitSell !== undefined
            ? roundCurrency(reqItem.unitSell)
            : reqItem.warranty
              ? prod.warrantyPrice !== null
                ? Number(prod.warrantyPrice)
                : roundCurrency(unitBuy * settings.warMultiplier)
              : prod.noWarrantyPrice !== null
                ? Number(prod.noWarrantyPrice)
                : roundCurrency(unitBuy * settings.noWarMultiplier);

        const lineTotal = roundCurrency(unitSell * reqItem.quantity);
        const lineCost = roundCurrency(unitBuy * reqItem.quantity);
        const lineProfit = roundCurrency(lineTotal - lineCost);

        subtotal = roundCurrency(subtotal + lineTotal);
        totalCost = roundCurrency(totalCost + lineCost);

        resolvedLines.push({
          productId: prod.id,
          code: prod.code,
          name: prod.name,
          category: prod.category,
          quantity: reqItem.quantity,
          warranty: reqItem.warranty,
          unitBuy,
          unitSell,
          lineTotal,
          lineProfit,
          costPending: false,
        });

        stockDeductions.set(
          prod.id,
          (stockDeductions.get(prod.id) || 0) + reqItem.quantity
        );
      }

      const discount = Math.min(data.discount, subtotal);
      const totalSale = roundCurrency(subtotal - discount);
      if (data.expectedTotal !== undefined && roundCurrency(data.expectedTotal) !== totalSale) {
        throw new Error("TOTAL_CHANGED");
      }
      const amountReceived = roundCurrency(data.amountReceived ?? totalSale);
      if (amountReceived > totalSale) throw new Error("INVALID_PAYMENT");
      const balance = roundCurrency(totalSale - amountReceived);
      const costPending = resolvedLines.some((line) => line.costPending);
      const totalProfit = costPending ? 0 : roundCurrency(totalSale - totalCost);

      const [{ maxBillNo }] = await tx
        .select({
          maxBillNo: sql<number>`COALESCE(MAX(${schema.bills.billNo}), 1000)`,
        })
        .from(schema.bills);
      const nextBillNo = Number(maxBillNo) + 1;

      let effectiveCreatedAt = new Date();
      if (data.billDate) {
        const parsedDate = new Date(data.billDate);
        if (!Number.isNaN(parsedDate.getTime())) {
          effectiveCreatedAt = parsedDate;
        }
      }

      const [billRow] = await tx
        .insert(schema.bills)
        .values({
          billNo: nextBillNo,
          staffId: session.id,
          staffName: session.displayName,
          customerName: data.customerName || null,
          customerPhone: data.customerPhone || null,
          paymentMethod: data.paymentMethod,
          subtotal: subtotal.toFixed(2),
          discount: discount.toFixed(2),
          totalSale: totalSale.toFixed(2),
          totalCost: totalCost.toFixed(2),
          totalProfit: totalProfit.toFixed(2),
          amountReceived: amountReceived.toFixed(2),
          clientRequestId: data.clientRequestId,
          costPending,
          notes: data.notes || null,
          status: "completed",
          createdAt: effectiveCreatedAt,
        })
        .returning();

      const insertedItems = await tx
        .insert(schema.billItems)
        .values(
          resolvedLines.map((line) => ({
            billId: billRow.id,
            productId: line.productId,
            code: line.code,
            name: line.name,
            category: line.category,
            quantity: line.quantity,
            warranty: line.warranty,
            unitBuy: line.unitBuy.toFixed(2),
            unitSell: line.unitSell.toFixed(2),
            lineTotal: line.lineTotal.toFixed(2),
            lineProfit: line.lineProfit.toFixed(2),
            costPending: line.costPending,
          }))
        )
        .returning();

      for (const [productId, qty] of stockDeductions.entries()) {
        const prod = productMap.get(productId)!;
        const [updated] = await tx
          .update(schema.products)
          .set({ stock: sql`${schema.products.stock} - ${qty}`, updatedAt: new Date() })
          .where(and(eq(schema.products.id, productId), gte(schema.products.stock, qty), eq(schema.products.isActive, true)))
          .returning();
        if (!updated) throw new Error("INSUFFICIENT_STOCK");

        await tx.insert(schema.stockMovements).values({
          productId,
          productCode: prod.code,
          changeQty: -qty,
          reason: "sale",
          reference: `Bill #${nextBillNo}`,
          actor: session.displayName,
        });
      }
      if (balance > 0) {
        await tx.insert(schema.customerDues).values({
          sourceBillId: billRow.id,
          customerName: data.customerName || "Walk-in customer",
          customerPhone: data.customerPhone || null,
          itemName: `Balance for bill #${nextBillNo}`,
          buyPrice: "0.00",
          profit: "0.00",
          sellPrice: balance.toFixed(2),
          dueDate: effectiveCreatedAt,
        });
      }

      return { billRow, insertedItems };
    });

    const isAdmin = session.role === "admin";
    const dto: BillDTO = {
      id: createdBill.billRow.id,
      billNo: createdBill.billRow.billNo,
      staffName: createdBill.billRow.staffName,
      customerName: createdBill.billRow.customerName,
      customerPhone: createdBill.billRow.customerPhone,
      paymentMethod: createdBill.billRow.paymentMethod,
      subtotal: Number(createdBill.billRow.subtotal),
      discount: Number(createdBill.billRow.discount),
      totalSale: Number(createdBill.billRow.totalSale),
      amountReceived: Number(createdBill.billRow.amountReceived ?? createdBill.billRow.totalSale),
      balanceDue: roundCurrency(Number(createdBill.billRow.totalSale) - Number(createdBill.billRow.amountReceived ?? createdBill.billRow.totalSale)),
      costPending: createdBill.billRow.costPending,
      ...(isAdmin && !createdBill.billRow.costPending
        ? {
            totalCost: Number(createdBill.billRow.totalCost),
            totalProfit: Number(createdBill.billRow.totalProfit),
          }
        : {}),
      notes: createdBill.billRow.notes,
      status: createdBill.billRow.status,
      createdAt: createdBill.billRow.createdAt.toISOString(),
      items: createdBill.insertedItems.map((i) => ({
        id: i.id,
        productId: i.productId,
        code: i.code,
        name: i.name,
        category: i.category,
        quantity: i.quantity,
        warranty: i.warranty,
        costPending: i.costPending,
        ...(isAdmin && !i.costPending
          ? {
              unitBuy: Number(i.unitBuy),
              lineProfit: Number(i.lineProfit),
            }
          : {}),
        unitSell: Number(i.unitSell),
        lineTotal: Number(i.lineTotal),
      })),
    };

    return NextResponse.json({ bill: dto }, { status: 201 });
  } catch (error) {
    const conflicts: Record<string, string> = {
      REQUEST_CONFLICT: "This checkout reference is already in use.",
      TOTAL_CHANGED: "A price changed while the bill was open. Review the current catalog.",
      INVALID_PAYMENT: "The amount received cannot exceed the bill total.",
      INSUFFICIENT_STOCK: "Insufficient stock. Review the current catalog before registering.",
    };
    if (error instanceof Error && Object.hasOwn(conflicts, error.message)) {
      return NextResponse.json({ error: conflicts[error.message] }, { status: 409 });
    }
    if (
      error instanceof Error &&
      error.message.startsWith("PRODUCT_NOT_FOUND:")
    ) {
      return NextResponse.json(
        { error: "One or more selected products are no longer available." },
        { status: 400 }
      );
    }
    console.error("POST /api/bills error:", error);
    return NextResponse.json(
      { error: "Failed to register bill" },
      { status: 500 }
    );
  }
}
