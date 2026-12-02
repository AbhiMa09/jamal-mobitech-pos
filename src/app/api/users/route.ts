import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { getSessionUser, hashPassword } from "@/lib/auth";

const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(32)
    .regex(/^[a-zA-Z0-9_.-]+$/, "Only letters, numbers, _, ., - allowed"),
  displayName: z.string().trim().min(1, "Display name is required").max(50),
  password: z.string().min(4, "Password must be at least 4 characters"),
  role: z.enum(["admin", "executive"]).default("executive"),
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
    const rows = await db
      .select({
        id: schema.users.id,
        username: schema.users.username,
        displayName: schema.users.displayName,
        role: schema.users.role,
        isActive: schema.users.isActive,
        createdAt: schema.users.createdAt,
      })
      .from(schema.users)
      .orderBy(asc(schema.users.id));

    return NextResponse.json({
      users: rows.map((u) => ({
        ...u,
        createdAt: u.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error("GET /api/users error:", error);
    return NextResponse.json(
      { error: "Failed to load staff accounts" },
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
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid staff data" },
        { status: 400 }
      );
    }

    const username = parsed.data.username.toLowerCase();
    const { db } = await getDb();

    const [existing] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.username, username))
      .limit(1);

    if (existing) {
      return NextResponse.json(
        { error: `Username "${username}" already exists.` },
        { status: 409 }
      );
    }

    const [created] = await db
      .insert(schema.users)
      .values({
        username,
        displayName: parsed.data.displayName,
        passwordHash: hashPassword(parsed.data.password),
        role: parsed.data.role,
        isActive: true,
      })
      .returning();

    return NextResponse.json(
      {
        user: {
          id: created.id,
          username: created.username,
          displayName: created.displayName,
          role: created.role,
          isActive: created.isActive,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/users error:", error);
    return NextResponse.json(
      { error: "Failed to create staff user" },
      { status: 500 }
    );
  }
}
