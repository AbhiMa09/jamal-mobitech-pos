"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  IndianRupee,
  ReceiptText,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { BillDTO, formatINR } from "@/lib/pos-types";

interface SalesCalendarProps {
  currencySymbol: string;
  refreshKey?: string;
  onBillDeleted?: () => Promise<void>;
}

interface DayBucket {
  dateKey: string;
  totalRevenue: number;
  totalProfit: number;
  totalUnits: number;
  bills: BillDTO[];
}

function toDateKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function SalesCalendar({
  currencySymbol,
  refreshKey,
  onBillDeleted,
}: SalesCalendarProps) {
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() =>
    toDateKey(new Date())
  );
  const [allBills, setAllBills] = useState<BillDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<BillDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function handleDeleteBill() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/bills/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to delete bill.");
        return;
      }
      setAllBills((prev) => prev.filter((b) => b.id !== deleteTarget.id));
      toast.success(`Bill #${deleteTarget.billNo} deleted & stock restored.`);
      setDeleteTarget(null);
      if (onBillDeleted) await onBillDeleted();
    } catch {
      toast.error("Network error while deleting bill.");
    } finally {
      setDeleting(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/bills?range=all");
        if (res.ok && !cancelled) {
          const data = await res.json();
          setAllBills(data.bills || []);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const bucketsByDay = useMemo(() => {
    const map = new Map<string, DayBucket>();
    for (const bill of allBills) {
      if (bill.status !== "completed") continue;
      const key = toDateKey(new Date(bill.createdAt));
      const existing = map.get(key) ?? {
        dateKey: key,
        totalRevenue: 0,
        totalProfit: 0,
        totalUnits: 0,
        bills: [],
      };
      existing.totalRevenue += bill.totalSale;
      existing.totalProfit += bill.totalProfit ?? 0;
      existing.totalUnits += bill.items.reduce((s, it) => s + it.quantity, 0);
      existing.bills.push(bill);
      map.set(key, existing);
    }
    return map;
  }, [allBills]);

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}`;
  const monthTotals = useMemo(() => {
    let revenue = 0;
    let profit = 0;
    let bills = 0;
    for (const [k, b] of bucketsByDay.entries()) {
      if (k.startsWith(monthPrefix)) {
        revenue += b.totalRevenue;
        profit += b.totalProfit;
        bills += b.bills.length;
      }
    }
    return { revenue, profit, bills };
  }, [bucketsByDay, monthPrefix]);

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const startWeekday = firstDayOfMonth.getDay(); // 0 = Sun
  const monthLabel = firstDayOfMonth.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

  function prevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function jumpToToday() {
    const t = new Date();
    setViewYear(t.getFullYear());
    setViewMonth(t.getMonth());
    setSelectedDateKey(toDateKey(t));
  }

  const selectedBucket = bucketsByDay.get(selectedDateKey);
  const selectedDateLabel = new Date(`${selectedDateKey}T00:00:00`).toLocaleDateString(
    "en-IN",
    { weekday: "short", day: "numeric", month: "short", year: "numeric" }
  );

  const paymentSplit = useMemo(() => {
    const split = { cash: 0, upi: 0, card: 0 };
    if (!selectedBucket) return split;
    for (const b of selectedBucket.bills) {
      if (
        b.paymentMethod === "cash" ||
        b.paymentMethod === "upi" ||
        b.paymentMethod === "card"
      ) {
        split[b.paymentMethod] += (b.amountReceived ?? b.totalSale) - (b.settledPayment?.amount ?? 0);
      }
      const settlement = b.settledPayment;
      if (settlement && (settlement.method === "cash" || settlement.method === "upi" || settlement.method === "card")) {
        split[settlement.method] += settlement.amount;
      }
    }
    return split;
  }, [selectedBucket]);

  return (
    <Card className="rounded-[12px] border-[#DADCE0] bg-[#FFFFFF] text-[#1F1F1F]">
      <CardHeader className="flex flex-col gap-3 border-b border-[#DADCE0] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg font-extrabold text-[#1F1F1F]">
            <CalendarDays className="size-5 text-[#1A73E8]" />
            Daily Sales Calendar
          </CardTitle>
          <CardDescription className="text-xs text-[#5F6368]">
            Tap any date to inspect that day&apos;s total sales, profit, and bills
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge className="bg-[#F1F3F4] px-2.5 py-1 text-xs font-semibold text-[#1A73E8] hover:bg-[#F1F3F4]">
            {monthLabel}: {formatINR(monthTotals.revenue, currencySymbol)} ({monthTotals.bills}{" "}
            {monthTotals.bills === 1 ? "bill" : "bills"})
          </Badge>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Previous month"
              className="size-8 border-[#DADCE0] bg-[#F1F3F4] text-[#1F1F1F] hover:bg-[#DADCE0]"
              onClick={prevMonth}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 border-[#DADCE0] bg-[#F1F3F4] px-2.5 text-xs text-[#1F1F1F] hover:bg-[#DADCE0]"
              onClick={jumpToToday}
            >
              Today
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Next month"
              className="size-8 border-[#DADCE0] bg-[#F1F3F4] text-[#1F1F1F] hover:bg-[#DADCE0]"
              onClick={nextMonth}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="grid grid-cols-1 gap-5 pt-4 lg:grid-cols-[1.2fr_1fr]">
        {/* Calendar Grid */}
        <div>
          <div className="mb-2 grid grid-cols-7 gap-1 text-center text-xs font-semibold text-[#5F6368]">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: startWeekday }).map((_, i) => (
              <div key={`empty-${i}`} className="min-h-14 rounded-lg bg-[#F8F9FA]/40" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const dateKey = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
              const bucket = bucketsByDay.get(dateKey);
              const isSelected = selectedDateKey === dateKey;
              const isToday = dateKey === toDateKey(new Date());

              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => setSelectedDateKey(dateKey)}
                  className={
                    isSelected
                      ? "flex min-h-14 flex-col justify-between rounded-lg border-2 border-[#1A73E8] bg-[#F1F3F4] p-1.5 text-left transition-colors"
                      : bucket
                        ? "flex min-h-14 flex-col justify-between rounded-lg border border-[#DADCE0] bg-[#F1F3F4]/70 p-1.5 text-left hover:border-[#1A73E8]/60"
                        : "flex min-h-14 flex-col justify-between rounded-lg border border-[#DADCE0]/60 bg-[#F8F9FA]/60 p-1.5 text-left hover:border-[#DADCE0]"
                  }
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={
                        isToday
                          ? "flex size-5 items-center justify-center rounded-full bg-[#1A73E8] text-[11px] font-extrabold text-[#F8F9FA]"
                          : "text-xs font-bold text-[#1F1F1F]"
                      }
                    >
                      {day}
                    </span>
                    {bucket && (
                      <span className="text-[10px] font-medium text-[#5F6368]">
                        {bucket.bills.length}b
                      </span>
                    )}
                  </div>
                  {bucket ? (
                    <span className="truncate text-[11px] font-extrabold text-[#1A73E8]">
                      {formatINR(bucket.totalRevenue, currencySymbol)}
                    </span>
                  ) : (
                    <span className="text-[10px] text-[#5F6368]/40">—</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Details */}
        <div className="space-y-3 rounded-[12px] border border-[#DADCE0] bg-[#F8F9FA] p-4">
          <div className="flex items-center justify-between border-b border-[#DADCE0] pb-2.5">
            <h3 className="text-sm font-extrabold text-[#1F1F1F]">
              {selectedDateLabel}
            </h3>
            <Badge className="bg-[#F1F3F4] text-xs text-[#1A73E8] hover:bg-[#F1F3F4]">
              {selectedBucket?.bills.length ?? 0}{" "}
              {(selectedBucket?.bills.length ?? 0) === 1 ? "Bill" : "Bills"}
            </Badge>
          </div>

          {loading ? (
            <p className="py-6 text-center text-xs text-[#5F6368]">
              Loading calendar sales...
            </p>
          ) : !selectedBucket ? (
            <p className="py-8 text-center text-xs text-[#5F6368]">
              No bills recorded on this date.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg border border-[#DADCE0] bg-[#FFFFFF] p-2.5 text-center">
                  <span className="flex items-center justify-center gap-1 text-[11px] text-[#5F6368]">
                    <IndianRupee className="size-3" /> Total
                  </span>
                  <strong className="mt-0.5 block text-sm font-extrabold text-[#1A73E8]">
                    {formatINR(selectedBucket.totalRevenue, currencySymbol)}
                  </strong>
                </div>
                <div className="rounded-lg border border-[#DADCE0] bg-[#FFFFFF] p-2.5 text-center">
                  <span className="flex items-center justify-center gap-1 text-[11px] text-[#5F6368]">
                    <TrendingUp className="size-3" /> Recorded Profit
                  </span>
                  <strong className="mt-0.5 block text-sm font-extrabold text-[#1F1F1F]">
                    {formatINR(selectedBucket.totalProfit, currencySymbol)}
                  </strong>
                </div>
                <div className="rounded-lg border border-[#DADCE0] bg-[#FFFFFF] p-2.5 text-center">
                  <span className="flex items-center justify-center gap-1 text-[11px] text-[#5F6368]">
                    <ReceiptText className="size-3" /> Units
                  </span>
                  <strong className="mt-0.5 block text-sm font-extrabold text-[#1F1F1F]">
                    {selectedBucket.totalUnits}
                  </strong>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 text-xs text-[#5F6368]">
                <span>Payments on these bills</span>
                <span>Cash: {formatINR(paymentSplit.cash, currencySymbol)}</span>
                <span>·</span>
                <span>UPI: {formatINR(paymentSplit.upi, currencySymbol)}</span>
                <span>·</span>
                <span>Card: {formatINR(paymentSplit.card, currencySymbol)}</span>
              </div>

              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {selectedBucket.bills.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-lg border border-[#DADCE0] bg-[#FFFFFF] p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-[#1A73E8]">
                          #{b.billNo}
                        </span>
                        <span className="text-[#5F6368]">
                          {new Date(b.createdAt).toLocaleTimeString("en-IN", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        <Badge
                          variant="outline"
                          className="border-[#DADCE0] bg-[#F1F3F4] px-1.5 py-0 text-[10px] uppercase text-[#1F1F1F]"
                        >
                          {b.paymentMethod}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-[#1F1F1F]">
                          {formatINR(b.totalSale, currencySymbol)}
                        </span>
                        <button
                          type="button"
                          title="Delete bill & restore stock"
                          aria-label={`Delete Bill #${b.billNo}`}
                          onClick={() => setDeleteTarget(b)}
                          className="rounded p-1 text-red-400 hover:bg-red-500/15 hover:text-red-300"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                    <p
                      className="txn-items mt-1"
                      onClick={(e) => e.currentTarget.classList.toggle("open")}
                      title="Tap to expand or collapse items"
                    >
                      {b.items
                        .map(
                          (it) =>
                            `${it.name} ×${it.quantity} (${it.warranty ? "With Warranty" : "No Warranty"})`
                        )
                        .join(", ")}
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </CardContent>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete Bill #{deleteTarget?.billNo}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the bill from all logs, revenue, and
              calendar totals, and restores returned item quantities to stock.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              disabled={deleting}
              onClick={handleDeleteBill}
            >
              {deleting ? "Deleting..." : "Confirm Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
