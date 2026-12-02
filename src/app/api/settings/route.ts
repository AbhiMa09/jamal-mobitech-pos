import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/pos-server";

const updateSettingsSchema = z.object({
  storeName: z.string().trim().min(1).max(80).optional(),
  currencySymbol: z.string().trim().min(1).max(5).optional(),
  noWarMultiplier: z.coerce.number().min(1).max(20).optional(),
  warMultiplier: z.coerce.number().min(1).max(20).optional(),
});

export async function GET() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const settings = await getStoreSettings();
  return NextResponse.json({ settings });
}

export async function PATCH(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = updateSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid settings" },
        { status: 400 }
      );
    }

    const { db } = await getDb();
    const [existing] = await db.select().from(schema.storeSettings).limit(1);

    if (!existing) {
      await db.insert(schema.storeSettings).values({
        storeName: parsed.data.storeName || "Jamal Mobitech POS",
        currencySymbol: parsed.data.currencySymbol || "₹",
        noWarMultiplier: (parsed.data.noWarMultiplier ?? 2).toFixed(2),
        warMultiplier: (parsed.data.warMultiplier ?? 3).toFixed(2),
      });
    } else {
      await db
        .update(schema.storeSettings)
        .set({
          ...(parsed.data.storeName !== undefined
            ? { storeName: parsed.data.storeName }
            : {}),
          ...(parsed.data.currencySymbol !== undefined
            ? { currencySymbol: parsed.data.currencySymbol }
            : {}),
          ...(parsed.data.noWarMultiplier !== undefined
            ? { noWarMultiplier: parsed.data.noWarMultiplier.toFixed(2) }
            : {}),
          ...(parsed.data.warMultiplier !== undefined
            ? { warMultiplier: parsed.data.warMultiplier.toFixed(2) }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(schema.storeSettings.id, existing.id));
    }

    const settings = await getStoreSettings();
    return NextResponse.json({ settings });
  } catch (error) {
    console.error("PATCH /api/settings error:", error);
    return NextResponse.json(
      { error: "Failed to update store settings" },
      { status: 500 }
    );
  }
}
