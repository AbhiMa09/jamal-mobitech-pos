"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  PackagePlus,
  Plus,
  Receipt,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ProductDTO, StoreSettingsDTO, formatINR } from "@/lib/pos-types";

interface RestockItemDTO {
  id?: number;
  productId: number | null;
  itemName: string;
  qty: number;
  unitRate: number;
  lineTotal: number;
}

interface RestockMemoDTO {
  id: number;
  supplierName: string;
  memoDate: string;
  paymentMethod: string;
  totalAmount: number;
  paidAmount: number;
  notes: string | null;
  createdAt: string;
  items: RestockItemDTO[];
}

interface RestockSummaryDTO {
  todaySpend: number;
  monthSpend: number;
  totalSpend: number;
  pendingDue: number;
  memoCount: number;
}

interface DraftRow {
  productId: number | null;
  itemName: string;
  qty: string;
  unitRate: string;
  createNew: boolean;
  category: string;
  sellNoWar: string;
  sellWar: string;
}

interface RestockManagerProps {
  products: ProductDTO[];
  settings: StoreSettingsDTO;
  onRefreshProducts: () => Promise<void>;
}

export function RestockManager({
  products,
  settings,
  onRefreshProducts,
}: RestockManagerProps) {
  const sym = settings.currencySymbol;
  const [memos, setMemos] = useState<RestockMemoDTO[]>([]);
  const [summary, setSummary] = useState<RestockSummaryDTO>({
    todaySpend: 0,
    monthSpend: 0,
    totalSpend: 0,
    pendingDue: 0,
    memoCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  // New memo form
  const [supplierName, setSupplierName] = useState("");
  const [memoDate, setMemoDate] = useState(() =>
    new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "upi" | "due">(
    "cash"
  );
  const [notes, setNotes] = useState("");
  const [applyStock, setApplyStock] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rows, setRows] = useState<DraftRow[]>([
    {
      productId: null,
      itemName: "",
      qty: "1",
      unitRate: "",
      createNew: false,
      category: "Accessories & Utility",
      sellNoWar: "",
      sellWar: "",
    },
  ]);

  const loadRestocks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/restocks", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setMemos(data.memos ?? []);
      if (data.summary) setSummary(data.summary);
      if ((data.memos ?? []).length > 0 && expandedId === null) {
        setExpandedId(data.memos[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [expandedId]);

  useEffect(() => {
    void loadRestocks();
  }, [loadRestocks]);

  const draftTotal = rows.reduce((sum, r) => {
    const q = Math.max(0, Number(r.qty) || 0);
    const rate = Math.max(0, Number(r.unitRate) || 0);
    return sum + q * rate;
  }, 0);

  function updateRow(index: number, patch: Partial<DraftRow>) {
    setRows((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row))
    );
  }

  function handleNameChange(index: number, val: string) {
    const match = products.find(
      (p) =>
        p.name.toLowerCase() === val.trim().toLowerCase() ||
        p.code.toLowerCase() === val.trim().toLowerCase()
    );
    if (match) {
      updateRow(index, {
        itemName: match.name,
        productId: match.id,
        createNew: false,
        category: match.category,
        unitRate: match.buyPrice ? String(match.buyPrice) : rows[index].unitRate,
        sellNoWar: match.noWarrantyPrice ? String(match.noWarrantyPrice) : "",
        sellWar: match.warrantyPrice ? String(match.warrantyPrice) : "",
      });
    } else {
      updateRow(index, { itemName: val, productId: null });
    }
  }

  async function handleSaveMemo(e: React.FormEvent) {
    e.preventDefault();
    const validRows = rows.filter(
      (r) => r.itemName.trim().length > 0 && (Number(r.qty) || 0) > 0
    );
    if (!supplierName.trim()) {
      toast.error("Enter supplier / wholesaler name.");
      return;
    }
    if (validRows.length === 0) {
      toast.error("Add at least one restock item.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/restocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierName: supplierName.trim(),
          memoDate,
          paymentMethod,
          notes: notes.trim() || null,
          applyStock,
          items: validRows.map((r) => ({
            productId: r.productId,
            itemName: r.itemName.trim(),
            qty: Math.max(1, Math.round(Number(r.qty) || 1)),
            unitRate: Math.max(0, Number(r.unitRate) || 0),
            createNew: r.createNew && r.productId === null,
            category: r.category.trim() || "Accessories & Utility",
            sellNoWar: r.sellNoWar.trim() ? Number(r.sellNoWar) : null,
            sellWar: r.sellWar.trim() ? Number(r.sellWar) : null,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to save restock memo.");
        return;
      }
      toast.success(
        `Saved ${supplierName.trim()} memo (${formatINR(data.memo.totalAmount, sym)})`
      );
      setSupplierName("");
      setNotes("");
      setRows([
        {
          productId: null,
          itemName: "",
          qty: "1",
          unitRate: "",
          createNew: false,
          category: "Accessories & Utility",
          sellNoWar: "",
          sellWar: "",
        },
      ]);
      await loadRestocks();
      if (applyStock) {
        await onRefreshProducts();
      }
    } catch {
      toast.error("Network error while saving restock memo.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteMemo(id: number) {
    try {
      const res = await fetch(`/api/restocks/${id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Failed to delete memo.");
        return;
      }
      toast.success("Restock memo deleted.");
      await loadRestocks();
    } catch {
      toast.error("Network error while deleting memo.");
    }
  }

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="border-[#2A2A2A] bg-[#151515] shadow-none">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[#A3A3A3]">
              Today&apos;s Restock
            </p>
            <p className="mt-1 text-xl font-extrabold text-[#FFC20E] tabular-nums">
              {formatINR(summary.todaySpend, sym)}
            </p>
          </CardContent>
        </Card>
        <Card className="border-[#2A2A2A] bg-[#151515] shadow-none">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[#A3A3A3]">This Month</p>
            <p className="mt-1 text-xl font-extrabold text-white tabular-nums">
              {formatINR(summary.monthSpend, sym)}
            </p>
          </CardContent>
        </Card>
        <Card className="border-[#2A2A2A] bg-[#151515] shadow-none">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[#A3A3A3]">
              All-Time Restock Spend
            </p>
            <p className="mt-1 text-xl font-extrabold text-white tabular-nums">
              {formatINR(summary.totalSpend, sym)}
            </p>
          </CardContent>
        </Card>
        <Card className="border-[#2A2A2A] bg-[#151515] shadow-none">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[#A3A3A3]">
              Supplier Pending Due
            </p>
            <p className="mt-1 text-xl font-extrabold text-[#FF5A4E] tabular-nums">
              {formatINR(summary.pendingDue, sym)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* New Restock Memo Form */}
      <Card className="border-[#2A2A2A] bg-[#151515] shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-extrabold text-white">
            <PackagePlus className="size-4 text-[#FFC20E]" />
            Log New Restock / Purchase Memo
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveMemo} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="supplierName">Supplier / Party Name</Label>
                <Input
                  id="supplierName"
                  placeholder="e.g. Life Style"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  className="border-[#2A2A2A] bg-[#0B0B0B] text-white"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="memoDate">Memo Date</Label>
                <Input
                  id="memoDate"
                  type="date"
                  value={memoDate}
                  onChange={(e) => setMemoDate(e.target.value)}
                  className="border-[#2A2A2A] bg-[#0B0B0B] text-white"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Payment Mode</Label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["cash", "upi", "due"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setPaymentMethod(mode)}
                      className={`h-9 rounded-md border text-xs font-bold uppercase transition-colors ${
                        paymentMethod === mode
                          ? "border-[#FFC20E] bg-[#FFC20E] text-[#0B0B0B]"
                          : "border-[#2A2A2A] bg-[#0B0B0B] text-[#A3A3A3] hover:text-white"
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="memoNotes">Notes (Optional)</Label>
                <Input
                  id="memoNotes"
                  placeholder="Bill # / remarks"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="border-[#2A2A2A] bg-[#0B0B0B] text-white"
                />
              </div>
            </div>

            {/* Line Items */}
            <div className="space-y-2 rounded-md border border-[#2A2A2A] bg-[#0B0B0B] p-3">
              <div className="hidden grid-cols-12 gap-2 text-[11px] font-bold uppercase text-[#A3A3A3] sm:grid">
                <span className="col-span-5">Particulars (Product or Custom)</span>
                <span className="col-span-2 text-center">Qty</span>
                <span className="col-span-2 text-right">Rate ({sym})</span>
                <span className="col-span-2 text-right">Amount ({sym})</span>
                <span className="col-span-1" />
              </div>

              <datalist id="restockProductList">
                {products.map((p) => (
                  <option key={p.id} value={p.name} />
                ))}
              </datalist>

              {rows.map((row, idx) => {
                const amount =
                  (Number(row.qty) || 0) * (Number(row.unitRate) || 0);
                const linkedProd = row.productId
                  ? products.find((p) => p.id === row.productId)
                  : null;
                return (
                  <div
                    key={idx}
                    className="space-y-2 rounded-md border border-[#2A2A2A] bg-[#151515] p-2.5"
                  >
                    <div className="grid grid-cols-12 items-center gap-2">
                      <div className="col-span-12 flex items-center gap-1.5 sm:col-span-5">
                        <button
                          type="button"
                          onClick={() =>
                            updateRow(idx, {
                              createNew: !row.createNew,
                              productId: !row.createNew ? null : row.productId,
                            })
                          }
                          className={`h-9 shrink-0 rounded-md border px-2 text-[11px] font-bold ${
                            row.createNew
                              ? "border-[#FFC20E] bg-[#FFC20E] text-[#0B0B0B]"
                              : "border-[#2A2A2A] bg-[#0B0B0B] text-[#A3A3A3] hover:text-white"
                          }`}
                          title="Toggle Existing vs New Item"
                        >
                          {row.createNew ? "+ New" : "Existing"}
                        </button>
                        <Input
                          list={row.createNew ? undefined : "restockProductList"}
                          placeholder={
                            row.createNew
                              ? "New product name..."
                              : "Pick existing item or type custom..."
                          }
                          value={row.itemName}
                          onChange={(e) => handleNameChange(idx, e.target.value)}
                          className="h-9 border-[#2A2A2A] bg-[#0B0B0B] text-xs text-white"
                        />
                      </div>
                      <div className="col-span-4 sm:col-span-2">
                        <Input
                          type="number"
                          min="1"
                          value={row.qty}
                          onChange={(e) =>
                            updateRow(idx, { qty: e.target.value })
                          }
                          placeholder="Qty"
                          className="h-9 border-[#2A2A2A] bg-[#0B0B0B] text-center text-xs text-white"
                        />
                      </div>
                      <div className="col-span-4 sm:col-span-2">
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={row.unitRate}
                          onChange={(e) =>
                            updateRow(idx, { unitRate: e.target.value })
                          }
                          placeholder="Buy ₹"
                          className="h-9 border-[#2A2A2A] bg-[#0B0B0B] text-right text-xs text-white"
                        />
                      </div>
                      <div className="col-span-3 text-right text-xs font-bold text-[#FFC20E] tabular-nums sm:col-span-2">
                        {formatINR(amount, sym)}
                      </div>
                      <div className="col-span-1 flex justify-end">
                        {rows.length > 1 && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() =>
                              setRows((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="size-8 text-[#A3A3A3] hover:text-[#FF5A4E]"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                    {(row.createNew || linkedProd) && (
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#A3A3A3]">
                        {linkedProd && (
                          <span className="rounded bg-[#0B0B0B] px-2 py-0.5 font-semibold text-[#3DDC84]">
                            Linked · Stock {linkedProd.stock}
                          </span>
                        )}
                        {row.createNew && (
                          <Input
                            placeholder="Category"
                            value={row.category}
                            onChange={(e) =>
                              updateRow(idx, { category: e.target.value })
                            }
                            className="h-7 w-40 border-[#2A2A2A] bg-[#0B0B0B] text-[11px] text-white"
                          />
                        )}
                        <Input
                          type="number"
                          min="0"
                          placeholder="Sell No-War ₹"
                          value={row.sellNoWar}
                          onChange={(e) =>
                            updateRow(idx, { sellNoWar: e.target.value })
                          }
                          className="h-7 w-28 border-[#2A2A2A] bg-[#0B0B0B] text-[11px] text-white"
                        />
                        <Input
                          type="number"
                          min="0"
                          placeholder="Sell War ₹"
                          value={row.sellWar}
                          onChange={(e) =>
                            updateRow(idx, { sellWar: e.target.value })
                          }
                          className="h-7 w-28 border-[#2A2A2A] bg-[#0B0B0B] text-[11px] text-white"
                        />
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setRows((prev) => [
                      ...prev,
                      {
                        productId: null,
                        itemName: "",
                        qty: "1",
                        unitRate: "",
                        createNew: false,
                        category: "Accessories & Utility",
                        sellNoWar: "",
                        sellWar: "",
                      },
                    ])
                  }
                  className="h-8 border-[#2A2A2A] bg-[#151515] text-xs text-white hover:bg-[#1F1F1F]"
                >
                  <Plus className="mr-1 size-3.5 text-[#FFC20E]" />
                  Add Line
                </Button>
                <div className="text-sm font-extrabold text-white">
                  Memo Total:{" "}
                  <span className="text-[#FFC20E] tabular-nums">
                    {formatINR(draftTotal, sym)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#A3A3A3]">
                <input
                  type="checkbox"
                  checked={applyStock}
                  onChange={(e) => setApplyStock(e.target.checked)}
                  className="size-4 accent-[#FFC20E]"
                />
                Also add Qty &amp; update Buying Price on linked inventory items
              </label>

              <Button
                type="submit"
                disabled={saving}
                className="bg-[#FFC20E] font-bold text-[#0B0B0B] hover:bg-[#FFD83A]"
              >
                {saving ? "Saving..." : "Save Restock Memo"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Restock History */}
      <Card className="border-[#2A2A2A] bg-[#151515] shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center justify-between text-base font-extrabold text-white">
            <span className="flex items-center gap-2">
              <Receipt className="size-4 text-[#FFC20E]" />
              Restock Memo History ({summary.memoCount})
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {loading ? (
            <p className="text-xs text-[#A3A3A3]">Loading restock memos...</p>
          ) : memos.length === 0 ? (
            <p className="text-xs text-[#A3A3A3]">
              No restock memos recorded yet.
            </p>
          ) : (
            memos.map((memo) => {
              const isOpen = expandedId === memo.id;
              return (
                <div
                  key={memo.id}
                  className="rounded-md border border-[#2A2A2A] bg-[#0B0B0B]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedId(isOpen ? null : memo.id)
                    }
                    className="flex w-full items-center justify-between gap-3 p-3 text-left"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-white">
                          {memo.supplierName}
                        </span>
                        <Badge
                          variant="outline"
                          className="border-[#2A2A2A] bg-[#151515] text-[10px] uppercase text-[#A3A3A3]"
                        >
                          {memo.paymentMethod}
                        </Badge>
                        <span className="flex items-center gap-1 text-xs text-[#A3A3A3]">
                          <Calendar className="size-3" />
                          {memo.memoDate}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#A3A3A3]">
                        {memo.items.length} line items
                        {memo.notes ? ` · ${memo.notes}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-[#FFC20E] tabular-nums">
                        {formatINR(memo.totalAmount, sym)}
                      </span>
                      {isOpen ? (
                        <ChevronUp className="size-4 text-[#A3A3A3]" />
                      ) : (
                        <ChevronDown className="size-4 text-[#A3A3A3]" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="border-t border-[#2A2A2A] p-3">
                      <div className="space-y-1.5">
                        {memo.items.map((it, i) => (
                          <div
                            key={it.id ?? i}
                            className="flex items-center justify-between text-xs"
                          >
                            <span className="text-white">
                              {it.itemName}{" "}
                              <span className="text-[#A3A3A3]">
                                × {it.qty} @ {formatINR(it.unitRate, sym)}
                              </span>
                            </span>
                            <span className="font-bold text-white tabular-nums">
                              {formatINR(it.lineTotal, sym)}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="mt-3 flex justify-end">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDeleteMemo(memo.id)}
                          className="h-7 text-xs text-[#A3A3A3] hover:text-[#FF5A4E]"
                        >
                          <Trash2 className="mr-1 size-3" />
                          Delete Memo
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
