"use client";

import { useState } from "react";
import { Ban, Download, Eye, Trash2 } from "lucide-react";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { BillDTO, StoreSettingsDTO, formatINR } from "@/lib/pos-types";

interface SalesLogsProps {
  bills: BillDTO[];
  settings: StoreSettingsDTO;
  onRefresh: () => Promise<void>;
}

export function SalesLogs({ bills, settings, onRefresh }: SalesLogsProps) {
  const [selectedBill, setSelectedBill] = useState<BillDTO | null>(null);
  const [voidTarget, setVoidTarget] = useState<BillDTO | null>(null);
  const [voiding, setVoiding] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BillDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  const sym = settings.currencySymbol;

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
      toast.success(`Bill #${deleteTarget.billNo} permanently deleted.`);
      setDeleteTarget(null);
      await onRefresh();
    } catch {
      toast.error("Network error while deleting bill.");
    } finally {
      setDeleting(false);
    }
  }

  async function handleVoidBill() {
    if (!voidTarget) return;
    setVoiding(true);
    try {
      const res = await fetch(`/api/bills/${voidTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "voided" }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to void bill.");
        return;
      }
      toast.success(`Bill #${voidTarget.billNo} voided and stock restored.`);
      setVoidTarget(null);
      await onRefresh();
    } catch {
      toast.error("Network error while voiding bill.");
    } finally {
      setVoiding(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Registered Bills Log</CardTitle>
            <CardDescription>
              Full audit trail of registered sales, payments, and profit
            </CardDescription>
          </div>
          <Button
            render={<a href="/api/bills/export" download />}
            nativeButton={false}
            className="bg-emerald-600 hover:bg-emerald-700"
          >
            <Download className="mr-1.5 size-4" />
            Export Bills CSV
          </Button>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow className="bg-[#F1F3F4]">
                  <TableHead>Bill #</TableHead>
                  <TableHead>Time</TableHead>
                  <TableHead>Billed By</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead>Items</TableHead>
                  <TableHead className="text-right">Total Sale</TableHead>
                  <TableHead className="text-right">Profit</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bills.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="py-8 text-center text-slate-500"
                    >
                      No bills registered yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  bills.map((bill) => {
                    const isVoided = bill.status === "voided";
                    const itemsDesc = bill.items
                      .map(
                        (i) =>
                          `${i.name} ×${i.quantity} [${i.warranty ? "War" : "No War"}]`
                      )
                      .join(", ");

                    return (
                      <TableRow
                        key={bill.id}
                        className={isVoided ? "opacity-55" : ""}
                      >
                        <TableCell className="font-bold">
                          #{bill.billNo}
                          {isVoided && (
                            <Badge variant="destructive" className="ml-2">
                              VOID
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-slate-600">
                          {new Date(bill.createdAt).toLocaleString("en-IN", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </TableCell>
                        <TableCell>
                          <div>{bill.staffName}</div>
                          {bill.customerName && (
                            <div className="text-xs text-slate-500">
                              {bill.customerName}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="uppercase">
                            {bill.paymentMethod}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-xs truncate text-sm">
                          {itemsDesc}
                        </TableCell>
                        <TableCell className="text-right font-bold">
                          {formatINR(bill.totalSale, sym)}
                        </TableCell>
                        <TableCell className="text-right font-semibold text-emerald-600">
                          {bill.costPending ? "Pending" : formatINR(bill.totalProfit ?? 0, sym)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setSelectedBill(bill)}
                            >
                              <Eye className="size-3.5" />
                            </Button>
                            {!isVoided && (
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                title="Void bill"
                                onClick={() => setVoidTarget(bill)}
                              >
                                <Ban className="size-3.5" />
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              title="Delete bill permanently"
                              className="border-red-500/40 text-red-400 hover:bg-red-500/15 hover:text-red-300"
                              onClick={() => setDeleteTarget(bill)}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Bill Detail Dialog */}
      <Dialog
        open={Boolean(selectedBill)}
        onOpenChange={(open) => !open && setSelectedBill(null)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Bill #{selectedBill?.billNo} Details</DialogTitle>
            <DialogDescription>
              {selectedBill
                ? new Date(selectedBill.createdAt).toLocaleString("en-IN")
                : ""}
            </DialogDescription>
          </DialogHeader>
          {selectedBill && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2 rounded-md bg-slate-50 p-3">
                <div>
                  <span className="text-slate-500">Billed By:</span>{" "}
                  <strong>{selectedBill.staffName}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Payment:</span>{" "}
                  <strong className="uppercase">
                    {selectedBill.paymentMethod}
                  </strong>
                </div>
                {selectedBill.customerName && (
                  <div>
                    <span className="text-slate-500">Customer:</span>{" "}
                    <strong>{selectedBill.customerName}</strong>
                  </div>
                )}
                {selectedBill.customerPhone && (
                  <div>
                    <span className="text-slate-500">Phone:</span>{" "}
                    <strong>{selectedBill.customerPhone}</strong>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto rounded-md border">
                <div className="grid grid-cols-[1fr_auto_auto_auto] gap-2 border-b bg-slate-100 px-3 py-2 text-[11px] font-semibold uppercase text-slate-500">
                  <span>Particular</span><span>Qty</span><span>Rate</span><span>Amount</span>
                </div>
                <div className="divide-y px-3">
                  {selectedBill.items.map((it) => (
                    <div key={it.id} className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-2 py-2 text-sm">
                      <div className="min-w-0">
                        <div className="truncate font-medium">{it.name}</div>
                        <div className="text-xs text-slate-500">#{it.code} • {it.warranty ? "Warranty" : "No Warranty"}</div>
                      </div>
                      <span>{it.quantity}</span>
                      <span>{formatINR(it.unitSell, sym)}</span>
                      <div className="text-right">
                        <div className="font-semibold">{formatINR(it.lineTotal, sym)}</div>
                        <div className="text-xs text-emerald-600">{it.costPending ? "Cost pending" : formatINR(it.lineProfit ?? 0, sym)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <Separator />

              <div className="space-y-1">
                {selectedBill.discount > 0 && (
                  <div className="flex justify-between text-amber-700">
                    <span>Discount</span>
                    <span>-{formatINR(selectedBill.discount, sym)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold">
                  <span>Total Sale</span>
                  <span>{formatINR(selectedBill.totalSale, sym)}</span>
                </div>
                {(selectedBill.balanceDue ?? 0) > 0 && (
                  <div className="flex justify-between text-amber-400">
                    <span>Balance Due</span>
                    <span>{formatINR(selectedBill.balanceDue!, sym)}</span>
                  </div>
                )}
                <div className="flex justify-between font-semibold text-emerald-600">
                  <span>Net Profit</span>
                  <span>{selectedBill.costPending ? "Pending" : formatINR(selectedBill.totalProfit ?? 0, sym)}</span>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Void Confirmation */}
      <AlertDialog
        open={Boolean(voidTarget)}
        onOpenChange={(open) => !open && setVoidTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Void Bill #{voidTarget?.billNo}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This marks the bill as voided, excludes it from revenue/profit
              totals, and restores all billed item quantities back to stock.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              disabled={voiding}
              onClick={handleVoidBill}
            >
              {voiding ? "Voiding..." : "Confirm Void"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Permanent Delete Confirmation */}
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
              calendar totals, and restores stock if the bill wasn&apos;t voided yet.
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
    </div>
  );
}
