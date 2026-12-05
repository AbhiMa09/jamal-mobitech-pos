"use client";

import {
  AlertTriangle,
  Download,
  IndianRupee,
  Package,
  ReceiptText,
  TrendingUp,
} from "lucide-react";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AnalyticsSummaryDTO,
  ProductDTO,
  StoreSettingsDTO,
  formatINR,
} from "@/lib/pos-types";
import { SalesCalendar } from "./sales-calendar";

interface AdminDashboardProps {
  summary: AnalyticsSummaryDTO | null;
  settings: StoreSettingsDTO;
  products: ProductDTO[];
  range: string;
  onRangeChange: (next: string) => void;
  onRefresh?: () => Promise<void>;
}

export function AdminDashboard({
  summary,
  settings,
  products,
  range,
  onRangeChange,
  onRefresh,
}: AdminDashboardProps) {
  const sym = settings.currencySymbol;
  const restockItems = products
    .filter((product) => product.stock === 0)
    .sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name));
  const zeroStockCount = restockItems.length;
  const s = summary ?? {
    totalRevenue: 0,
    totalProfit: 0,
    totalBills: 0,
    totalUnits: 0,
    lowStockCount: 0,
    itemBreakdown: [],
    paymentBreakdown: [],
  };

  return (
    <div className="space-y-6">
      {/* Header & Summary */}
      <Card className="rounded-[12px] border-[#DADCE0] bg-[#FFFFFF] text-[#1F1F1F]">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-xl font-extrabold text-[#1F1F1F]">
              Business Summary
            </CardTitle>
            <CardDescription className="text-xs text-[#5F6368]">
              Live SQL totals from registered executive &amp; admin bills
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={range}
              onValueChange={(val) => {
                if (val) onRangeChange(val);
              }}
            >
              <SelectTrigger className="w-36 border-[#DADCE0] bg-[#F1F3F4] text-[#1F1F1F]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="today">Today</SelectItem>
                <SelectItem value="yesterday">Yesterday</SelectItem>
                <SelectItem value="7d">Last 7 Days</SelectItem>
                <SelectItem value="30d">Last 30 Days</SelectItem>
                <SelectItem value="all">All Time</SelectItem>
              </SelectContent>
            </Select>
            <Button
              render={<a href="/api/bills/export" download />}
              nativeButton={false}
              className="bg-gradient-to-b from-[#1557B0] to-[#1A73E8] font-bold text-[#F8F9FA] hover:brightness-105"
            >
              <Download className="mr-1.5 size-4" />
              Export Bills CSV
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Card className="border-[#DADCE0] bg-[#F1F3F4]">
              <CardContent className="p-4 text-center">
                <div className="flex items-center justify-center gap-1 text-xs font-medium text-[#5F6368]">
                  <IndianRupee className="size-3.5" /> Total Sales Revenue
                </div>
                <strong className="mt-1 block text-2xl font-extrabold text-[#1A73E8]">
                  {formatINR(s.totalRevenue, sym)}
                </strong>
              </CardContent>
            </Card>
            <Card className="border-[#DADCE0] bg-[#F1F3F4]">
              <CardContent className="p-4 text-center">
                <div className="flex items-center justify-center gap-1 text-xs font-medium text-[#5F6368]">
                  <TrendingUp className="size-3.5" /> Net Profit Earned
                </div>
                <strong className="mt-1 block text-2xl font-extrabold text-[#1F1F1F]">
                  {formatINR(s.totalProfit, sym)}
                </strong>
                {!!s.pendingCostBills && <div className="mt-1 text-xs text-amber-300">{s.pendingCostBills} bills awaiting buying cost</div>}
              </CardContent>
            </Card>
            <Card className="border-[#DADCE0] bg-[#F1F3F4]">
              <CardContent className="p-4 text-center">
                <div className="flex items-center justify-center gap-1 text-xs font-medium text-[#5F6368]">
                  <ReceiptText className="size-3.5" /> Bills Registered
                </div>
                <strong className="mt-1 block text-2xl font-extrabold text-[#1F1F1F]">
                  {s.totalBills}
                </strong>
              </CardContent>
            </Card>
            <Card className="border-[#DADCE0] bg-[#F1F3F4]">
              <CardContent className="p-4 text-center">
                <div className="flex items-center justify-center gap-1 text-xs font-medium text-[#5F6368]">
                  <Package className="size-3.5" /> Total Units Sold
                </div>
                <strong className="mt-1 block text-2xl font-extrabold text-[#1F1F1F]">
                  {s.totalUnits}
                </strong>
              </CardContent>
            </Card>
            <Card className="col-span-2 border-[#DADCE0] bg-[#F1F3F4] lg:col-span-1">
              <CardContent className="p-4 text-center">
                <div className="flex items-center justify-center gap-1 text-xs font-medium text-[#5F6368]">
                  <AlertTriangle className="size-3.5 text-[#C5221F]" /> Out of Stock
                </div>
                <strong className="mt-1 block text-2xl font-extrabold text-[#C5221F]">
                  {zeroStockCount}
                </strong>
              </CardContent>
            </Card>
          </div>

          {s.paymentBreakdown.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {s.paymentBreakdown.map((pm) => (
                <Badge
                  key={pm.method}
                  variant="outline"
                  className="border-[#DADCE0] bg-[#F1F3F4] px-3 py-1 text-xs text-[#1F1F1F]"
                >
                  <span className="font-bold uppercase text-[#1A73E8]">{pm.method}:</span>
                  <span className="ml-1">
                    {pm.bills} bills ({formatINR(pm.revenue, sym)})
                  </span>
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Daily Sales Calendar */}
      <SalesCalendar
        currencySymbol={sym}
        refreshKey={`${s.totalBills}-${s.totalRevenue}`}
        onBillDeleted={onRefresh}
      />

      {/* Restock Needed */}
      <section className="panel panel--warn">
        <h2>
          <AlertTriangle className="size-4.5 text-[#1A73E8]" />
          Restock Needed
        </h2>
        <p className="sub">Products with zero available stock.</p>
        <div className="tbl-wrap">
          <table className="tbl stack">
            <thead>
              <tr>
                <th>Product</th>
                <th>Code</th>
                <th className="num">Stock</th>
                <th className="num">Min</th>
                <th className="num">Order Qty</th>
              </tr>
            </thead>
            <tbody>
              {restockItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center profit">
                    Stock levels are healthy.
                  </td>
                </tr>
              ) : (
                restockItems.map((product) => (
                  <tr key={product.id}>
                    <td className="title" data-label="Product">
                      {product.name}
                    </td>
                    <td data-label="Code">
                      <span className="sku">#{product.code}</span>
                    </td>
                    <td className="num" data-label="Stock">
                      <span className="pill-out">{product.stock} · Out</span>
                    </td>
                    <td className="num dim" data-label="Min">
                      {product.minStock}
                    </td>
                    <td className="num font-bold" data-label="Order Qty">
                      {Math.max(0, product.minStock - product.stock)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Items Sold Breakdown */}
      <section className="panel">
        <h2>Items Sold Breakdown</h2>
        <p className="sub">Revenue and net profit by SKU</p>
        <div className="tbl-wrap">
          <table className="tbl stack">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Product</th>
                <th>Category</th>
                <th className="num">Qty</th>
                <th className="num">Revenue</th>
                <th className="num">Net Profit</th>
              </tr>
            </thead>
            <tbody>
              {s.itemBreakdown.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center dim">
                    No sales recorded for this period yet.
                  </td>
                </tr>
              ) : (
                s.itemBreakdown.map((row) => (
                  <tr key={`${row.code}-${row.name}`}>
                    <td data-label="SKU">
                      <span className="sku">#{row.code}</span>
                    </td>
                    <td className="title" data-label="Product">
                      {row.name}
                    </td>
                    <td className="dim" data-label="Category">
                      {row.category}
                    </td>
                    <td className="num" data-label="Qty">
                      {row.qty}
                    </td>
                    <td className="num" data-label="Revenue">
                      {formatINR(row.revenue, sym)}
                    </td>
                    <td
                      className={`num ${row.profit >= 0 ? "profit" : "loss"}`}
                      data-label="Net Profit"
                    >
                      {formatINR(row.profit, sym)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
