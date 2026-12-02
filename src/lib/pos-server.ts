import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { ProductDTO, StoreSettingsDTO, UserRole, roundCurrency } from "./pos-types";

export async function getStoreSettings(): Promise<StoreSettingsDTO> {
  const { db } = await getDb();
  const [row] = await db.select().from(schema.storeSettings).limit(1);
  if (!row) {
    return {
      storeName: "Jamal Mobitech POS",
      currencySymbol: "₹",
      noWarMultiplier: 2,
      warMultiplier: 3,
    };
  }
  return {
    storeName: row.storeName,
    currencySymbol: row.currencySymbol,
    noWarMultiplier: Number(row.noWarMultiplier) || 2,
    warMultiplier: Number(row.warMultiplier) || 3,
  };
}

export function serializeProduct(
  row: typeof schema.products.$inferSelect,
  settings: StoreSettingsDTO,
  role: UserRole
): ProductDTO {
  const buy = Number(row.buyPrice);
  const customNoWar =
    row.noWarrantyPrice !== null ? Number(row.noWarrantyPrice) : null;
  const customWar =
    row.warrantyPrice !== null ? Number(row.warrantyPrice) : null;

  const noWarrantyPrice =
    customNoWar ?? roundCurrency(buy * settings.noWarMultiplier);
  const warrantyPrice =
    customWar ?? roundCurrency(buy * settings.warMultiplier);

  const dto: ProductDTO = {
    id: row.id,
    code: row.code,
    name: row.name,
    category: row.category,
    buyPrice: buy,
    noWarrantyPrice,
    warrantyPrice,
    customNoWarrantyPrice: role === "admin" ? customNoWar : null,
    customWarrantyPrice: role === "admin" ? customWar : null,
    stock: row.stock,
    minStock: row.minStock,
    isActive: row.isActive,
  };

  return dto;
}

export async function requireAdminProductById(id: number) {
  const { db } = await getDb();
  const [row] = await db
    .select()
    .from(schema.products)
    .where(eq(schema.products.id, id))
    .limit(1);
  return row ?? null;
}
