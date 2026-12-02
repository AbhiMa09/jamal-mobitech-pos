import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/pos-server";

export async function GET() {
  try {
    const { mode } = await getDb();
    const user = await getSessionUser();
    const settings = await getStoreSettings();
    return NextResponse.json({
      user,
      settings,
      dbMode: mode,
      persistent: mode !== "pglite-memory",
    });
  } catch (error) {
    console.error("Auth me error:", error);
    return NextResponse.json(
      { user: null, error: "Failed to check session" },
      { status: 500 }
    );
  }
}
