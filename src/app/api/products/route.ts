import { NextResponse } from "next/server";
import { and, asc, desc, eq, ilike, or } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { getStoreSettings, serializeProduct } from "@/lib/pos-server";

const createProductSchema = z.object({
  name: z.string().trim().min(1, "Product name is required"),
  code: z.string().trim().min(1, "Product code is required"),
  category: z.string().trim().min(1, "Category is required"),
  buyPrice: z.coerce.number().positive("Buying price must be greater than 0"),
  stock: z.coerce.number().int().min(0, "Stock cannot be negative").default(0),
  minStock: z.coerce.number().int().min(0).default(5),
  customNoWarrantyPrice: z.coerce.number().positive().nullable().optional(),
  customWarrantyPrice: z.coerce.number().positive().nullable().optional(),
});

export async function GET(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() || "";
    const category = searchParams.get("category")?.trim() || "";

    const { db } = await getDb();
    const settings = await getStoreSettings();

    const conditions = [eq(schema.products.isActive, true)];
    if (category && category !== "All") {
      conditions.push(eq(schema.products.category, category));
    }
    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        or(
          ilike(schema.products.code, pattern),
          ilike(schema.products.name, pattern),
          ilike(schema.products.category, pattern)
        )!
      );
    }

    const rows = await db
      .select()
      .from(schema.products)
      .where(and(...conditions))
      .orderBy(desc(schema.products.createdAt), asc(schema.products.id));

    return NextResponse.json({
      products: rows.map((row) => serializeProduct(row, settings, session.role)),
    });
  } catch (error) {
    console.error("GET /api/products error:", error);
    return NextResponse.json(
      { error: "Failed to load products" },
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
    const parsed = createProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid product data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const { db } = await getDb();
    const settings = await getStoreSettings();

    const [existing] = await db
      .select()
      .from(schema.products)
      .where(eq(schema.products.code, data.code))
      .limit(1);

    if (existing && existing.isActive) {
      return NextResponse.json(
        { error: `Product code #${data.code} already exists.` },
        { status: 409 }
      );
    }

    const created = await db.transaction(async (tx) => {
      let row: typeof schema.products.$inferSelect;
      if (existing && !existing.isActive) {
        const [reactivated] = await tx
          .update(schema.products)
          .set({
            name: data.name,
            category: data.category,
            buyPrice: data.buyPrice.toFixed(2),
            noWarrantyPrice:
              data.customNoWarrantyPrice != null
                ? data.customNoWarrantyPrice.toFixed(2)
                : null,
            warrantyPrice:
              data.customWarrantyPrice != null
                ? data.customWarrantyPrice.toFixed(2)
                : null,
            stock: data.stock,
            minStock: data.minStock,
            isActive: true,
            updatedAt: new Date(),
          })
          .where(eq(schema.products.id, existing.id))
          .returning();
        row = reactivated;
      } else {
        const [inserted] = await tx
          .insert(schema.products)
          .values({
            name: data.name,
            code: data.code,
            category: data.category,
            buyPrice: data.buyPrice.toFixed(2),
            noWarrantyPrice:
              data.customNoWarrantyPrice != null
                ? data.customNoWarrantyPrice.toFixed(2)
                : null,
            warrantyPrice:
              data.customWarrantyPrice != null
                ? data.customWarrantyPrice.toFixed(2)
                : null,
            stock: data.stock,
            minStock: data.minStock,
            isActive: true,
          })
          .returning();
        row = inserted;
      }

      if (data.stock > 0) {
        await tx.insert(schema.stockMovements).values({
          productId: row.id,
          productCode: row.code,
          changeQty: data.stock,
          reason: "initial",
          reference: "Catalog Add",
          actor: session.displayName,
        });
      }

      return row;
    });

    return NextResponse.json(
      { product: serializeProduct(created, settings, session.role) },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/products error:", error);
    return NextResponse.json(
      { error: "Failed to create product" },
      { status: 500 }
    );
  }
}
