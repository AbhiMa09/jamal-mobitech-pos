import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { getStoreSettings, serializeProduct } from "@/lib/pos-server";

const updateProductSchema = z.object({
  name: z.string().trim().min(1).optional(),
  code: z.string().trim().min(1).optional(),
  category: z.string().trim().min(1).optional(),
  buyPrice: z.coerce.number().positive().optional(),
  customNoWarrantyPrice: z.coerce.number().positive().nullable().optional(),
  customWarrantyPrice: z.coerce.number().positive().nullable().optional(),
  stock: z.coerce.number().int().min(0).optional(),
  expectedStock: z.number().int().min(0).optional(),
  stockDelta: z.coerce.number().int().optional(),
  minStock: z.coerce.number().int().min(0).optional(),
});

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
  const productId = Number(id);
  if (!Number.isInteger(productId) || productId <= 0) {
    return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = updateProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update payload" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const { db } = await getDb();
    const settings = await getStoreSettings();

    const updated = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(716761)`);
      const [existing] = await tx.select().from(schema.products)
        .where(eq(schema.products.id, productId)).limit(1).for("update");
      if (!existing?.isActive) throw new Error("PRODUCT_MISSING");
      if (data.expectedStock !== undefined && data.expectedStock !== existing.stock) {
        throw new Error("STOCK_CHANGED");
      }
      let nextStock = existing.stock;
      let stockDelta = 0;

      if (typeof data.stockDelta === "number" && data.stockDelta !== 0) {
        nextStock = Math.max(0, existing.stock + data.stockDelta);
        stockDelta = nextStock - existing.stock;
      } else if (typeof data.stock === "number" && data.stock !== existing.stock) {
        nextStock = Math.max(0, data.stock);
        stockDelta = nextStock - existing.stock;
      }

      const [row] = await tx
        .update(schema.products)
        .set({
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.code !== undefined ? { code: data.code } : {}),
          ...(data.category !== undefined ? { category: data.category } : {}),
          ...(data.buyPrice !== undefined
            ? { buyPrice: data.buyPrice.toFixed(2) }
            : {}),
          ...(data.customNoWarrantyPrice !== undefined
            ? {
                noWarrantyPrice:
                  data.customNoWarrantyPrice === null
                    ? null
                    : data.customNoWarrantyPrice.toFixed(2),
              }
            : {}),
          ...(data.customWarrantyPrice !== undefined
            ? {
                warrantyPrice:
                  data.customWarrantyPrice === null
                    ? null
                    : data.customWarrantyPrice.toFixed(2),
              }
            : {}),
          ...(data.minStock !== undefined ? { minStock: data.minStock } : {}),
          stock: nextStock,
          updatedAt: new Date(),
        })
        .where(eq(schema.products.id, productId))
        .returning();

      if (stockDelta !== 0) {
        await tx.insert(schema.stockMovements).values({
          productId: row.id,
          productCode: row.code,
          changeQty: stockDelta,
          reason: stockDelta > 0 ? "restock" : "adjustment",
          reference: "Manual Stock Update",
          actor: session.displayName,
        });
      }

      return row;
    });

    return NextResponse.json({
      product: serializeProduct(updated, settings, session.role),
    });
  } catch (error) {
    if (error instanceof Error && error.message === "PRODUCT_MISSING") {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "STOCK_CHANGED") {
      return NextResponse.json({ error: "Stock changed since opening this product. Refresh before adjusting it." }, { status: 409 });
    }
    console.error("PATCH /api/products/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update product" },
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
  const productId = Number(id);
  if (!Number.isInteger(productId) || productId <= 0) {
    return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
  }

  try {
    const { db } = await getDb();
    const [updated] = await db
      .update(schema.products)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(schema.products.id, productId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/products/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete product" },
      { status: 500 }
    );
  }
}
