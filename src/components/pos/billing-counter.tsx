"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Eye,
  EyeOff,
  Headphones,
  LayoutGrid,
  Minus,
  Plus,
  Printer,
  Receipt,
  Search,
  Shield,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Trash2,
  Wrench,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  AuthUser,
  BillDTO,
  ProductDTO,
  StoreSettingsDTO,
  formatINR,
} from "@/lib/pos-types";

interface CartLine {
  key: string;
  productId: number | null;
  code: string;
  name: string;
  warranty: boolean;
  unitBuy?: number;
  unitSell: number;
  customUnitSell?: number;
  quantity: number;
}

export interface QueuedCoverItem {
  id: string;
  model: string;
  rackId: string;
  price?: number;
}

interface BillingCounterProps {
  user: AuthUser;
  products: ProductDTO[];
  settings: StoreSettingsDTO;
  onBillCompleted: () => Promise<void>;
  queuedCover?: QueuedCoverItem | null;
  onQueuedCoverConsumed?: () => void;
}

const LOGO_CATEGORIES = [
  { id: "All", label: "All", icon: LayoutGrid },
  { id: "Mobile Accessories", label: "Mobile Accessories", icon: Smartphone },
  { id: "Chargers & Cables", label: "Chargers & Cables", icon: Zap },
  { id: "Earphones & Headphones", label: "Earphones & Headphones", icon: Headphones },
  { id: "Screen Guards", label: "Screen Guards", icon: ShieldCheck },
  { id: "Repair & Service", label: "Repair & Service", icon: Wrench },
] as const;

function mapToLogoCategory(category: string): string {
  const c = category.toLowerCase();
  if (c.includes("charger") || c.includes("adapter") || c.includes("cable")) {
    return "Chargers & Cables";
  }
  if (
    c.includes("earphone") ||
    c.includes("neckband") ||
    c.includes("tws") ||
    c.includes("airpod") ||
    c.includes("speaker")
  ) {
    return "Earphones & Headphones";
  }
  if (c.includes("tempered") || c.includes("glass") || c.includes("screen")) {
    return "Screen Guards";
  }
  if (c.includes("repair") || c.includes("service")) {
    return "Repair & Service";
  }
  return "Mobile Accessories";
}

function getSearchAliases(p: ProductDTO): string {
  const s = `${p.name} ${p.code} ${p.category}`.toLowerCase();
  const aliases: string[] = [];
  if (s.includes("h.f") || s.includes("e.f") || s.includes("earphone") || s.includes("neckband")) {
    aliases.push("handsfree earphone headphone audio");
  }
  if (s.includes("ctoc") || s.includes("c to c") || s.includes("type-c") || s.includes("type c")) {
    aliases.push("type c usb-c fast cable");
  }
  if (s.includes("ctol") || s.includes("lightning") || s.includes("apple")) {
    aliases.push("iphone lightning cable");
  }
  if (s.includes("bat")) {
    aliases.push("battery cell");
  }
  if (s.includes("cvr") || s.includes("cover") || s.includes("case")) {
    aliases.push("back cover case pouch");
  }
  if (s.includes("mem")) {
    aliases.push("memory card sd microsd");
  }
  if (s.includes("torch")) {
    aliases.push("flashlight light");
  }
  if (s.includes("glass") || s.includes("tempered")) {
    aliases.push("screen guard protector");
  }
  return aliases.join(" ");
}

export function BillingCounter({
  user,
  products,
  settings,
  onBillCompleted,
  queuedCover,
  onQueuedCoverConsumed,
}: BillingCounterProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeCategory, setActiveCategory] = useState("All");
  const [showBuyPrice, setShowBuyPrice] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "upi" | "card">(
    "cash"
  );
  const [discountInput, setDiscountInput] = useState("0");
  const [notes, setNotes] = useState("");
  const [billDateMode, setBillDateMode] = useState<
    "today" | "yesterday" | "custom"
  >("today");
  const [customDateTime, setCustomDateTime] = useState("");
  const [receiptBill, setReceiptBill] = useState<BillDTO | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [selectedCatalogProduct, setSelectedCatalogProduct] =
    useState<ProductDTO | null>(null);
  const [customName, setCustomName] = useState("");
  const [customBuyPrice, setCustomBuyPrice] = useState("");
  const [customPrice, setCustomPrice] = useState("");
  const [customQty, setCustomQty] = useState("1");
  const [customWarranty, setCustomWarranty] = useState(false);
  const [pendingPaymentLines, setPendingPaymentLines] = useState<CartLine[] | null>(
    null
  );
  const [amountInput, setAmountInput] = useState("");
  const [needsVerification, setNeedsVerification] = useState(false);
  const request = useRef<{ id: string; payload: string } | null>(null);

  useEffect(() => {
    if (!queuedCover) return;
    const exactName = `${queuedCover.model} Cover (${queuedCover.rackId})`.toLowerCase();
    const coverProduct =
      products.find((p) => p.name.toLowerCase() === exactName) ||
      products.find(
        (p) =>
          p.name.toLowerCase().includes("cover") ||
          p.code.toLowerCase().includes("cvr")
      );
    const defaultSell =
      queuedCover.price ??
      (coverProduct ? Number(coverProduct.noWarrantyPrice) || 120 : 120);
    const lineName = coverProduct
      ? coverProduct.name
      : `Back Cover - ${queuedCover.model} (${queuedCover.rackId})`;

    queueMicrotask(() => {
      setCart((prev) => [
        ...prev,
        {
          key: `cover-${queuedCover.id}`,
          productId: coverProduct ? coverProduct.id : null,
          code: coverProduct ? coverProduct.code : "COVER",
          name: lineName,
          warranty: false,
          unitBuy: coverProduct ? Number(coverProduct.buyPrice) : 60,
          unitSell: defaultSell,
          customUnitSell: defaultSell,
          quantity: 1,
        },
      ]);
      onQueuedCoverConsumed?.();
    });
  }, [queuedCover, products, onQueuedCoverConsumed]);

  function toLocalInputValue(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function selectBillDateMode(mode: "today" | "yesterday" | "custom") {
    setBillDateMode(mode);
    if (mode === "today") {
      setCustomDateTime("");
    } else if (mode === "yesterday") {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      setCustomDateTime(toLocalInputValue(y));
    } else if (!customDateTime) {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      setCustomDateTime(toLocalInputValue(y));
    }
  }

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products
      .filter((p) => {
        const mappedCat = mapToLogoCategory(p.category);
        const matchesCat =
          activeCategory === "All" || mappedCat === activeCategory;
        if (!matchesCat) return false;
        if (!q) return true;
        const haystack = `${p.code} ${p.name} ${p.category} ${getSearchAliases(p)}`.toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => (a.stock <= 0 ? 1 : 0) - (b.stock <= 0 ? 1 : 0));
  }, [products, searchQuery, activeCategory]);

  const searchSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter((p) => {
        const haystack = `${p.code} ${p.name} ${p.category} ${getSearchAliases(p)}`.toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => (a.stock <= 0 ? 1 : 0) - (b.stock <= 0 ? 1 : 0))
      .slice(0, 8);
  }, [products, searchQuery]);

  const customSuggestions = useMemo(() => {
    const q = customName.trim().toLowerCase();
    if (q.length < 2) return [];
    return products
      .filter((p) => p.stock > 0 && `${p.name} ${p.code}`.toLowerCase().includes(q))
      .slice(0, 4);
  }, [products, customName]);

  const cartItemCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitSell * item.quantity, 0),
    [cart]
  );

  const parsedDiscount = Math.max(0, Number(discountInput) || 0);
  const effectiveDiscount = Math.min(parsedDiscount, cartSubtotal);
  const cartGrandTotal = Math.max(0, cartSubtotal - effectiveDiscount);

  function addToCart(product: ProductDTO, warranty: boolean) {
    const key = `${product.id}-${warranty ? "war" : "nowar"}`;
    const unitSell = warranty
      ? product.warrantyPrice
      : product.noWarrantyPrice;

    setCart((prev) => {
      const existing = prev.find((line) => line.key === key);
      if (existing) {
        return prev.map((line) =>
          line.key === key
            ? { ...line, quantity: line.quantity + 1 }
            : line
        );
      }
      return [
        ...prev,
        {
          key,
          productId: product.id,
          code: product.code,
          name: product.name,
          warranty,
          unitSell,
          quantity: 1,
        },
      ];
    });

    toast.success(
      `Added ${product.name} (${warranty ? "Warranty" : "No Warranty"})`,
      { duration: 1500 }
    );
  }

  function buildCustomLine(): CartLine | null {
    const name = customName.trim();
    const buy = customBuyPrice.trim() ? Math.max(0, Number(customBuyPrice)) : undefined;
    const price = Number(customPrice);
    const qty = Math.max(1, Math.min(500, Math.floor(Number(customQty) || 1)));
    if (!name) {
      toast.error("Enter an item name.");
      return null;
    }
    if (!Number.isFinite(price) || price < 0) {
      toast.error("Enter a valid selling price.");
      return null;
    }
    if (selectedCatalogProduct) {
      return {
        key: `bargain-${selectedCatalogProduct.id}-${Date.now()}`,
        productId: selectedCatalogProduct.id,
        code: selectedCatalogProduct.code,
        name: selectedCatalogProduct.name,
        warranty: customWarranty,
        unitSell: price,
        customUnitSell: price,
        quantity: qty,
      };
    }
    return {
      key: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId: null,
      code: "CUSTOM",
      name,
      warranty: customWarranty,
      unitBuy: buy,
      unitSell: price,
      quantity: qty,
    };
  }

  function resetCustomForm() {
    setSelectedCatalogProduct(null);
    setCustomName("");
    setCustomBuyPrice("");
    setCustomPrice("");
    setCustomQty("1");
    setCustomWarranty(false);
    setCustomOpen(false);
  }

  function addCustomToCart() {
    const line = buildCustomLine();
    if (!line) return;
    setCart((prev) => [...prev, line]);
    toast.success(`Added custom item: ${line.name}`);
    resetCustomForm();
  }

  async function registerCustomBillNow(e: React.FormEvent) {
    e.preventDefault();
    const line = buildCustomLine();
    if (!line) return;
    const nextLines = [...cart, line];
    resetCustomForm();
    setPendingPaymentLines(nextLines);
  }

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    const exact = products.find((p) => p.code.toLowerCase() === q);
    const target =
      exact ?? (filteredProducts.length === 1 ? filteredProducts[0] : null);
    if (!target) return;
    if (target.stock <= 0) {
      toast.error(`${target.name} is out of stock.`);
      return;
    }
    e.preventDefault();
    addToCart(target, false);
    setSearchQuery("");
  }

  function updateQty(key: string, delta: number) {
    setCart((prev) =>
      prev
        .map((line) =>
          line.key === key
            ? { ...line, quantity: line.quantity + delta }
            : line
        )
        .filter((line) => line.quantity > 0)
    );
  }

  function clearCart() {
    setCart([]);
    setCustomerName("");
    setCustomerPhone("");
    setDiscountInput("0");
    setNotes("");
    setPaymentMethod("cash");
    setBillDateMode("today");
    setCustomDateTime("");
    setCartOpen(false);
    setPendingPaymentLines(null);
    setAmountInput("");
  }

  async function submitLines(
    lines: CartLine[],
    chosenMethod: "cash" | "upi" | "card" = paymentMethod
  ) {
    if (lines.length === 0) {
      toast.warning("Add at least one item to register a bill.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
          items: lines.map((line) =>
            line.productId !== null
              ? {
                  productId: line.productId,
                  warranty: line.warranty,
                  quantity: line.quantity,
                  ...(line.customUnitSell !== undefined
                    ? { unitSell: line.customUnitSell }
                    : {}),
                }
              : {
                  customName: line.name,
                  unitBuy: line.unitBuy ?? null,
                  unitSell: line.unitSell,
                  warranty: line.warranty,
                  quantity: line.quantity,
                }
          ),
          customerName: customerName.trim() || null,
          customerPhone: customerPhone.trim() || null,
          paymentMethod: chosenMethod,
          discount: effectiveDiscount,
          expectedTotal: tenderTotal(lines),
          ...(amountInput.trim() ? { amountReceived: Number(amountInput) } : {}),
          notes: notes.trim() || null,
          billDate:
            billDateMode !== "today" && customDateTime
              ? new Date(customDateTime).toISOString()
              : null,
      };
      const signature = JSON.stringify(payload);
      if (request.current && request.current.payload !== signature) {
        toast.error("The previous checkout is unverified. Retry it with the same items and payment details.");
        return;
      }
      request.current ??= { id: crypto.randomUUID(), payload: signature };
      const res = await fetch("/api/bills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, clientRequestId: request.current.id }),
      });

      const data = await res.json();
      if (!res.ok) {
        const rejected = res.status >= 400 && res.status < 500;
        if (rejected) request.current = null;
        setNeedsVerification(!rejected);
        toast.error(data.error || "Failed to register bill.");
        return;
      }

      const created: BillDTO = data.bill;
      request.current = null;
      setNeedsVerification(false);
      toast.success(
        `Bill #${created.billNo} Registered — ${formatINR(created.totalSale, settings.currencySymbol)}`
      );
      clearCart();
      setReceiptBill(created);
      await onBillCompleted();
    } catch {
      setNeedsVerification(request.current !== null);
      toast.error("Could not verify the result. Retry the same checkout before creating another bill.");
    } finally {
      setSubmitting(false);
    }
  }

  function tenderTotal(lines: CartLine[]) {
    return Math.round(Math.max(0, lines.reduce((total, line) => total + Math.round(line.unitSell * 100) * line.quantity, 0)
      - Math.round(effectiveDiscount * 100))) / 100;
  }

  const paymentTotal = pendingPaymentLines ? tenderTotal(pendingPaymentLines) : 0;
  const paymentInvalid = amountInput.trim() !== "" &&
    (!/^\d+(\.\d{1,2})?$/.test(amountInput.trim()) || Number(amountInput) > paymentTotal);

  async function completeSale() {
    if (cart.length === 0) {
      toast.warning("Add at least one item to register a bill.");
      return;
    }
    setPendingPaymentLines(cart);
  }

  const sym = settings.currencySymbol;

  return (
    <div className="pb-32 sm:pb-24 lg:grid lg:grid-cols-[1fr_340px] lg:items-start lg:gap-5 lg:pb-6">
      <div className="min-w-0 space-y-3 overflow-x-clip">
        {/* Sticky Search & Category Chips */}
        <div className="sticky top-[54px] z-30 -mx-3 space-y-2 bg-[#0B0B0B] px-3 py-2 sm:top-[58px] sm:mx-0 sm:px-0">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#A3A3A3]" />
              <Input
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchFocused(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setSearchFocused(false);
                    return;
                  }
                  handleSearchKeyDown(e);
                }}
                aria-label="Search products or scan SKU"
                placeholder="Search item, keyword, or scan SKU + Enter..."
                className="h-10 rounded-[12px] border-[#2A2A2A] bg-[#1F1F1F] pl-9 pr-8 text-sm text-white placeholder:text-[#A3A3A3]"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setSearchQuery("");
                    setSearchFocused(false);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[#A3A3A3] hover:text-white"
                >
                  ✕
                </button>
              )}

              {searchFocused && searchQuery.trim().length > 0 && (
                <div className="absolute inset-x-0 top-11 z-50 max-h-80 overflow-y-auto rounded-[12px] border border-[#2A2A2A] bg-[#151515] p-1.5 shadow-none">
                  {searchSuggestions.length === 0 ? (
                    <div className="px-3 py-3 text-xs text-[#A3A3A3]">
                      No matching item — tap{" "}
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setCustomName(searchQuery.trim());
                          setCustomOpen(true);
                          setSearchFocused(false);
                        }}
                        className="font-bold text-[#FFC20E] underline"
                      >
                        + Custom
                      </button>{" "}
                      to add it.
                    </div>
                  ) : (
                    searchSuggestions.map((p) => {
                      const oos = p.stock <= 0;
                      return (
                        <div
                          key={p.id}
                          className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-2 hover:bg-[#1F1F1F] ${oos ? "opacity-45" : ""}`}
                        >
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setSearchQuery(p.name);
                              setActiveCategory("All");
                              setSearchFocused(false);
                            }}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="rounded bg-[#1F1F1F] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#FFC20E]">
                                #{p.code}
                              </span>
                              <span className="truncate text-xs font-bold text-white">
                                {p.name}
                              </span>
                            </div>
                            {oos ? (
                              <span className="text-[11px] font-semibold text-[#FF5A4E]">
                                Out of stock
                              </span>
                            ) : p.stock <= 3 ? (
                              <span className="text-[11px] font-semibold text-[#FF5A4E]">
                                Only {p.stock} left
                              </span>
                            ) : null}
                          </button>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              disabled={oos}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                addToCart(p, false);
                                setSearchQuery("");
                                setSearchFocused(false);
                              }}
                              className="rounded-md border border-[#FFC20E] px-2 py-1 text-[11px] font-bold text-white hover:bg-[#FFC20E]/15 disabled:pointer-events-none"
                            >
                              {formatINR(p.noWarrantyPrice, sym)}
                            </button>
                            <button
                              type="button"
                              disabled={oos}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                addToCart(p, true);
                                setSearchQuery("");
                                setSearchFocused(false);
                              }}
                              className="rounded-md bg-[#FFC20E] px-2 py-1 text-[11px] font-extrabold text-[#0B0B0B] hover:bg-[#FFD83A] disabled:pointer-events-none"
                            >
                              {formatINR(p.warrantyPrice, sym)}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setCustomOpen(true)}
              className="inline-flex h-10 shrink-0 items-center gap-1 rounded-[12px] border border-[#FFC20E] bg-[#1F1F1F] px-3 text-xs font-bold text-[#FFC20E] hover:bg-[#FFC20E] hover:text-[#0B0B0B]"
            >
              <Plus className="size-3.5" />
              <span>Custom</span>
            </button>
            {user.role === "admin" && (
              <button
                type="button"
                aria-label={showBuyPrice ? "Hide buying prices" : "Show buying prices"}
                title={showBuyPrice ? "Hide buying prices" : "Show buying prices"}
                className={
                  showBuyPrice
                    ? "flex size-10 shrink-0 items-center justify-center rounded-[12px] border border-[#FFC20E] bg-[#FFC20E] text-[#0B0B0B]"
                    : "flex size-10 shrink-0 items-center justify-center rounded-[12px] border border-[#2A2A2A] bg-[#1F1F1F] text-[#A3A3A3] hover:text-white"
                }
                onClick={() => setShowBuyPrice((prev) => !prev)}
              >
                {showBuyPrice ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
              </button>
            )}
          </div>

          <div className="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible">
            {LOGO_CATEGORIES.map(({ id, label, icon: Icon }) => {
              const isActive = activeCategory === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveCategory(id)}
                  className={
                    isActive
                      ? "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-[#FFC20E] bg-[#FFC20E] px-3 text-xs font-bold tracking-wider text-[#0B0B0B] uppercase"
                      : "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-[#2A2A2A] bg-[#1F1F1F] px-3 text-xs font-medium tracking-wider text-white uppercase hover:bg-[#2A2A2A]"
                  }
                >
                  <Icon className="size-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <Card className="border-dashed border-[#2A2A2A] bg-[#151515]">
            <CardContent className="py-12 text-center text-sm text-[#A3A3A3]">
              No matching product code or name found.
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(215px,1fr))] gap-2.5">
            {filteredProducts.map((product) => {
              const outOfStock = product.stock <= 0;
              const lowStock = product.stock > 0 && product.stock <= 3;
              const noWarKey = `${product.id}-nowar`;
              const warKey = `${product.id}-war`;
              const noWarQty = cart.find((l) => l.key === noWarKey)?.quantity ?? 0;
              const warQty = cart.find((l) => l.key === warKey)?.quantity ?? 0;
              const inCart = noWarQty > 0 || warQty > 0;
              const rackMatch = product.name.match(/\((L\d+-R\d+)\)/);
              const rackCode = rackMatch?.[1] ?? null;
              const cleanName = rackCode
                ? product.name.replace(/\s*\(L\d+-R\d+\)/, "").trim()
                : product.name;
              const singlePrice =
                product.noWarrantyPrice === product.warrantyPrice;

              return (
                <Card
                  key={product.id}
                  className={
                    outOfStock
                      ? "pos-card flex flex-col rounded-md border border-[#2A2A2A] bg-[#151515] opacity-40 shadow-none"
                      : inCart
                        ? "pos-card flex flex-col rounded-md border border-[#FFC20E] bg-[#151515]"
                        : "pos-card flex flex-col rounded-md border border-[#2A2A2A] bg-[#151515]"
                  }
                >
                  <CardContent className="flex h-full flex-col p-3">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate rounded bg-[#1F1F1F] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#FFC20E]">
                          {rackCode ? rackCode : `#${product.code}`}
                        </span>
                        {outOfStock ? (
                          <span className="shrink-0 text-[11px] font-semibold text-[#FF5A4E]">
                            Out of stock
                          </span>
                        ) : lowStock ? (
                          <span className="shrink-0 text-[11px] font-semibold text-[#FF5A4E]">
                            Only {product.stock} left
                          </span>
                        ) : (
                          <span className="shrink-0 text-[11px] font-medium text-[#A3A3A3]">
                            {product.stock} in stock
                          </span>
                        )}
                      </div>

                      <h3 className="mt-1.5 line-clamp-2 min-h-[2.35rem] text-sm font-extrabold leading-tight text-white">
                        {cleanName}
                      </h3>

                      {user.role === "admin" &&
                        showBuyPrice &&
                        product.buyPrice !== undefined && (
                          <p className="mt-1 text-xs font-medium text-[#A3A3A3]">
                            Buy: {formatINR(product.buyPrice, sym)}
                          </p>
                        )}
                    </div>

                    <div
                      className={`mt-auto grid gap-1.5 pt-2.5 ${
                        singlePrice ? "grid-cols-1" : "grid-cols-2"
                      }`}
                    >
                      {noWarQty > 0 ? (
                        <div className="flex min-h-9 items-center justify-between rounded-md border border-[#FFC20E] bg-[#1F1F1F] px-1.5 text-white">
                          <button
                            type="button"
                            aria-label={`Decrease ${product.name} no warranty`}
                            className="flex size-7 items-center justify-center rounded hover:bg-[#2A2A2A]"
                            onClick={() => updateQty(noWarKey, -1)}
                          >
                            <Minus className="size-3.5 text-[#FFC20E]" />
                          </button>
                          <span className="text-sm font-bold">{noWarQty}</span>
                          <button
                            type="button"
                            aria-label={`Increase ${product.name} no warranty`}
                            className="flex size-7 items-center justify-center rounded hover:bg-[#2A2A2A]"
                            onClick={() => updateQty(noWarKey, 1)}
                          >
                            <Plus className="size-3.5 text-[#FFC20E]" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={outOfStock}
                          className={`flex min-h-9 items-center justify-center gap-1.5 rounded-md border border-[#FFC20E] px-2 py-1 disabled:pointer-events-none ${
                            singlePrice
                              ? "bg-[#FFC20E] text-[#0B0B0B] hover:bg-[#FFD83A]"
                              : "flex-col gap-0.5 bg-transparent text-white hover:bg-[#FFC20E]/15"
                          }`}
                          onClick={() => addToCart(product, false)}
                        >
                          {!singlePrice && (
                            <span className="text-[10px] font-medium leading-none text-[#A3A3A3]">
                              No War.
                            </span>
                          )}
                          <span className="text-sm font-extrabold leading-tight">
                            {singlePrice ? `+ ${formatINR(product.noWarrantyPrice, sym)}` : formatINR(product.noWarrantyPrice, sym)}
                          </span>
                        </button>
                      )}

                      {!singlePrice &&
                        (warQty > 0 ? (
                          <div className="flex min-h-9 items-center justify-between rounded-md bg-[#FFC20E] px-1.5 text-[#0B0B0B]">
                            <button
                              type="button"
                              aria-label={`Decrease ${product.name} with warranty`}
                              className="flex size-7 items-center justify-center rounded hover:bg-black/10"
                              onClick={() => updateQty(warKey, -1)}
                            >
                              <Minus className="size-3.5" />
                            </button>
                            <span className="text-sm font-extrabold">{warQty}</span>
                            <button
                              type="button"
                              aria-label={`Increase ${product.name} with warranty`}
                              className="flex size-7 items-center justify-center rounded hover:bg-black/10"
                              onClick={() => updateQty(warKey, 1)}
                            >
                              <Plus className="size-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={outOfStock}
                            className="flex min-h-9 flex-col items-center justify-center gap-0.5 rounded-md bg-[#FFC20E] px-2 py-1 text-[#0B0B0B] hover:bg-[#FFD83A] disabled:pointer-events-none"
                            onClick={() => addToCart(product, true)}
                          >
                            <span className="flex items-center gap-0.5 text-[10px] font-semibold leading-none text-[#0B0B0B]/85">
                              <Shield className="size-2.5" /> Warranty
                            </span>
                            <span className="text-sm font-extrabold leading-tight">
                              {formatINR(product.warrantyPrice, sym)}
                            </span>
                          </button>
                        ))}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop Right-Side Cart Panel */}
      <aside className="sticky top-18 hidden rounded-[12px] border border-[#2A2A2A] bg-[#151515] p-4 text-white lg:block">
        <div className="flex items-center justify-between border-b border-[#2A2A2A] pb-3">
          <div className="flex items-center gap-2">
            <ShoppingCart className="size-4 text-[#FFC20E]" />
            <h2 className="text-sm font-extrabold text-white">Active Bill</h2>
          </div>
          <span className="text-xs font-medium text-[#A3A3A3]">
            {cartItemCount} {cartItemCount === 1 ? "item" : "items"}
          </span>
        </div>

        {cart.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#A3A3A3]">
            Tap any product to add it to the bill, or scan a SKU and press Enter.
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="max-h-64 divide-y divide-[#2A2A2A] overflow-y-auto pr-1">
              {cart.map((line) => (
                <div key={line.key} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-white">
                      {line.name}
                    </p>
                    <p className="text-xs text-[#A3A3A3]">
                      {line.warranty ? "With Warranty" : "No Warranty"} ·{" "}
                      {formatINR(line.unitSell, sym)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      className="size-6 border-[#2A2A2A] bg-[#1F1F1F] text-white hover:bg-[#2A2A2A]"
                      onClick={() => updateQty(line.key, -1)}
                    >
                      <Minus className="size-3" />
                    </Button>
                    <span className="w-5 text-center text-xs font-bold">
                      {line.quantity}
                    </span>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      className="size-6 border-[#2A2A2A] bg-[#1F1F1F] text-white hover:bg-[#2A2A2A]"
                      onClick={() => updateQty(line.key, 1)}
                    >
                      <Plus className="size-3" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <Separator className="bg-[#2A2A2A]" />

            <div className="grid grid-cols-2 gap-2">
              <Input
                placeholder="Customer name (optional)"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="h-9 border-[#2A2A2A] bg-[#1F1F1F] text-xs text-white placeholder:text-[#A3A3A3]"
              />
              <Input
                placeholder="Phone (optional)"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="h-9 border-[#2A2A2A] bg-[#1F1F1F] text-xs text-white placeholder:text-[#A3A3A3]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Select
                value={paymentMethod}
                onValueChange={(val) =>
                  setPaymentMethod(val as "cash" | "upi" | "card")
                }
              >
                <SelectTrigger className="h-9 border-[#2A2A2A] bg-[#1F1F1F] text-xs text-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="upi">UPI / QR</SelectItem>
                  <SelectItem value="card">Card</SelectItem>
                </SelectContent>
              </Select>
              <Input
                type="number"
                min="0"
                placeholder={`Discount (${sym})`}
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                className="h-9 border-[#2A2A2A] bg-[#1F1F1F] text-xs text-white placeholder:text-[#A3A3A3]"
              />
            </div>

            <div className="flex items-center justify-between text-sm font-bold text-white">
              <span>Grand Total</span>
              <span className="text-base font-extrabold text-[#FFC20E]">
                {formatINR(cartGrandTotal, sym)}
              </span>
            </div>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1 border-[#2A2A2A] bg-[#1F1F1F] text-xs text-white hover:bg-[#2A2A2A]"
                onClick={() => setCartOpen(true)}
              >
                Details &amp; Date
              </Button>
              <Button
                type="button"
                size="sm"
                className="flex-1 bg-gradient-to-b from-[#FFD83A] to-[#FFC20E] text-xs font-extrabold text-[#0B0B0B] hover:brightness-105"
                disabled={submitting}
                onClick={completeSale}
              >
                <CheckCircle2 className="mr-1 size-3.5" />
                {submitting ? "Saving..." : "Register Bill"}
              </Button>
            </div>
          </div>
        )}
      </aside>

      {/* Mobile / Tablet Solid Bottom Bar + Floating Cart Pill */}
      <div className="fixed inset-x-0 bottom-[3.75rem] z-40 border-t border-[#2A2A2A] bg-[#0B0B0B] px-3 py-2 sm:bottom-0 lg:hidden">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className={
              cartItemCount > 0
                ? "flex min-w-0 flex-1 items-center justify-between gap-2 rounded-full bg-gradient-to-b from-[#FFD83A] to-[#FFC20E] px-3.5 py-2 text-left text-[#0B0B0B]"
                : "flex min-w-0 flex-1 items-center gap-2 rounded-full bg-[#151515] px-3.5 py-2 text-left"
            }
          >
            {cartItemCount > 0 ? (
              <>
                <span className="truncate text-xs font-extrabold sm:text-sm">
                  {cartItemCount} {cartItemCount === 1 ? "item" : "items"} ·{" "}
                  {formatINR(cartGrandTotal, sym)}
                </span>
                <ArrowRight className="size-4 shrink-0 text-[#0B0B0B]" />
              </>
            ) : (
              <span className="truncate text-xs font-medium text-[#A3A3A3]">
                Tap a product to start bill
              </span>
            )}
          </button>

          <button
            type="button"
            className={
              cartItemCount > 0
                ? "inline-flex h-9 shrink-0 items-center rounded-full bg-gradient-to-b from-[#FFD83A] to-[#FFC20E] px-4 text-xs font-extrabold text-[#0B0B0B] hover:brightness-105"
                : "inline-flex h-9 shrink-0 items-center rounded-full bg-[#1F1F1F] px-4 text-xs font-medium text-[#A3A3A3]"
            }
            disabled={submitting || cart.length === 0}
            onClick={completeSale}
          >
            {cartItemCount > 0 && <CheckCircle2 className="mr-1 size-3.5" />}
            {submitting ? "Saving..." : "Register Bill"}
          </button>
        </div>
      </div>

      {/* Cart Review Dialog */}
      <Dialog open={cartOpen} onOpenChange={setCartOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-white">
              <Receipt className="size-5 text-[#FFC20E]" />
              Active Customer Bill
            </DialogTitle>
            <DialogDescription className="text-[#A3A3A3]">
              Adjust quantities, payment method, or optional customer info before
              registering.
            </DialogDescription>
          </DialogHeader>

          {cart.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#A3A3A3]">
              No items in bill yet.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="divide-y divide-[#2A2A2A] rounded-md border border-[#2A2A2A] bg-[#0B0B0B] px-3">
                {cart.map((line) => (
                  <div
                    key={line.key}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-semibold text-white">
                          {line.name}
                        </span>
                        <Badge variant="secondary" className="bg-[#1F1F1F] font-mono text-xs text-[#FFC20E]">
                          #{line.code}
                        </Badge>
                      </div>
                      <p className="text-xs text-[#A3A3A3]">
                        {line.warranty ? "With Warranty" : "No Warranty"} •{" "}
                        {formatINR(line.unitSell, sym)} each
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="size-7 border-[#2A2A2A] bg-[#1F1F1F] text-white"
                        onClick={() => updateQty(line.key, -1)}
                      >
                        <Minus className="size-3" />
                      </Button>
                      <span className="w-6 text-center text-sm font-semibold text-white">
                        {line.quantity}
                      </span>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="size-7 border-[#2A2A2A] bg-[#1F1F1F] text-white"
                        onClick={() => updateQty(line.key, 1)}
                      >
                        <Plus className="size-3" />
                      </Button>
                      <span className="ml-2 min-w-14 text-right text-sm font-bold text-[#FFC20E]">
                        {formatINR(line.unitSell * line.quantity, sym)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-md border border-[#2A2A2A] bg-[#0B0B0B] p-3">
                <div className="mb-2.5">
                  <p className="text-sm font-semibold text-white">Customer Details (Optional)</p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="custName">Customer name</Label>
                  <Input
                    id="custName"
                    placeholder="Walk-in customer (optional)"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="custPhone">Phone number</Label>
                  <Input
                    id="custPhone"
                    placeholder="Mobile number (optional)"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                  />
                </div>
              </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Payment Method</Label>
                  <Select
                    value={paymentMethod}
                    onValueChange={(val) =>
                      setPaymentMethod(val as "cash" | "upi" | "card")
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cash">Cash</SelectItem>
                      <SelectItem value="upi">UPI / QR</SelectItem>
                      <SelectItem value="card">Card</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="billDiscount">Discount ({sym})</Label>
                  <Input
                    id="billDiscount"
                    type="number"
                    min="0"
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="billNotes">Notes (Optional)</Label>
                <Input
                  id="billNotes"
                  placeholder="Any warranty or bill note..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3">
                <Label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <CalendarClock className="size-3.5 text-blue-600" />
                  Bill Date (Add missed yesterday / past items)
                </Label>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={billDateMode === "today" ? "default" : "outline"}
                    className={
                      billDateMode === "today"
                        ? "bg-blue-600 hover:bg-blue-700"
                        : "bg-white"
                    }
                    onClick={() => selectBillDateMode("today")}
                  >
                    Today (Now)
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      billDateMode === "yesterday" ? "default" : "outline"
                    }
                    className={
                      billDateMode === "yesterday"
                        ? "bg-amber-600 hover:bg-amber-700"
                        : "bg-white"
                    }
                    onClick={() => selectBillDateMode("yesterday")}
                  >
                    Yesterday
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={billDateMode === "custom" ? "default" : "outline"}
                    className={
                      billDateMode === "custom"
                        ? "bg-amber-600 hover:bg-amber-700"
                        : "bg-white"
                    }
                    onClick={() => selectBillDateMode("custom")}
                  >
                    Pick Date &amp; Time
                  </Button>
                </div>
                {billDateMode !== "today" && (
                  <Input
                    type="datetime-local"
                    value={customDateTime}
                    onChange={(e) => setCustomDateTime(e.target.value)}
                    className="bg-white"
                  />
                )}
              </div>

              <Separator />

              <div className="space-y-1 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatINR(cartSubtotal, sym)}</span>
                </div>
                {effectiveDiscount > 0 && (
                  <div className="flex justify-between text-amber-700">
                    <span>Discount</span>
                    <span>-{formatINR(effectiveDiscount, sym)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-bold text-slate-950">
                  <span>Grand Total</span>
                  <span>{formatINR(cartGrandTotal, sym)}</span>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              type="button"
              variant="destructive"
              disabled={cart.length === 0 || submitting}
              onClick={clearCart}
            >
              <Trash2 className="mr-1.5 size-4" />
              Clear
            </Button>
            <Button
              type="button"
              className="bg-emerald-600 hover:bg-emerald-700"
              disabled={cart.length === 0 || submitting}
              onClick={completeSale}
            >
              {submitting ? "Registering..." : "Register Bill"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Receipt Confirmation Dialog */}
      <Dialog
        open={Boolean(receiptBill)}
        onOpenChange={(open) => !open && setReceiptBill(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-emerald-700">
              <CheckCircle2 className="size-5" />
              Bill #{receiptBill?.billNo} Registered
            </DialogTitle>
            <DialogDescription>
              Saved to SQL database •{" "}
              {receiptBill
                ? new Date(receiptBill.createdAt).toLocaleString("en-IN")
                : ""}
            </DialogDescription>
          </DialogHeader>

          {receiptBill && (
            <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Billed By</span>
                <span className="font-medium">{receiptBill.staffName}</span>
              </div>
              {receiptBill.customerName && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Customer</span>
                  <span className="font-medium">
                    {receiptBill.customerName}
                    {receiptBill.customerPhone
                      ? ` (${receiptBill.customerPhone})`
                      : ""}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Payment</span>
                <Badge variant="outline" className="uppercase">
                  {receiptBill.paymentMethod}
                </Badge>
              </div>
              <Separator />
              <div className="overflow-x-auto rounded-md border bg-white">
                <div className="grid grid-cols-[1fr_auto_auto_auto] gap-2 border-b bg-slate-100 px-2 py-2 text-[11px] font-semibold uppercase text-slate-500">
                  <span>Particular</span><span>Qty</span><span>Rate</span><span>Amount</span>
                </div>
                <div className="divide-y">
                  {receiptBill.items.map((it) => (
                    <div key={it.id} className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-2 px-2 py-2 text-xs">
                      <span className="min-w-0 truncate">
                        {it.name} <span className="text-[10px] text-slate-500">({it.warranty ? "War" : "No War"})</span>
                      </span>
                      <span>{it.quantity}</span>
                      <span>{formatINR(it.unitSell, sym)}</span>
                      <span className="font-medium">{formatINR(it.lineTotal, sym)}</span>
                    </div>
                  ))}
                </div>
              </div>
              <Separator />
              <div className="flex justify-between text-base font-bold">
                <span>Total Paid</span>
                <span>{formatINR(receiptBill.amountReceived ?? receiptBill.totalSale, sym)}</span>
              </div>
              {(receiptBill.balanceDue ?? 0) > 0 && (
                <div className="flex justify-between font-bold text-amber-400">
                  <span>Balance due</span><span>{formatINR(receiptBill.balanceDue!, sym)}</span>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => window.print()}
            >
              <Printer className="mr-1.5 size-4" />
              Print
            </Button>
            <Button type="button" onClick={() => setReceiptBill(null)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Custom Unregistered Item Dialog */}
      <Dialog open={customOpen} onOpenChange={setCustomOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="size-5 text-[#FFC20E]" />
              Add Custom Item to Bill
            </DialogTitle>
            <DialogDescription>
              Bill an unregistered item or service without adding it to stock.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={registerCustomBillNow} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="customItemName">Item / Service Name</Label>
              <Input
                id="customItemName"
                placeholder="e.g. Repair, Tempered Glass, Back Cover"
                value={customName}
                onChange={(e) => {
                  setCustomName(e.target.value);
                  if (selectedCatalogProduct) {
                    setSelectedCatalogProduct(null);
                  }
                }}
                required
              />
              {selectedCatalogProduct && (
                <div className="flex items-center justify-between rounded-md border border-[#FFC20E]/50 bg-[#1F1F1F] px-2.5 py-1.5 text-xs">
                  <span className="truncate text-[#FFC20E]">
                    Linked to stock: <strong>#{selectedCatalogProduct.code}</strong>{" "}
                    (stock &amp; real cost auto-updated)
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedCatalogProduct(null)}
                    className="ml-2 shrink-0 text-[#A3A3A3] hover:text-white"
                  >
                    ✕
                  </button>
                </div>
              )}
              {!selectedCatalogProduct && customSuggestions.length > 0 && (
                <div className="rounded-md border border-[#2A2A2A] bg-[#0B0B0B] p-1.5">
                  <p className="px-1.5 pb-1 text-[11px] font-semibold text-[#A3A3A3]">
                    In catalog — tap to sell at a custom/bargained price:
                  </p>
                  {customSuggestions.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedCatalogProduct(p);
                        setCustomName(p.name);
                        setCustomPrice(
                          String(
                            customWarranty
                              ? p.warrantyPrice
                              : p.noWarrantyPrice
                          )
                        );
                        if (
                          user.role === "admin" &&
                          p.buyPrice !== undefined
                        ) {
                          setCustomBuyPrice(String(p.buyPrice));
                        } else {
                          setCustomBuyPrice("");
                        }
                      }}
                      className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs hover:bg-[#1F1F1F]"
                    >
                      <span className="truncate font-semibold text-white">
                        <span className="mr-1.5 font-mono text-[#FFC20E]">#{p.code}</span>
                        {p.name}
                      </span>
                      <span className="shrink-0 font-bold text-[#FFC20E]">
                        {formatINR(p.noWarrantyPrice, sym)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className={`grid gap-3 ${selectedCatalogProduct && user.role !== "admin" ? "grid-cols-2" : "grid-cols-3"}`}>
              {(!selectedCatalogProduct || user.role === "admin") && (
                <div className="space-y-1.5">
                  <Label htmlFor="customBuyPrice">Buy Price ({sym})</Label>
                  <Input
                    id="customBuyPrice"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Optional"
                    disabled={Boolean(selectedCatalogProduct)}
                    value={customBuyPrice}
                    onChange={(e) => setCustomBuyPrice(e.target.value)}
                  />
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="customItemPrice">Sell Price ({sym})</Label>
                <Input
                  id="customItemPrice"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="150"
                  value={customPrice}
                  onChange={(e) => setCustomPrice(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="customItemQty">Qty</Label>
                <Input
                  id="customItemQty"
                  type="number"
                  min="1"
                  max="500"
                  value={customQty}
                  onChange={(e) => setCustomQty(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCustomWarranty(false)}
                className={
                  !customWarranty
                    ? "h-10 rounded-md border border-[#FFC20E] bg-[#FFC20E] text-xs font-extrabold text-[#0B0B0B]"
                    : "h-10 rounded-md border border-[#2A2A2A] bg-[#1F1F1F] text-xs font-medium text-white"
                }
              >
                No Warranty
              </button>
              <button
                type="button"
                onClick={() => setCustomWarranty(true)}
                className={
                  customWarranty
                    ? "h-10 rounded-md border border-[#FFC20E] bg-[#FFC20E] text-xs font-extrabold text-[#0B0B0B]"
                    : "h-10 rounded-md border border-[#2A2A2A] bg-[#1F1F1F] text-xs font-medium text-white"
                }
              >
                With Warranty
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="customCustName">Customer Name (Optional)</Label>
                <Input
                  id="customCustName"
                  placeholder="Optional"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="customCustPhone">Phone (Optional)</Label>
                <Input
                  id="customCustPhone"
                  placeholder="Optional"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={addCustomToCart}
                disabled={submitting}
              >
                Add to Cart
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="bg-gradient-to-b from-[#FFD83A] to-[#FFC20E] font-extrabold text-[#0B0B0B]"
              >
                <CheckCircle2 className="mr-1.5 size-4" />
                {submitting ? "Saving..." : "Register Bill Now"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Ask Online vs Offline Payment Before Registering */}
      <Dialog
        open={Boolean(pendingPaymentLines)}
        onOpenChange={(open) => {
          if (!open && !submitting && !request.current) {
            setPendingPaymentLines(null);
            setAmountInput("");
          }
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Online or Offline Payment?</DialogTitle>
            <DialogDescription>
              Select how the customer is paying for this purchase before
              registering the bill.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="amount-received">Amount received ({sym})</Label>
            <div className="flex gap-2">
              <Input id="amount-received" inputMode="decimal" value={amountInput}
                onChange={(event) => setAmountInput(event.target.value)}
                placeholder={`Full payment · ${formatINR(paymentTotal, sym)}`}
                disabled={submitting || needsVerification} />
              <Button type="button" variant="outline" disabled={submitting || needsVerification || paymentTotal <= 0.01}
                onClick={() => setAmountInput((Math.ceil(paymentTotal * 50) / 100).toFixed(2))}>
                Pay half
              </Button>
            </div>
            <p className="text-xs text-[#A3A3A3]">{paymentInvalid
              ? "Enter a valid amount up to the bill total."
              : amountInput.trim() ? `Balance due: ${formatINR(Math.round((paymentTotal - Number(amountInput)) * 100) / 100, sym)}` : "Leave blank for full payment."}</p>
          </div>
          <div className="grid grid-cols-1 gap-2.5 py-2">
            <Button
              type="button"
              disabled={submitting || paymentInvalid}
              onClick={async () => {
                const lines = pendingPaymentLines;
                setPaymentMethod("cash");
                if (lines) await submitLines(lines, "cash");
              }}
              className="h-12 justify-between bg-gradient-to-b from-[#FFD83A] to-[#FFC20E] px-4 text-sm font-extrabold text-[#0B0B0B]"
            >
              <span>Offline (Cash)</span>
              <span>💵</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={submitting || paymentInvalid}
              onClick={async () => {
                const lines = pendingPaymentLines;
                setPaymentMethod("upi");
                if (lines) await submitLines(lines, "upi");
              }}
              className="h-12 justify-between border-[#FFC20E] px-4 text-sm font-bold text-white hover:bg-[#FFC20E]/15"
            >
              <span>Online (UPI / QR)</span>
              <span>📱</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={submitting || paymentInvalid}
              onClick={async () => {
                const lines = pendingPaymentLines;
                setPaymentMethod("card");
                if (lines) await submitLines(lines, "card");
              }}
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
