export type UserRole = "admin" | "executive";

export interface AuthUser {
  id: number;
  username: string;
  displayName: string;
  role: UserRole;
}

export interface StoreSettingsDTO {
  storeName: string;
  currencySymbol: string;
  noWarMultiplier: number;
  warMultiplier: number;
}

export interface ProductDTO {
  id: number;
  code: string;
  name: string;
  category: string;
  buyPrice?: number; // Only included for admin
  noWarrantyPrice: number;
  warrantyPrice: number;
  customNoWarrantyPrice: number | null;
  customWarrantyPrice: number | null;
  stock: number;
  minStock: number;
  isActive: boolean;
}

export interface BillItemDTO {
  id: number;
  productId: number | null;
  code: string;
  name: string;
  category: string;
  quantity: number;
  warranty: boolean;
  unitBuy?: number; // Only included for admin
  unitSell: number;
  lineTotal: number;
  lineProfit?: number; // Only included for admin
  costPending?: boolean;
}

export interface BillDTO {
  id: number;
  billNo: number;
  staffName: string;
  customerName: string | null;
  customerPhone: string | null;
  paymentMethod: string;
  subtotal: number;
  discount: number;
  totalSale: number;
  amountReceived?: number;
  balanceDue?: number;
  settledPayment?: { amount: number; method: string };
  costPending?: boolean;
  totalCost?: number; // Only included for admin
  totalProfit?: number; // Only included for admin
  notes: string | null;
  status: string;
  createdAt: string;
  items: BillItemDTO[];
}

export interface AnalyticsSummaryDTO {
  totalRevenue: number;
  totalProfit: number;
  pendingCostBills?: number;
  totalBills: number;
  totalUnits: number;
  lowStockCount: number;
  itemBreakdown: Array<{
    code: string;
    name: string;
    category: string;
    qty: number;
    revenue: number;
    profit: number;
  }>;
  paymentBreakdown: Array<{
    method: string;
    bills: number;
    revenue: number;
  }>;
}

export interface StaffUserDTO {
  id: number;
  username: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface MonthlyExpenseDTO {
  id: number;
  monthKey: string;
  category: string;
  label: string;
  amount: number;
  status: "due" | "paid";
  notes: string | null;
  updatedAt: string;
}

export interface CustomerDueDTO {
  id: number;
  customerName: string;
  customerPhone: string | null;
  itemName: string;
  buyPrice: number;
  sellPrice: number;
  profit: number;
  dueDate: string;
  status: "pending" | "paid";
  paidAt: string | null;
  notes: string | null;
}

export function roundCurrency(n: number): number {
  return Math.round(n * 100) / 100;
}

export function formatINR(amount: number, symbol = "₹"): string {
  const formatted = Number.isInteger(amount)
    ? amount.toLocaleString("en-IN")
    : amount.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
  return `${symbol}${formatted}`;
}
