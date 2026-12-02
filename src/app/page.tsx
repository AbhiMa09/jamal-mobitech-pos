import { getDb } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/pos-server";
import { PosApp } from "@/components/pos/pos-app";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { mode } = await getDb();
  const user = await getSessionUser();
  const settings = await getStoreSettings();

  return (
    <PosApp
      initialUser={user}
      initialSettings={settings}
      dbMode={mode}
      persistent={mode !== "pglite-memory"}
    />
  );
}
