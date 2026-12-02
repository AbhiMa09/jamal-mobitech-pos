import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { getSessionUser } from "@/lib/auth";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const billId = Number(id);
  if (!Number.isInteger(billId) || billId <= 0) {
    return NextResponse.json({ error: "Invalid bill ID" }, { status: 400 });
  }

  try {
    const body = await request.json();
    if (body?.status !== "voided") {
      return NextResponse.json(
        { error: "Only voiding completed bills is supported." },
        { status: 400 }
      );
    }

    const { db } = await getDb();

    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(716761)`);
      const [bill] = await tx
        .select()
        .from(schema.bills)
        .where(eq(schema.bills.id, billId))
        .limit(1);

      if (!bill) {
        throw new Error("NOT_FOUND");
      }
      if (bill.status === "voided") {
        throw new Error("ALREADY_VOIDED");
      }
      const [balance] = await tx.select().from(schema.customerDues)
        .where(eq(schema.customerDues.sourceBillId, billId)).limit(1);
      if (balance?.status === "paid") throw new Error("SETTLED_BALANCE");
      if (balance) await tx.delete(schema.customerDues).where(eq(schema.customerDues.id, balance.id));

      const items = await tx
        .select()
        .from(schema.billItems)
        .where(eq(schema.billItems.billId, billId));

      await tx
        .update(schema.bills)
        .set({ status: "voided" })
        .where(eq(schema.bills.id, billId));

      for (const item of items) {
        if (item.productId) {
          await tx
            .update(schema.products)
            .set({
              stock: sql`${schema.products.stock} + ${item.quantity}`,
              updatedAt: new Date(),
            })
            .where(eq(schema.products.id, item.productId));

          await tx.insert(schema.stockMovements).values({
            productId: item.productId,
            productCode: item.code,
            changeQty: item.quantity,
            reason: "void_restore",
            reference: `Void Bill #${bill.billNo}`,
            actor: session.displayName,
          });
        }
      }
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "SETTLED_BALANCE") {
      return NextResponse.json({ error: "This bill has a settled balance. Keep it for the payment audit trail." }, { status: 409 });
    }
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "Bill not found" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "ALREADY_VOIDED") {
      return NextResponse.json(
        { error: "Bill is already voided" },
        { status: 400 }
      );
    }
    console.error("PATCH /api/bills/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to void bill" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const billId = Number(id);
  if (!Number.isInteger(billId) || billId <= 0) {
    return NextResponse.json({ error: "Invalid bill ID" }, { status: 400 });
  }

  try {
    const { db } = await getDb();

    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(716761)`);
      const [bill] = await tx
        .select()
        .from(schema.bills)
        .where(eq(schema.bills.id, billId))
        .limit(1);

      if (!bill) {
        throw new Error("NOT_FOUND");
      }
      const [balance] = await tx.select().from(schema.customerDues)
        .where(eq(schema.customerDues.sourceBillId, billId)).limit(1);
      if (balance?.status === "paid") throw new Error("SETTLED_BALANCE");

      if (bill.status !== "voided") {
        const items = await tx
          .select()
          .from(schema.billItems)
          .where(eq(schema.billItems.billId, billId));

        for (const item of items) {
          if (item.productId) {
            await tx
              .update(schema.products)
              .set({
                stock: sql`${schema.products.stock} + ${item.quantity}`,
                updatedAt: new Date(),
              })
              .where(eq(schema.products.id, item.productId));

            await tx.insert(schema.stockMovements).values({
              productId: item.productId,
              productCode: item.code,
              changeQty: item.quantity,
              reason: "void_restore",
              reference: `Delete Bill #${bill.billNo}`,
              actor: session.displayName,
            });
          }
        }
      }

      await tx.delete(schema.bills).where(eq(schema.bills.id, billId));
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "SETTLED_BALANCE") {
      return NextResponse.json({ error: "This bill has a settled balance. Keep it for the payment audit trail." }, { status: 409 });
    }
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "Bill not found" }, { status: 404 });
    }
    console.error("DELETE /api/bills/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete bill" },
      { status: 500 }
    );
  }
}
