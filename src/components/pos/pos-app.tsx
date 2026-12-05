"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Boxes,
  Crown,
  Database,
  LogOut,
  ReceiptText,
  ScanLine,
  Settings,
  ShoppingBag,
  UserCheck,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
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
import { SalesLogs } from "./sales-logs";
import { StaffSettings } from "./staff-settings";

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
      <header className="sticky top-0 z-50 border-b-2 border-[#1A73E8] bg-[#F8F9FA] text-[#1F1F1F] shadow-md">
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
              <rect x="6" y="2" width="20" height="28" rx="4" stroke="#1A73E8" strokeWidth="2.2" />
              <line x1="12" y1="26" x2="20" y2="26" stroke="#1A73E8" strokeWidth="2" strokeLinecap="round" />
              <circle cx="16" cy="14" r="5" stroke="#FFFFFF" strokeWidth="1.8" strokeDasharray="2.5 1.8" />
              <path d="M12.5 17V11.5L16 14.5L19.5 11.5V17" stroke="#1A73E8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <h1 className="truncate text-base font-extrabold tracking-wider uppercase sm:text-lg">
              <span className="text-[#1F1F1F]">MOBI</span>
              <span className="text-[#1A73E8]">TECH</span>
            </h1>
          </div>

          {user && (
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <Badge
                className={
                  user.role === "admin"
                    ? "bg-[#1A73E8] px-2 py-0.5 text-xs font-bold text-[#F8F9FA] hover:bg-[#1A73E8]"
                    : "border border-[#DADCE0] bg-[#F1F3F4] px-2 py-0.5 text-xs text-[#1F1F1F] hover:bg-[#F1F3F4]"
                }
              >
                {user.role === "admin" ? (
                  <Crown className="mr-1 size-3" />
                ) : (
                  <UserCheck className="mr-1 size-3 text-[#1A73E8]" />
                )}
                {user.displayName}
              </Badge>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                aria-label="Logout"
                className="h-8 rounded-lg border border-[#DADCE0] bg-[#F1F3F4] px-2.5 text-xs text-[#1F1F1F] hover:bg-[#DADCE0] sm:h-9 sm:px-3"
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
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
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
            <div className="flex items-center justify-start overflow-x-auto no-scrollbar">
              <TabsList className="pos-tabs-list inline-flex h-auto w-auto max-w-full items-center gap-1.5 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-1.5 shadow-sm">
                <TabsTrigger
                  value="billing"
                  className="shrink-0 gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-[#5F6368] transition-all hover:bg-[#F1F3F4] hover:text-white data-active:bg-[#1A73E8] data-active:text-[#F8F9FA] data-active:font-bold data-active:shadow-sm data-[state=active]:bg-[#1A73E8] data-[state=active]:text-[#F8F9FA] sm:text-sm"
                >
                  <ShoppingBag className="size-4 shrink-0" />
                  <span className="lg:hidden">Billing</span>
                  <span className="hidden lg:inline">Billing Counter</span>
                </TabsTrigger>
                {user.role === "admin" && (
                  <>
                    <TabsTrigger
                      value="admin"
                      className="shrink-0 gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-[#5F6368] transition-all hover:bg-[#F1F3F4] hover:text-white data-active:bg-[#1A73E8] data-active:text-[#F8F9FA] data-active:font-bold data-active:shadow-sm data-[state=active]:bg-[#1A73E8] data-[state=active]:text-[#F8F9FA] sm:text-sm"
                    >
                      <BarChart3 className="size-4 shrink-0" />
                      <span className="lg:hidden">Stats</span>
                      <span className="hidden lg:inline">Admin Dashboard</span>
                    </TabsTrigger>
                    <TabsTrigger
                      value="stock"
                      className="shrink-0 gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-[#5F6368] transition-all hover:bg-[#F1F3F4] hover:text-white data-active:bg-[#1A73E8] data-active:text-[#F8F9FA] data-active:font-bold data-active:shadow-sm data-[state=active]:bg-[#1A73E8] data-[state=active]:text-[#F8F9FA] sm:text-sm"
                    >
                      <Boxes className="size-4 shrink-0" />
                      <span className="lg:hidden">Stock</span>
                      <span className="hidden lg:inline">Manage Inventory</span>
                    </TabsTrigger>
                    <TabsTrigger
                      value="logs"
                      className="shrink-0 gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-[#5F6368] transition-all hover:bg-[#F1F3F4] hover:text-white data-active:bg-[#1A73E8] data-active:text-[#F8F9FA] data-active:font-bold data-active:shadow-sm data-[state=active]:bg-[#1A73E8] data-[state=active]:text-[#F8F9FA] sm:text-sm"
                    >
                      <ReceiptText className="size-4 shrink-0" />
                      <span className="lg:hidden">Logs</span>
                      <span className="hidden lg:inline">Sales &amp; Profit Logs</span>
                    </TabsTrigger>
                    <TabsTrigger
                      value="settings"
                      className="shrink-0 gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-[#5F6368] transition-all hover:bg-[#F1F3F4] hover:text-white data-active:bg-[#1A73E8] data-active:text-[#F8F9FA] data-active:font-bold data-active:shadow-sm data-[state=active]:bg-[#1A73E8] data-[state=active]:text-[#F8F9FA] sm:text-sm"
                    >
                      <Settings className="size-4 shrink-0" />
                      <span className="lg:hidden">Settings</span>
                      <span className="hidden lg:inline">Staff &amp; Settings</span>
                    </TabsTrigger>
                  </>
                )}
                <TabsTrigger
                  value="covers"
                  className="shrink-0 gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-[#5F6368] transition-all hover:bg-[#F1F3F4] hover:text-white data-active:bg-[#1A73E8] data-active:text-[#F8F9FA] data-active:font-bold data-active:shadow-sm data-[state=active]:bg-[#1A73E8] data-[state=active]:text-[#F8F9FA] sm:text-sm"
                >
                  <ScanLine className="size-4 shrink-0" />
                  <span className="lg:hidden">Covers</span>
                  <span className="hidden lg:inline">Cover Locator</span>
                </TabsTrigger>
                <TabsTrigger
                  value="dues"
                  className="shrink-0 gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-[#5F6368] transition-all hover:bg-[#F1F3F4] hover:text-white data-active:bg-[#1A73E8] data-active:text-[#F8F9FA] data-active:font-bold data-active:shadow-sm data-[state=active]:bg-[#1A73E8] data-[state=active]:text-[#F8F9FA] sm:text-sm"
                >
                  <Wallet className="size-4 shrink-0" />
                  <span className="lg:hidden">Due</span>
                  <span className="hidden lg:inline">{user.role === "admin" ? "Due & Expenses" : "Customer Dues"}</span>
                </TabsTrigger>
              </TabsList>
            </div>

            {loadingData && products.length === 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <Skeleton key={idx} className="h-44 w-full rounded-xl" />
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
