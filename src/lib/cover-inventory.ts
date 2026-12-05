import rawInventory from "@/data/coverInventory.json";

export interface CoverModelItem {
  model: string;
  qty: number;
  combined: string[];
}

export interface RackEntry {
  rack_id: string;
  line: number;
  position: number;
  cutout_tag: string;
  cutout_desc: string;
  col_span?: 1 | 2;
  items: CoverModelItem[];
}

export interface ModelLocation {
  rack_id: string;
  line: number;
  position: number;
  cutout_tag: string;
  label_on_cover: string;
  qty: number;
}

export interface ModelLookupEntry {
  display_name: string;
  locations: ModelLocation[];
}

export interface CutoutRackSummary {
  rack_id: string;
  line: number;
  position: number;
  total_units: number;
  models: CoverModelItem[];
}

export interface CutoutGroup {
  description: string;
  racks: CutoutRackSummary[];
}

export interface CoverInventorySchema {
  store: string;
  total_lines: number;
  total_racks: number;
  visual_cutout_lookup: Record<string, CutoutGroup>;
  model_lookup: Record<string, ModelLookupEntry>;
  racks: RackEntry[];
}

export interface ModelSearchResult {
  key: string;
  displayName: string;
  rackId: string;
  line: number;
  position: number;
  cutoutTag: string;
  cutoutDesc: string;
  labelOnCover: string;
  compatibleModels: string[];
  qty: number;
}

export const COVER_INVENTORY_STORAGE_KEY = "jm_cover_inventory_v1";

export function getDefaultCoverInventory(): CoverInventorySchema {
  return structuredClone(rawInventory) as CoverInventorySchema;
}

export function loadCoverInventoryFromStorage(): CoverInventorySchema {
  const base = getDefaultCoverInventory();
  if (typeof window === "undefined") return base;
  try {
    const saved = window.localStorage.getItem(COVER_INVENTORY_STORAGE_KEY);
    if (!saved) return base;
    const parsed = JSON.parse(saved) as CoverInventorySchema;
    if (!parsed || !Array.isArray(parsed.racks) || parsed.racks.length === 0) {
      return base;
    }
    return rebuildLookups(parsed);
  } catch {
    return base;
  }
}

export function saveCoverInventoryToStorage(schema: CoverInventorySchema): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      COVER_INVENTORY_STORAGE_KEY,
      JSON.stringify(schema)
    );
  } catch {
    // ignore storage quota errors
  }
}

export function rebuildLookups(
  schema: CoverInventorySchema
): CoverInventorySchema {
  const modelLookup: Record<string, ModelLookupEntry> = {};
  const cutoutLookup: Record<string, CutoutGroup> = {};

  for (const [tag, group] of Object.entries(schema.visual_cutout_lookup)) {
    cutoutLookup[tag] = {
      description: group.description,
      racks: [],
    };
  }

  for (const rack of schema.racks) {
    if (!cutoutLookup[rack.cutout_tag]) {
      cutoutLookup[rack.cutout_tag] = {
        description: rack.cutout_desc,
        racks: [],
      };
    }
    const totalUnits = rack.items.reduce((sum, item) => sum + item.qty, 0);
    cutoutLookup[rack.cutout_tag].racks.push({
      rack_id: rack.rack_id,
      line: rack.line,
      position: rack.position,
      total_units: totalUnits,
      models: rack.items,
    });

    for (const item of rack.items) {
      const loc: ModelLocation = {
        rack_id: rack.rack_id,
        line: rack.line,
        position: rack.position,
        cutout_tag: rack.cutout_tag,
        label_on_cover: item.model,
        qty: item.qty,
      };
      const names = [item.model, ...(item.combined || [])];
      for (const rawName of names) {
        const clean = rawName.trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (!modelLookup[key]) {
          modelLookup[key] = { display_name: clean, locations: [] };
        }
        modelLookup[key].locations.push(loc);
      }
    }
  }

  return {
    ...schema,
    visual_cutout_lookup: cutoutLookup,
    model_lookup: modelLookup,
  };
}

export function adjustRackItemQty(
  schema: CoverInventorySchema,
  rackId: string,
  modelLabel: string,
  delta: number
): CoverInventorySchema {
  const nextRacks = schema.racks.map((rack) => {
    if (rack.rack_id !== rackId) return rack;
    return {
      ...rack,
      items: rack.items.map((item) => {
        if (item.model !== modelLabel) return item;
        return {
          ...item,
          qty: Math.max(0, item.qty + delta),
        };
      }),
    };
  });
  return rebuildLookups({ ...schema, racks: nextRacks });
}

export function addModelToRack(
  schema: CoverInventorySchema,
  rackId: string,
  modelLabel: string,
  qty: number,
  combined: string[] = []
): CoverInventorySchema {
  const cleanLabel = modelLabel.trim();
  if (!cleanLabel) return schema;
  const nextRacks = schema.racks.map((rack) => {
    if (rack.rack_id !== rackId) return rack;
    const existing = rack.items.find(
      (i) => i.model.toLowerCase() === cleanLabel.toLowerCase()
    );
    if (existing) {
      return {
        ...rack,
        items: rack.items.map((i) =>
          i.model.toLowerCase() === cleanLabel.toLowerCase()
            ? { ...i, qty: i.qty + Math.max(1, qty) }
            : i
        ),
      };
    }
    return {
      ...rack,
      items: [
        ...rack.items,
        { model: cleanLabel, qty: Math.max(1, qty), combined },
      ],
    };
  });
  return rebuildLookups({ ...schema, racks: nextRacks });
}

export function searchCoverModels(
  schema: CoverInventorySchema,
  rawQuery: string
): ModelSearchResult[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);

  const seen = new Set<string>();
  const results: Array<ModelSearchResult & { score: number }> = [];

  for (const rack of schema.racks) {
    for (const item of rack.items) {
      const searchable = [
        item.model,
        ...(item.combined || []),
        rack.rack_id,
        rack.cutout_desc,
      ]
        .join(" ")
        .toLowerCase();

      const matchesAll = tokens.every((t) => searchable.includes(t));
      if (!matchesAll) continue;

      const dedupeKey = `${rack.rack_id}::${item.model}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const lowerModel = item.model.toLowerCase();
      const lowerCombined = (item.combined || []).map((c) => c.toLowerCase());
      let score = 10;
      if (lowerModel === q || lowerCombined.includes(q)) score = 100;
      else if (lowerModel.startsWith(q)) score = 80;
      else if (lowerCombined.some((c) => c.startsWith(q))) score = 70;
      else if (lowerModel.includes(q)) score = 50;

      results.push({
        key: dedupeKey,
        displayName: item.model,
        rackId: rack.rack_id,
        line: rack.line,
        position: rack.position,
        cutoutTag: rack.cutout_tag,
        cutoutDesc:
          schema.visual_cutout_lookup[rack.cutout_tag]?.description ||
          rack.cutout_desc,
        labelOnCover: item.model,
        compatibleModels: item.combined || [],
        qty: item.qty,
        score,
      });
    }
  }

  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.qty !== a.qty) return b.qty - a.qty;
    return a.rackId.localeCompare(b.rackId);
  });

  return results.slice(0, 40);
}

export function exportInventoryToCsv(schema: CoverInventorySchema): string {
  const esc = (val: string | number) => {
    const s = String(val);
    return s.includes(",") || s.includes('"') || s.includes("\n")
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };
  const rows = [
    "Rack_ID,Line,Position,Visual_Cutout_Tag,Cutout_Description,Primary_Model_Label,Compatible_Models_List,Stock_Count",
  ];
  for (const rack of schema.racks) {
    for (const item of rack.items) {
      const compat =
        item.combined && item.combined.length > 0
          ? item.combined.join("; ")
          : item.model;
      rows.push(
        [
          esc(rack.rack_id),
          rack.line,
          rack.position,
          esc(rack.cutout_tag),
          esc(rack.cutout_desc),
          esc(item.model),
          esc(compat),
          item.qty,
        ].join(",")
      );
    }
  }
  return rows.join("\n");
}

export function addRackBlock(
  schema: CoverInventorySchema,
  params: {
    rackId: string;
    cutoutTag: string;
    cutoutDesc?: string;
    colSpan?: 1 | 2;
    line?: number;
  }
): CoverInventorySchema {
  const cleanId = params.rackId.trim().toUpperCase();
  if (!cleanId || schema.racks.some((r) => r.rack_id.toUpperCase() === cleanId)) {
    return schema;
  }
  const lineNum = params.line ?? 4;
  const lineRacks = schema.racks.filter((r) => r.line === lineNum);
  const nextRack: RackEntry = {
    rack_id: cleanId,
    line: lineNum,
    position: lineRacks.length + 1,
    cutout_tag: params.cutoutTag,
    cutout_desc: params.cutoutDesc || params.cutoutTag,
    col_span: params.colSpan ?? 1,
    items: [],
  };
  const racks = [...schema.racks, nextRack];
  return {
    ...schema,
    total_racks: racks.length,
    racks,
  };
}

export function reorderRackBlocks(
  schema: CoverInventorySchema,
  fromRackId: string,
  toRackId: string
): CoverInventorySchema {
  if (fromRackId === toRackId) return schema;
  const racks = [...schema.racks];
  const fromIdx = racks.findIndex((r) => r.rack_id === fromRackId);
  const toIdx = racks.findIndex((r) => r.rack_id === toRackId);
  if (fromIdx < 0 || toIdx < 0) return schema;
  const [moved] = racks.splice(fromIdx, 1);
  racks.splice(toIdx, 0, moved);
  return { ...schema, racks };
}

export function toggleRackBlockSpan(
  schema: CoverInventorySchema,
  rackId: string
): CoverInventorySchema {
  return {
    ...schema,
    racks: schema.racks.map((r) =>
      r.rack_id === rackId ? { ...r, col_span: r.col_span === 2 ? 1 : 2 } : r
    ),
  };
}
