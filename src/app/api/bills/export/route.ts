import { NextResponse } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { getSessionUser } from "@/lib/auth";

function csvEscape(value: string | number | null | undefined): string {
  const s = value == null ? "" : String(value);
  return `"${s.replace(/"/g, '""')}"`;
}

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
    const bills = await db
      .select({ bill: schema.bills, due: schema.customerDues })
      .from(schema.bills)
      .leftJoin(schema.customerDues, eq(schema.customerDues.sourceBillId, schema.bills.id))
      .orderBy(desc(schema.bills.billNo));

    const billIds = bills.map(({ bill }) => bill.id);
    const items =
      billIds.length > 0
        ? await db
            .select()
            .from(schema.billItems)
            .where(inArray(schema.billItems.billId, billIds))
        : [];

    const itemsByBill = new Map<number, typeof items>();
    for (const item of items) {
      const list = itemsByBill.get(item.billId) || [];
      list.push(item);
      itemsByBill.set(item.billId, list);
    }

    const header =
      "Bill No,Date,Time,Status,Billed By,Customer,Payment,Items Sold,Discount (INR),Total Sale (INR),Net Profit (INR),Received (INR),Balance Due (INR),Balance Payment Method\n";

    const lines = bills.map(({ bill: b, due }) => {
      const settled = due?.status === "paid" ? due : null;
      const received = Number(b.amountReceived ?? b.totalSale) + Number(settled?.sellPrice ?? 0);
      const d = new Date(b.createdAt);
      const dateStr = d.toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
      });
      const timeStr = d.toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
      });
      const itemText = (itemsByBill.get(b.id) || [])
        .map(
          (i) =>
            `${i.name} x${i.quantity} (#${i.code} - ${i.warranty ? "Warranty" : "No Warranty"})`
        )
        .join(" | ");

      return [
        csvEscape(b.billNo),
        csvEscape(dateStr),
        csvEscape(timeStr),
        csvEscape(b.status),
        csvEscape(b.staffName),
        csvEscape(b.customerName || "-"),
        csvEscape(b.paymentMethod.toUpperCase()),
        csvEscape(itemText),
        Number(b.discount).toFixed(2),
        Number(b.totalSale).toFixed(2),
        b.costPending ? "" : Number(b.totalProfit).toFixed(2),
        received.toFixed(2),
        Math.max(0, Number(b.totalSale) - received).toFixed(2),
        csvEscape(settled?.settledMethod?.toUpperCase()),
      ].join(",");
    });

    const csv = header + lines.join("\n");
    const filename = `Jamal_Mobitech_Bills_${new Date().toISOString().slice(0, 10)}.csv`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error("GET /api/bills/export error:", error);
    return NextResponse.json(
      { error: "Failed to export bills" },
      { status: 500 }
    );
  }
}
