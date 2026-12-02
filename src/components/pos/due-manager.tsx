"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Plus,
  Save,
  Trash2,
  Wallet,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CustomerDueDTO,
  MonthlyExpenseDTO,
  StoreSettingsDTO,
  formatINR,
} from "@/lib/pos-types";

interface DueManagerProps {
  settings: StoreSettingsDTO;
  userRole: "admin" | "executive";
  onBillGenerated?: () => Promise<void>;
}

function getDefaultMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function DueManager({
  settings,
  userRole,
  onBillGenerated,
}: DueManagerProps) {
  const isAdmin = userRole === "admin";
  const sym = settings.currencySymbol;
  const [monthKey, setMonthKey] = useState(getDefaultMonthKey);
  const [expenses, setExpenses] = useState<MonthlyExpenseDTO[]>([]);
  const [expenseDrafts, setExpenseDrafts] = useState<Record<number, string>>({});
  const [customerDues, setCustomerDues] = useState<CustomerDueDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);

  const [addDueOpen, setAddDueOpen] = useState(false);
  const [dueCustomerName, setDueCustomerName] = useState("");
  const [dueCustomerPhone, setDueCustomerPhone] = useState("");
  const [dueItemName, setDueItemName] = useState("");
  const [dueBuyPrice, setDueBuyPrice] = useState("");
  const [dueSellPrice, setDueSellPrice] = useState("");
  const [dueDateInput, setDueDateInput] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [dueNotes, setDueNotes] = useState("");
  const [submittingDue, setSubmittingDue] = useState(false);
  const [settleTarget, setSettleTarget] = useState<CustomerDueDTO | null>(null);
  const [settling, setSettling] = useState(false);

  const loadDues = useCallback(async (targetMonth: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/dues?month=${encodeURIComponent(targetMonth)}`);
      if (!res.ok) return;
      const data = await res.json();
      const expList: MonthlyExpenseDTO[] = data.expenses || [];
      setExpenses(expList);
      const drafts: Record<number, string> = {};
      for (const e of expList) {
        drafts[e.id] = String(e.amount);
      }
      setExpenseDrafts(drafts);
      setCustomerDues(data.customerDues || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(`/api/dues?month=${encodeURIComponent(monthKey)}`);
        if (!res.ok || cancelled) return;
        const data = await res.json();
        const expList: MonthlyExpenseDTO[] = data.expenses || [];
        setExpenses(expList);
        const drafts: Record<number, string> = {};
        for (const e of expList) {
          drafts[e.id] = String(e.amount);
        }
        setExpenseDrafts(drafts);
        setCustomerDues(data.customerDues || []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [monthKey]);

  async function saveExpense(exp: MonthlyExpenseDTO, nextStatus?: "due" | "paid") {
    const amountVal = Math.max(0, Number(expenseDrafts[exp.id] ?? exp.amount) || 0);
    setSavingId(exp.id);
    try {
      const res = await fetch("/api/dues", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "expense",
          id: exp.id,
          amount: amountVal,
          status: nextStatus ?? exp.status,
        }),
      });
      if (!res.ok) {
        toast.error("Failed to update monthly expense.");
        return;
      }
      toast.success(`Updated ${exp.label}`);
      await loadDues(monthKey);
    } finally {
      setSavingId(null);
    }
  }

  async function settleDueWithPayment(
    due: CustomerDueDTO,
    paymentMethod: "cash" | "upi" | "card"
  ) {
    setSettling(true);
    try {
      const res = await fetch("/api/dues", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "customer_due",
          id: due.id,
          status: "paid",
          paymentMethod,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to settle due.");
        return;
      }
      toast.success(
        data.billNo
          ? `Marked Paid & Bill #${data.billNo} generated for ${due.customerName}`
          : `Marked ${due.customerName} (${due.itemName}) as Paid`
      );
      setSettleTarget(null);
      await loadDues(monthKey);
      if (onBillGenerated) await onBillGenerated();
    } finally {
      setSettling(false);
    }
  }

  async function toggleDueStatus(due: CustomerDueDTO) {
    if (due.status === "pending") {
      setSettleTarget(due);
      return;
    }
    if (!isAdmin) return;
    const res = await fetch("/api/dues", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "customer_due",
        id: due.id,
        status: "pending",
      }),
    });
    if (!res.ok) {
      toast.error("Failed to update due status.");
      return;
    }
    toast.success(`Reopened due for ${due.customerName}`);
    await loadDues(monthKey);
  }

  async function deleteCustomerDue(due: CustomerDueDTO) {
    const res = await fetch(`/api/dues?type=customer_due&id=${due.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      toast.error("Failed to delete due entry.");
      return;
    }
    toast.success(`Deleted due entry for ${due.customerName}`);
    await loadDues(monthKey);
  }

  async function handleAddDue(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingDue(true);
    try {
      const res = await fetch("/api/dues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "customer_due",
          customerName: dueCustomerName.trim(),
          customerPhone: dueCustomerPhone.trim() || null,
          itemName: dueItemName.trim(),
          buyPrice: Number(dueBuyPrice) || 0,
          sellPrice: Number(dueSellPrice) || 0,
          dueDate: dueDateInput ? new Date(`${dueDateInput}T12:00:00`).toISOString() : null,
          notes: dueNotes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to add due.");
        return;
      }
      toast.success(`Added due for ${dueCustomerName.trim()}`);
      setDueCustomerName("");
      setDueCustomerPhone("");
      setDueItemName("");
      setDueBuyPrice("");
      setDueSellPrice("");
      setDueNotes("");
      setAddDueOpen(false);
      await loadDues(monthKey);
    } finally {
      setSubmittingDue(false);
    }
  }

  const pendingDues = customerDues.filter((d) => d.status === "pending");
  const totalPendingDue = pendingDues.reduce((s, d) => s + d.sellPrice, 0);
  const totalPendingProfit = pendingDues.reduce((s, d) => s + (d.profit ?? 0), 0);
  const totalMonthExpense = expenses.reduce((s, e) => s + e.amount, 0);
  const totalMonthDue = expenses
    .filter((e) => e.status === "due")
    .reduce((s, e) => s + e.amount, 0);

  return (
    <div className="space-y-5">
      {/* Top Summary Strip */}
      <div className={`grid grid-cols-1 gap-3 ${isAdmin ? "sm:grid-cols-3" : "sm:grid-cols-1"}`}>
        <Card className="rounded-[12px] border-[#2A2A2A] bg-[#151515]">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[#A3A3A3]">
              Pending Customer Dues ({pendingDues.length})
            </p>
            <strong className="mt-1 block text-2xl font-extrabold text-[#FFC20E]">
              {formatINR(totalPendingDue, sym)}
            </strong>
          </CardContent>
        </Card>
        {isAdmin && (
          <>
            <Card className="rounded-[12px] border-[#2A2A2A] bg-[#151515]">
              <CardContent className="p-4">
                <p className="text-xs font-medium text-[#A3A3A3]">
                  Expected Profit on Pending Dues
                </p>
                <strong className="mt-1 block text-2xl font-extrabold text-[#3DDC84]">
                  {formatINR(totalPendingProfit, sym)}
                </strong>
              </CardContent>
            </Card>
            <Card className="rounded-[12px] border-[#2A2A2A] bg-[#151515]">
              <CardContent className="p-4">
                <p className="text-xs font-medium text-[#A3A3A3]">
                  {monthKey} Expenses (Unpaid: {formatINR(totalMonthDue, sym)})
                </p>
                <strong className="mt-1 block text-2xl font-extrabold text-white">
                  {formatINR(totalMonthExpense, sym)}
                </strong>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      {/* Monthly Fixed/Variable Expenses (Admin Only) */}
      {isAdmin && <Card className="rounded-[12px] border-[#2A2A2A] bg-[#151515] text-white">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg font-extrabold text-white">
              <Zap className="size-5 text-[#FFC20E]" />
              Monthly Salary, Electricity &amp; Rent
            </CardTitle>
            <CardDescription className="text-xs text-[#A3A3A3]">
              Set different amounts every month and mark Paid or Due
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="expenseMonth" className="text-xs text-[#A3A3A3]">
              Month:
            </Label>
            <Input
              id="expenseMonth"
              type="month"
              value={monthKey}
              onChange={(e) => {
                if (e.target.value) setMonthKey(e.target.value);
              }}
              className="h-9 w-40 border-[#2A2A2A] bg-[#1F1F1F] text-xs text-white"
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {loading && expenses.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#A3A3A3]">Loading...</p>
          ) : (
            expenses.map((exp) => (
              <div
                key={exp.id}
                className="flex flex-col gap-2.5 rounded-[12px] border border-[#2A2A2A] bg-[#0B0B0B] p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-sm font-bold text-white">
                    {exp.label}
                  </span>
                  <Badge
                    className={
                      exp.status === "paid"
                        ? "bg-[#3DDC84]/15 text-[#3DDC84] hover:bg-[#3DDC84]/15"
                        : "bg-[#FF5A4E]/15 text-[#FF5A4E] hover:bg-[#FF5A4E]/15"
                    }
                  >
                    {exp.status === "paid" ? "Paid" : "Due"}
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-36">
                    <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-[#A3A3A3]">
                      {sym}
                    </span>
                    <Input
                      type="number"
                      min="0"
                      step="1"
                      value={expenseDrafts[exp.id] ?? String(exp.amount)}
                      onChange={(e) =>
                        setExpenseDrafts((prev) => ({
                          ...prev,
                          [exp.id]: e.target.value,
                        }))
                      }
                      className="h-9 border-[#2A2A2A] bg-[#1F1F1F] pl-7 text-sm font-bold text-white"
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={savingId === exp.id}
                    onClick={() => saveExpense(exp)}
                    className="h-9 border-[#2A2A2A] bg-[#1F1F1F] text-xs text-white hover:bg-[#2A2A2A]"
                  >
                    <Save className="mr-1 size-3.5 text-[#FFC20E]" />
                    Save
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={savingId === exp.id}
                    onClick={() =>
                      saveExpense(exp, exp.status === "paid" ? "due" : "paid")
                    }
                    className={
                      exp.status === "paid"
                        ? "h-9 bg-[#1F1F1F] text-xs text-[#A3A3A3] hover:bg-[#2A2A2A]"
                        : "h-9 bg-gradient-to-b from-[#FFD83A] to-[#FFC20E] text-xs font-extrabold text-[#0B0B0B]"
                    }
                  >
                    {exp.status === "paid" ? "Mark Due" : "Mark Paid"}
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>}

      {/* Customer Dues Section */}
      <section className="panel">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2>
              <Wallet className="size-4.5 text-[#FFC20E]" />
              Customer Due Register
            </h2>
            <p className="sub mb-0!">
              {isAdmin
                ? "Items given on credit/due with buying, selling, and profit tracking"
                : "Pending customer dues — tap Mark Paid when customer settles"}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => setAddDueOpen(true)}
            className="bg-gradient-to-b from-[#FFD83A] to-[#FFC20E] font-extrabold text-[#0B0B0B]"
          >
            <Plus className="mr-1 size-4" />
            New Due User
          </Button>
        </div>

        <div className="tbl-wrap">
          <table className="tbl stack">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Date</th>
                <th>Product</th>
                {isAdmin && <th className="num">Buy</th>}
                <th className="num">Due Amount</th>
                {isAdmin && <th className="num">Profit</th>}
                <th>Status</th>
                <th className="num">Actions</th>
              </tr>
            </thead>
            <tbody>
              {customerDues.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 6} className="py-8 text-center dim">
                    No customer dues recorded.
                  </td>
                </tr>
              ) : (
                customerDues.map((due) => (
                  <tr key={due.id}>
                    <td className="title" data-label="Customer">
                      {due.customerName}
                      {due.customerPhone && (
                        <span className="ml-1.5 text-xs font-normal text-[#A3A3A3]">
                          ({due.customerPhone})
                        </span>
                      )}
                    </td>
                    <td className="dim" data-label="Date">
                      {new Date(due.dueDate).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td data-label="Product">
                      {due.itemName}
                      {due.notes && (
                        <span className="ml-1.5 text-xs text-[#A3A3A3]">
                          ({due.notes})
                        </span>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="num dim" data-label="Buy">
                        {formatINR(due.buyPrice ?? 0, sym)}
                      </td>
                    )}
                    <td className="num font-bold text-[#FFC20E]" data-label="Due Amount">
                      {formatINR(due.sellPrice, sym)}
                    </td>
                    {isAdmin && (
                      <td
                        className={`num ${(due.profit ?? 0) > 0 ? "profit" : "dim"}`}
                        data-label="Profit"
                      >
                        {formatINR(due.profit ?? 0, sym)}
                      </td>
                    )}
                    <td data-label="Status">
                      {due.status === "paid" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#3DDC84]/15 px-2 py-0.5 text-[11px] font-bold text-[#3DDC84]">
                          <CheckCircle2 className="size-3" /> Paid
                        </span>
                      ) : (
                        <span className="pill-out inline-flex items-center gap-1">
                          <Clock className="size-3" /> Pending
                        </span>
                      )}
                    </td>
                    <td className="num" data-label="Actions">
                      <div className="flex justify-end gap-1.5">
                        {(due.status === "pending" || isAdmin) && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => toggleDueStatus(due)}
                            className="h-7 border-[#2A2A2A] bg-[#1F1F1F] px-2 text-xs text-white hover:bg-[#2A2A2A]"
                          >
                            {due.status === "pending" ? "Confirm Paid" : "Reopen"}
                          </Button>
                        )}
                        {isAdmin && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => deleteCustomerDue(due)}
                            className="h-7 border-red-500/40 bg-transparent px-2 text-red-400 hover:bg-red-500/15"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add Customer Due Dialog */}
      <Dialog open={addDueOpen} onOpenChange={setAddDueOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Customer Due</DialogTitle>
            <DialogDescription>
              Record an item given on due/credit with buying &amp; selling prices.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddDue} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="dueCustName">Customer Name</Label>
                <Input
                  id="dueCustName"
                  placeholder="e.g. Aftar Mama"
                  value={dueCustomerName}
                  onChange={(e) => setDueCustomerName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dueCustPhone">Phone (Optional)</Label>
                <Input
                  id="dueCustPhone"
                  placeholder="Optional"
                  value={dueCustomerPhone}
                  onChange={(e) => setDueCustomerPhone(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dueItem">Product / Item</Label>
              <Input
                id="dueItem"
                placeholder="e.g. Mi 20K Power Bank"
                value={dueItemName}
                onChange={(e) => setDueItemName(e.target.value)}
                required
              />
            </div>
            <div className={`grid gap-3 ${isAdmin ? "grid-cols-3" : "grid-cols-2"}`}>
              {isAdmin && (
                <div className="space-y-1.5">
                  <Label htmlFor="dueBuy">Buy ({sym})</Label>
                  <Input
                    id="dueBuy"
                    type="number"
                    min="0"
                    step="0.01"
                    value={dueBuyPrice}
                    onChange={(e) => setDueBuyPrice(e.target.value)}
                  />
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="dueSell">Sell / Due ({sym})</Label>
                <Input
                  id="dueSell"
                  type="number"
                  min="0"
                  step="0.01"
                  value={dueSellPrice}
                  onChange={(e) => setDueSellPrice(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dueDate">Date</Label>
                <Input
                  id="dueDate"
                  type="date"
                  value={dueDateInput}
                  onChange={(e) => setDueDateInput(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dueNotes">Notes (Optional)</Label>
              <Input
                id="dueNotes"
                placeholder="Optional"
                value={dueNotes}
                onChange={(e) => setDueNotes(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddDueOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submittingDue}
                className="bg-gradient-to-b from-[#FFD83A] to-[#FFC20E] font-extrabold text-[#0B0B0B]"
              >
                {submittingDue ? "Saving..." : "Save Due"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirm Paid & Generate Bill Dialog */}
      <Dialog
        open={Boolean(settleTarget)}
        onOpenChange={(open) => !open && setSettleTarget(null)}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Confirm Due Paid &amp; Generate Bill</DialogTitle>
            <DialogDescription>
              {settleTarget
                ? `${settleTarget.customerName} — ${settleTarget.itemName} (${formatINR(settleTarget.sellPrice, sym)}). Choose Offline or Online payment to generate today's bill.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-2.5 py-2">
            <Button
              type="button"
              disabled={settling}
              onClick={() => settleTarget && settleDueWithPayment(settleTarget, "cash")}
              className="h-12 justify-between bg-gradient-to-b from-[#FFD83A] to-[#FFC20E] px-4 text-sm font-extrabold text-[#0B0B0B]"
            >
              <span>Offline (Cash)</span>
              <span>💵</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={settling}
              onClick={() => settleTarget && settleDueWithPayment(settleTarget, "upi")}
              className="h-12 justify-between border-[#FFC20E] px-4 text-sm font-bold text-white hover:bg-[#FFC20E]/15"
            >
              <span>Online (UPI / QR)</span>
              <span>📱</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={settling}
              onClick={() => settleTarget && settleDueWithPayment(settleTarget, "card")}
              className="h-11 justify-between border-[#2A2A2A] px-4 text-xs font-semibold text-[#A3A3A3] hover:text-white"
            >
              <span>Online (Card)</span>
              <span>💳</span>
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
