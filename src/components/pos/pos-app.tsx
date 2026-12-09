"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Boxes,
  Crown,
  Database,
  LogOut,
  MoreHorizontal,
  PackagePlus,
  ReceiptText,
  ScanLine,
  Settings,
  ShieldCheck,
  ShoppingBag,
  UserCheck,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AnalyticsSummaryDTO,
  AuthUser,
  BillDTO,
  ProductDTO,
  StaffUserDTO,
  StoreSettingsDTO,
} from "@/lib/pos-types";
import { AdminDashboard } from "./admin-dashboard";
import { BillingCounter, QueuedCoverItem } from "./billing-counter";
import { CoverLocator } from "./cover-locator";
import { DueManager } from "./due-manager";
import { InventoryManager } from "./inventory-manager";
import { LoginScreen } from "./login-screen";
import { RestockManager } from "./restock-manager";
import { SalesLogs } from "./sales-logs";
import { StaffSettings } from "./staff-settings";
import { TemperedGlassLocator } from "./tempered-glass-locator";

interface PosAppProps {
  initialUser: AuthUser | null;
  initialSettings: StoreSettingsDTO;
  dbMode: string;
  persistent: boolean;
}

export function PosApp({
  initialUser,
  initialSettings,
  dbMode,
  persistent,
}: PosAppProps) {
  const [user, setUser] = useState<AuthUser | null>(initialUser);
  const [settings, setSettings] = useState<StoreSettingsDTO>(initialSettings);
  const [activeTab, setActiveTab] = useState("billing");

  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [bills, setBills] = useState<BillDTO[]>([]);
  const [summary, setSummary] = useState<AnalyticsSummaryDTO | null>(null);
  const [staffUsers, setStaffUsers] = useState<StaffUserDTO[]>([]);
  const [range, setRange] = useState("today");
  const [loadingData, setLoadingData] = useState(false);
  const [queuedCover, setQueuedCover] = useState<QueuedCoverItem | null>(null);

  const loadProducts = useCallback(async () => {
    const res = await fetch("/api/products");
    if (res.ok) {
      const data = await res.json();
      setProducts(data.products || []);
    }
  }, []);

  const loadAdminData = useCallback(async (selectedRange: string) => {
    const [billsRes, usersRes] = await Promise.all([
      fetch(`/api/bills?range=${encodeURIComponent(selectedRange)}`),
      fetch("/api/users"),
    ]);
    if (billsRes.ok) {
      const data = await billsRes.json();
      setBills(data.bills || []);
      setSummary(data.summary || null);
    }
    if (usersRes.ok) {
      const data = await usersRes.json();
      setStaffUsers(data.users || []);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    try {
      await Promise.all([
        loadProducts(),
        user.role === "admin" ? loadAdminData(range) : Promise.resolve(),
      ]);
    } catch {
      toast.error("Failed to sync data with SQL backend.");
    } finally {
      setLoadingData(false);
    }
  }, [user, range, loadProducts, loadAdminData]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const cacheKey = `jm_pos_products_${user.role}`;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached) as ProductDTO[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setProducts(parsed);
          }
        }
      } catch {
        // ignore cache parse errors
      }
    });

    (async () => {
      try {
        const requests: Promise<Response>[] = [fetch("/api/products")];
        if (user.role === "admin") {
          requests.push(
            fetch(`/api/bills?range=${encodeURIComponent(range)}`),
            fetch("/api/users")
          );
        }
        const [productsRes, billsRes, usersRes] = await Promise.all(requests);

        if (productsRes?.ok && !cancelled) {
          const pData = await productsRes.json();
          const list: ProductDTO[] = pData.products || [];
          setProducts(list);
          try {
            localStorage.setItem(cacheKey, JSON.stringify(list));
          } catch {
            // ignore storage quota errors
          }
        }
        if (billsRes?.ok && !cancelled) {
          const bData = await billsRes.json();
          setBills(bData.bills || []);
          setSummary(bData.summary || null);
        }
        if (usersRes?.ok && !cancelled) {
          const uData = await usersRes.json();
          setStaffUsers(uData.users || []);
        }
      } catch {
        if (!cancelled) {
          toast.error("Failed to sync data with SQL backend.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, range]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setProducts([]);
    setBills([]);
    setSummary(null);
    setStaffUsers([]);
    setActiveTab("billing");
    toast.info("Signed out.");
  }

  return (
    <div className="flex min-h-screen flex-col">
      {/* Sticky Header */}
      <header className="sticky top-0 z-50 border-b-2 border-[#FFC20E] bg-[#0B0B0B] text-white shadow-none">
        <div className="mx-auto flex h-13 max-w-7xl items-center justify-between gap-2 px-3 sm:h-14 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            {/* Mobitech Phone + Gear + M Logo Mark */}
            <svg
              width="28"
              height="28"
              viewBox="0 0 32 32"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="size-7 shrink-0"
              aria-hidden="true"
            >
              <rect x="6" y="2" width="20" height="28" rx="4" stroke="#FFC20E" strokeWidth="2.2" />
              <line x1="12" y1="26" x2="20" y2="26" stroke="#FFC20E" strokeWidth="2" strokeLinecap="round" />
              <circle cx="16" cy="14" r="5" stroke="#151515" strokeWidth="1.8" strokeDasharray="2.5 1.8" />
              <path d="M12.5 17V11.5L16 14.5L19.5 11.5V17" stroke="#FFC20E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <h1 className="truncate text-base font-extrabold tracking-wider uppercase sm:text-lg">
              <span className="text-white">MOBI</span>
              <span className="text-[#FFC20E]">TECH</span>
            </h1>
          </div>

          {user && (
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {activeTab !== "billing" && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setActiveTab("billing")}
                  className="h-8 gap-1.5 rounded-md bg-[#FFC20E] px-2.5 text-xs font-bold text-[#0B0B0B] hover:bg-[#FFD83A]"
                >
                  <ShoppingBag className="size-3.5" />
                  Billing
                </Button>
              )}
              <Badge
                className={
                  user.role === "admin"
                    ? "bg-[#FFC20E] px-2 py-0.5 text-xs font-bold text-[#0B0B0B] hover:bg-[#FFC20E]"
                    : "border border-[#2A2A2A] bg-[#1F1F1F] px-2 py-0.5 text-xs text-white hover:bg-[#1F1F1F]"
                }
              >
                {user.role === "admin" ? (
                  <Crown className="mr-1 size-3" />
                ) : (
                  <UserCheck className="mr-1 size-3 text-[#FFC20E]" />
                )}
                {user.displayName}
              </Badge>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                aria-label="Logout"
                className="h-8 rounded-md border border-[#2A2A2A] bg-[#1F1F1F] px-2.5 text-xs text-white hover:bg-[#2A2A2A] sm:h-9 sm:px-3"
                onClick={handleLogout}
              >
                <LogOut className="size-3.5 sm:mr-1" />
                <span className="hidden sm:inline">Logout</span>
              </Button>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      {!user ? (
        <LoginScreen
          storeName={settings.storeName}
          onSuccess={(loggedInUser, nextSettings) => {
            setUser(loggedInUser);
            setSettings(nextSettings);
            setActiveTab("billing");
          }}
        />
      ) : (
        <main className="mx-auto w-full max-w-7xl flex-1 bg-transparent px-3 py-3 sm:px-6 sm:py-6">
          {user.role === "admin" && !persistent && (
            <div className="mb-4 flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <Database className="size-4 shrink-0 text-amber-600" />
              <span>
                Running in temporary serverless memory ({dbMode}). Add{" "}
                <code className="font-mono font-semibold">DATABASE_URL</code>{" "}
                (Neon / Supabase / Vercel Postgres) in Vercel Environment
                Variables for persistent cloud SQL storage.
              </span>
            </div>
          )}

          <Tabs
            value={activeTab}
            onValueChange={(nextTab) => {
              setActiveTab(nextTab);
              if (
                user.role === "admin" &&
                (nextTab === "admin" || nextTab === "logs")
              ) {
                void loadAdminData(range);
              }
            }}
            className="space-y-3 sm:space-y-4"
          >
            <div className="flex items-center justify-start overflow-x-auto no-scrollbar sm:overflow-visible">
              <TabsList className="pos-tabs-list inline-flex h-auto w-max min-w-full flex-nowrap items-center justify-start gap-1 rounded-md border border-[#2A2A2A] bg-[#151515] p-1.5 shadow-none sm:w-full sm:flex-wrap">
                <TabsTrigger
                  value="billing"
                  className="shrink-0 gap-1.5 rounded-md px-3 py-2 text-xs font-semibold text-[#A3A3A3] transition-all hover:bg-[#1F1F1F] hover:text-white data-active:bg-[#FFC20E] data-active:text-[#0B0B0B] data-active:font-bold data-active:shadow-none data-[state=active]:bg-[#FFC20E] data-[state=active]:text-[#0B0B0B] sm:text-sm"
                >
                  <ShoppingBag className="size-4 shrink-0" />
                  <span>Billing</span>
                </TabsTrigger>
                {user.role === "admin" && (
                  <>
                    <TabsTrigger
                      value="admin"
                      className="shrink-0 gap-1.5 rounded-md px-3 py-2 text-xs font-semibold text-[#A3A3A3] transition-all hover:bg-[#1F1F1F] hover:text-white data-active:bg-[#FFC20E] data-active:text-[#0B0B0B] data-active:font-bold data-active:shadow-none data-[state=active]:bg-[#FFC20E] data-[state=active]:text-[#0B0B0B] sm:text-sm"
                    >
                      <BarChart3 className="size-4 shrink-0" />
                      <span className="lg:hidden">Stats</span>
                      <span className="hidden lg:inline">Dashboard</span>
                    </TabsTrigger>
                    <TabsTrigger
                      value="stock"
                      className="shrink-0 gap-1.5 rounded-md px-3 py-2 text-xs font-semibold text-[#A3A3A3] transition-all hover:bg-[#1F1F1F] hover:text-white data-active:bg-[#FFC20E] data-active:text-[#0B0B0B] data-active:font-bold data-active:shadow-none data-[state=active]:bg-[#FFC20E] data-[state=active]:text-[#0B0B0B] sm:text-sm"
                    >
                      <Boxes className="size-4 shrink-0" />
                      <span className="lg:hidden">Stock</span>
                      <span className="hidden lg:inline">Inventory</span>
                    </TabsTrigger>
                  </>
                )}
                <TabsTrigger
                  value="covers"
                  className="shrink-0 gap-1.5 rounded-md px-3 py-2 text-xs font-semibold text-[#A3A3A3] transition-all hover:bg-[#1F1F1F] hover:text-white data-active:bg-[#FFC20E] data-active:text-[#0B0B0B] data-active:font-bold data-active:shadow-none data-[state=active]:bg-[#FFC20E] data-[state=active]:text-[#0B0B0B] sm:text-sm"
                >
                  <ScanLine className="size-4 shrink-0" />
                  <span>Covers</span>
                </TabsTrigger>
                <TabsTrigger
                  value="glass"
                  className="shrink-0 gap-1.5 rounded-md px-3 py-2 text-xs font-semibold text-[#A3A3A3] transition-all hover:bg-[#1F1F1F] hover:text-white data-active:bg-[#FFC20E] data-active:text-[#0B0B0B] data-active:font-bold data-active:shadow-none data-[state=active]:bg-[#FFC20E] data-[state=active]:text-[#0B0B0B] sm:text-sm"
                >
                  <ShieldCheck className="size-4 shrink-0" />
                  <span>Glass</span>
                </TabsTrigger>
                {user.role === "admin" ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-all sm:text-sm ${
                        ["restocks", "logs", "dues", "settings"].includes(
                          activeTab
                        )
                          ? "bg-[#FFC20E] font-bold text-[#0B0B0B]"
                          : "text-[#A3A3A3] hover:bg-[#1F1F1F] hover:text-white"
                      }`}
                    >
                      <MoreHorizontal className="size-4 shrink-0" />
                      <span>More</span>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="end"
                      className="min-w-44 border-[#2A2A2A] bg-[#151515] text-white"
                    >
                      <DropdownMenuItem
                        onClick={() => setActiveTab("restocks")}
                        className="cursor-pointer gap-2 text-xs font-semibold focus:bg-[#1F1F1F] focus:text-[#FFC20E]"
                      >
                        <PackagePlus className="size-4 text-[#FFC20E]" />
                        <span>Restocks</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => {
                          setActiveTab("logs");
                          void loadAdminData(range);
                        }}
                        className="cursor-pointer gap-2 text-xs font-semibold focus:bg-[#1F1F1F] focus:text-[#FFC20E]"
                      >
                        <ReceiptText className="size-4 text-[#FFC20E]" />
                        <span>Sales &amp; Profit Logs</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => setActiveTab("dues")}
                        className="cursor-pointer gap-2 text-xs font-semibold focus:bg-[#1F1F1F] focus:text-[#FFC20E]"
                      >
                        <Wallet className="size-4 text-[#FFC20E]" />
                        <span>Due &amp; Expenses</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => setActiveTab("settings")}
                        className="cursor-pointer gap-2 text-xs font-semibold focus:bg-[#1F1F1F] focus:text-[#FFC20E]"
                      >
                        <Settings className="size-4 text-[#FFC20E]" />
                        <span>Staff &amp; Settings</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <TabsTrigger
                    value="dues"
                    className="shrink-0 gap-1.5 rounded-md px-3 py-2 text-xs font-semibold text-[#A3A3A3] transition-all hover:bg-[#1F1F1F] hover:text-white data-active:bg-[#FFC20E] data-active:text-[#0B0B0B] data-active:font-bold data-active:shadow-none data-[state=active]:bg-[#FFC20E] data-[state=active]:text-[#0B0B0B] sm:text-sm"
                  >
                    <Wallet className="size-4 shrink-0" />
                    <span>Dues</span>
                  </TabsTrigger>
                )}
              </TabsList>
            </div>

            {loadingData && products.length === 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <Skeleton key={idx} className="h-44 w-full rounded-md" />
                ))}
              </div>
            ) : (
              <>
                <TabsContent value="billing" keepMounted>
                  <BillingCounter
                    user={user}
                    products={products}
                    settings={settings}
                    onBillCompleted={refreshAll}
                    queuedCover={queuedCover}
                    onQueuedCoverConsumed={() => setQueuedCover(null)}
                  />
                </TabsContent>

                <TabsContent value="covers">
                  <CoverLocator
                    onAddCoverToBill={({ model, rackId, price }) => {
                      setQueuedCover({
                        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        model,
                        rackId,
                        price,
                      });
                      setActiveTab("billing");
                    }}
                  />
                </TabsContent>

                <TabsContent value="glass">
                  <TemperedGlassLocator
                    onAddGlassToBill={({ model, boxLabel, price }) => {
                      setQueuedCover({
                        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        model: `${model} Tempered Glass`,
                        rackId: boxLabel,
                        price: price ?? 100,
                      });
                      setActiveTab("billing");
                    }}
                  />
                </TabsContent>

                <TabsContent value="dues">
                  <DueManager
                    settings={settings}
                    userRole={user.role}
                    onBillGenerated={refreshAll}
                  />
                </TabsContent>

                {user.role === "admin" && (
                  <>
                    <TabsContent value="admin">
                      <AdminDashboard
                        summary={summary}
                        settings={settings}
                        products={products}
                        range={range}
                        onRangeChange={(nextRange) => {
                          setRange(nextRange);
                        }}
                        onRefresh={refreshAll}
                      />
                    </TabsContent>
                    <TabsContent value="stock">
                      <InventoryManager
                        products={products}
                        settings={settings}
                        onRefresh={refreshAll}
                      />
                    </TabsContent>
                    <TabsContent value="restocks">
                      <RestockManager
                        products={products}
                        settings={settings}
                        onRefreshProducts={refreshAll}
                      />
                    </TabsContent>
                    <TabsContent value="logs">
                      <SalesLogs
                        bills={bills}
                        settings={settings}
                        onRefresh={refreshAll}
                      />
                    </TabsContent>
                    <TabsContent value="settings">
                      <StaffSettings
                        currentUser={user}
                        settings={settings}
                        staffUsers={staffUsers}
                        onRefresh={refreshAll}
                        onSettingsUpdated={setSettings}
                      />
                    </TabsContent>
                  </>
                )}
              </>
            )}
          </Tabs>
        </main>
      )}
    </div>
  );
}
