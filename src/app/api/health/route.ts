import { NextResponse } from "next/server";
import { count, eq } from "drizzle-orm";
import { getDb } from "@/db";
import * as schema from "@/db/schema";

export async function GET() {
  try {
    const { db, mode } = await getDb();
    const [{ value: productCount }] = await db
      .select({ value: count() })
      .from(schema.products)
      .where(eq(schema.products.isActive, true));
    const [{ value: billCount }] = await db
      .select({ value: count() })
      .from(schema.bills);

    return NextResponse.json({
      ok: true,
      dbMode: mode,
      persistent: mode !== "pglite-memory",
      products: Number(productCount),
      bills: Number(billCount),
    });
  } catch (error) {
    console.error("Health check error:", error);
    return NextResponse.json(
      { ok: false, error: "Database connection failed" },
      { status: 500 }
    );
  }
}
