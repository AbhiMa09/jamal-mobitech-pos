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
    <Card className="rounded-[12px] border-[#2A2A2A] bg-[#151515] text-white">
      <CardHeader className="flex flex-col gap-3 border-b border-[#2A2A2A] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg font-extrabold text-white">
            <CalendarDays className="size-5 text-[#FFC20E]" />
            Daily Sales Calendar
          </CardTitle>
          <CardDescription className="text-xs text-[#A3A3A3]">
            Tap any date to inspect that day&apos;s total sales, profit, and bills
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge className="bg-[#1F1F1F] px-2.5 py-1 text-xs font-semibold text-[#FFC20E] hover:bg-[#1F1F1F]">
            {monthLabel}: {formatINR(monthTotals.revenue, currencySymbol)} ({monthTotals.bills}{" "}
            {monthTotals.bills === 1 ? "bill" : "bills"})
          </Badge>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Previous month"
              className="size-8 border-[#2A2A2A] bg-[#1F1F1F] text-white hover:bg-[#2A2A2A]"
              onClick={prevMonth}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 border-[#2A2A2A] bg-[#1F1F1F] px-2.5 text-xs text-white hover:bg-[#2A2A2A]"
              onClick={jumpToToday}
            >
              Today
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Next month"
              className="size-8 border-[#2A2A2A] bg-[#1F1F1F] text-white hover:bg-[#2A2A2A]"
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
          <div className="mb-2 grid grid-cols-7 gap-1 text-center text-xs font-semibold text-[#A3A3A3]">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: startWeekday }).map((_, i) => (
              <div key={`empty-${i}`} className="min-h-14 rounded-lg bg-[#0B0B0B]/40" />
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
                      ? "flex min-h-14 flex-col justify-between rounded-lg border-2 border-[#FFC20E] bg-[#1F1F1F] p-1.5 text-left transition-colors"
                      : bucket
                        ? "flex min-h-14 flex-col justify-between rounded-lg border border-[#2A2A2A] bg-[#1F1F1F]/70 p-1.5 text-left hover:border-[#FFC20E]/60"
                        : "flex min-h-14 flex-col justify-between rounded-lg border border-[#2A2A2A]/60 bg-[#0B0B0B]/60 p-1.5 text-left hover:border-[#2A2A2A]"
                  }
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={
                        isToday
                          ? "flex size-5 items-center justify-center rounded-full bg-[#FFC20E] text-[11px] font-extrabold text-[#0B0B0B]"
                          : "text-xs font-bold text-white"
                      }
                    >
                      {day}
                    </span>
                    {bucket && (
                      <span className="text-[10px] font-medium text-[#A3A3A3]">
                        {bucket.bills.length}b
                      </span>
                    )}
                  </div>
                  {bucket ? (
                    <span className="truncate text-[11px] font-extrabold text-[#FFC20E]">
                      {formatINR(bucket.totalRevenue, currencySymbol)}
                    </span>
                  ) : (
                    <span className="text-[10px] text-[#A3A3A3]/40">—</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Details */}
        <div className="space-y-3 rounded-[12px] border border-[#2A2A2A] bg-[#0B0B0B] p-4">
          <div className="flex items-center justify-between border-b border-[#2A2A2A] pb-2.5">
            <h3 className="text-sm font-extrabold text-white">
              {selectedDateLabel}
            </h3>
            <Badge className="bg-[#1F1F1F] text-xs text-[#FFC20E] hover:bg-[#1F1F1F]">
              {selectedBucket?.bills.length ?? 0}{" "}
              {(selectedBucket?.bills.length ?? 0) === 1 ? "Bill" : "Bills"}
            </Badge>
          </div>

          {loading ? (
            <p className="py-6 text-center text-xs text-[#A3A3A3]">
              Loading calendar sales...
            </p>
          ) : !selectedBucket ? (
            <p className="py-8 text-center text-xs text-[#A3A3A3]">
              No bills recorded on this date.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg border border-[#2A2A2A] bg-[#151515] p-2.5 text-center">
                  <span className="flex items-center justify-center gap-1 text-[11px] text-[#A3A3A3]">
                    <IndianRupee className="size-3" /> Total
                  </span>
                  <strong className="mt-0.5 block text-sm font-extrabold text-[#FFC20E]">
                    {formatINR(selectedBucket.totalRevenue, currencySymbol)}
                  </strong>
                </div>
                <div className="rounded-lg border border-[#2A2A2A] bg-[#151515] p-2.5 text-center">
                  <span className="flex items-center justify-center gap-1 text-[11px] text-[#A3A3A3]">
                    <TrendingUp className="size-3" /> Recorded Profit
                  </span>
                  <strong className="mt-0.5 block text-sm font-extrabold text-white">
                    {formatINR(selectedBucket.totalProfit, currencySymbol)}
                  </strong>
                </div>
                <div className="rounded-lg border border-[#2A2A2A] bg-[#151515] p-2.5 text-center">
                  <span className="flex items-center justify-center gap-1 text-[11px] text-[#A3A3A3]">
                    <ReceiptText className="size-3" /> Units
                  </span>
                  <strong className="mt-0.5 block text-sm font-extrabold text-white">
                    {selectedBucket.totalUnits}
                  </strong>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 text-xs text-[#A3A3A3]">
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
                    className="rounded-lg border border-[#2A2A2A] bg-[#151515] p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-[#FFC20E]">
                          #{b.billNo}
                        </span>
                        <span className="text-[#A3A3A3]">
                          {new Date(b.createdAt).toLocaleTimeString("en-IN", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        <Badge
                          variant="outline"
                          className="border-[#2A2A2A] bg-[#1F1F1F] px-1.5 py-0 text-[10px] uppercase text-white"
                        >
                          {b.paymentMethod}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-white">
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
