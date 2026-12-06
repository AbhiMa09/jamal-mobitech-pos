import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { getSessionUser } from "@/lib/auth";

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
  const memoId = Number(id);
  if (!Number.isInteger(memoId) || memoId <= 0) {
    return NextResponse.json({ error: "Invalid memo ID" }, { status: 400 });
  }

  try {
    const { db } = await getDb();
    await db
      .delete(schema.restockMemos)
      .where(eq(schema.restockMemos.id, memoId));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/restocks/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete restock memo." },
      { status: 500 }
    );
  }
}
