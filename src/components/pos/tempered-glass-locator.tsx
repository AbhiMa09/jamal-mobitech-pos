"use client";

import { useMemo, useState } from "react";
import { Layers, MapPin, Search, ShieldCheck, ShoppingBag, X } from "lucide-react";
import rawBoxes from "@/data/screenGuardInventory.json";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export interface ScreenGuardBox {
  shelf: string;
  column: number;
  position: string;
  boxCode: string;
  models: string[];
}

const SHELVES = ["Top Shelf", "Middle Shelf", "Bottom Shelf", "UV Curved Shelf"] as const;

const BRAND_ALIASES: [RegExp, string][] = [
  [/\bsamsung\b/g, "sam"],
  [/\bsam\b/g, "samsung"],
  [/\biphone\b/g, "ip"],
  [/\bip\b/g, "iphone"],
  [/\bvivo\b/g, "vo"],
  [/\bvo\b/g, "vivo"],
  [/\boppo\b/g, "op"],
  [/\bop\b/g, "oppo"],
  [/\boneplus\b/g, "1+"],
  [/\b1\+\b/g, "oneplus"],
  [/\bredmi\b/g, "rm"],
  [/\brm\b/g, "redmi"],
  [/\brealme\b/g, "r-me"],
  [/\br-me\b/g, "realme"],
];

function expandSearchText(text: string): string {
  const lower = text.toLowerCase();
  const extras: string[] = [lower];
  for (const [pattern, replacement] of BRAND_ALIASES) {
    if (pattern.test(lower)) {
      extras.push(lower.replace(pattern, replacement));
    }
  }
  return extras.join(" ");
}

interface TemperedGlassLocatorProps {
  onAddGlassToBill: (item: {
    model: string;
    boxLabel: string;
    price?: number;
  }) => void;
}

export function TemperedGlassLocator({
  onAddGlassToBill,
}: TemperedGlassLocatorProps) {
  const boxes = rawBoxes as ScreenGuardBox[];
  const [query, setQuery] = useState("");
  const [shelfFilter, setShelfFilter] = useState<string>("All");
  const [activeBox, setActiveBox] = useState<ScreenGuardBox | null>(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const tokens = q.split(/\s+/).filter(Boolean);
    const results: {
      box: ScreenGuardBox;
      matchedModels: string[];
      score: number;
    }[] = [];

    for (const box of boxes) {
      if (shelfFilter !== "All" && box.shelf !== shelfFilter) continue;
      const boxHaystack = expandSearchText(
        `${box.boxCode} ${box.shelf} col ${box.column} ${box.position}`
      );
      const matchedModels = box.models.filter((m) => {
        const mh = expandSearchText(m);
        return tokens.every((t) => mh.includes(t) || boxHaystack.includes(t));
      });
      const boxMatches = tokens.every((t) => boxHaystack.includes(t));
      if (matchedModels.length > 0 || boxMatches) {
        const exact = box.models.some((m) => m.toLowerCase() === q);
        const starts = box.models.some((m) => m.toLowerCase().startsWith(q));
        results.push({
          box,
          matchedModels:
            matchedModels.length > 0 ? matchedModels : box.models.slice(0, 6),
          score: exact ? 100 : starts ? 80 : matchedModels.length > 0 ? 50 : 25,
        });
      }
    }

    results.sort((a, b) => b.score - a.score);
    return results.slice(0, 30);
  }, [boxes, query, shelfFilter]);

  const highlightedKeys = useMemo(() => {
    const s = new Set<string>();
    for (const m of matches) {
      s.add(`${m.box.shelf}|${m.box.column}|${m.box.position}|${m.box.boxCode}`);
    }
    return s;
  }, [matches]);

  const boxKey = (b: ScreenGuardBox) =>
    `${b.shelf}|${b.column}|${b.position}|${b.boxCode}`;

  const totalModelsCount = useMemo(
    () => boxes.reduce((sum, b) => sum + b.models.length, 0),
    [boxes]
  );

  return (
    <div className="space-y-4">
      {/* Search Header Card */}
      <Card className="border-[#2A2A2A] bg-[#151515] shadow-none">
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-[#FFC20E]" />
              <div>
                <h2 className="text-base font-extrabold text-white">
                  Tempered Glass &amp; Screen Guard Locator
                </h2>
                <p className="text-xs text-[#A3A3A3]">
                  Dedicated search across {boxes.length} shelf boxes &amp;{" "}
                  {totalModelsCount} compatible models
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(["All", ...SHELVES] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setShelfFilter(s)}
                  className={`h-8 rounded-md border px-2.5 text-xs font-semibold transition-colors ${
                    shelfFilter === s
                      ? "border-[#FFC20E] bg-[#FFC20E] text-[#0B0B0B]"
                      : "border-[#2A2A2A] bg-[#0B0B0B] text-[#A3A3A3] hover:text-white"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#A3A3A3]" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search glass model or box code (e.g. S24 Ultra, iPhone 16, Reno 14, A15, Nothing 2a)..."
              className="h-11 border-[#2A2A2A] bg-[#0B0B0B] pl-9 pr-9 text-sm text-white"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute top-1/2 right-3 -translate-y-1/2 text-[#A3A3A3] hover:text-white"
                aria-label="Clear search"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Instant Search Results */}
      {query.trim() && (
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#FFC20E]">
            {matches.length} Matching Glass Box{matches.length === 1 ? "" : "es"}
          </p>
          {matches.length === 0 ? (
            <Card className="border-[#2A2A2A] bg-[#151515] shadow-none">
              <CardContent className="p-6 text-center text-xs text-[#A3A3A3]">
                No tempered glass box matched &ldquo;{query}&rdquo;. Try a shorter model code (e.g. A15, S24, Reno 13, Y21).
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {matches.map(({ box, matchedModels }) => (
                <Card
                  key={boxKey(box)}
                  className="border-[#FFC20E]/50 bg-[#151515] shadow-none"
                >
                  <CardContent className="space-y-2.5 p-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge className="rounded-md bg-[#FFC20E] px-2 py-0.5 text-[11px] font-extrabold text-[#0B0B0B]">
                            <MapPin className="mr-1 size-3" />
                            {box.shelf} · Col {box.column} · {box.position}
                          </Badge>
                        </div>
                        <p className="text-sm font-extrabold text-white">
                          Box: {box.boxCode}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() =>
                          onAddGlassToBill({
                            model: matchedModels[0] || box.boxCode,
                            boxLabel: `${box.shelf} Col ${box.column} (${box.position})`,
                            price: box.shelf === "UV Curved Shelf" ? 350 : 100,
                          })
                        }
                        className="h-8 bg-[#FFC20E] text-xs font-bold text-[#0B0B0B] hover:bg-[#FFD83A]"
                      >
                        <ShoppingBag className="mr-1 size-3.5" />
                        {box.shelf === "UV Curved Shelf" ? "Bill ₹350" : "Bill ₹100"}
                      </Button>
                    </div>
                    <p className="text-xs text-[#A3A3A3]">
                      <span className="font-semibold text-white">Matches:</span>{" "}
                      {matchedModels.slice(0, 8).join(", ")}
                      {matchedModels.length > 8
                        ? ` +${matchedModels.length - 8} more`
                        : ""}
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveBox(box)}
                      className="text-[11px] font-semibold text-[#FFC20E] hover:underline"
                    >
                      View all {box.models.length} compatible models →
                    </button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3-Shelf x 8-Column Visual Shelf Grid */}
      <Card className="border-[#2A2A2A] bg-[#151515] shadow-none">
        <CardContent className="space-y-5 p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="size-4 text-[#FFC20E]" />
              <h3 className="text-sm font-extrabold text-white">
                Screen Guard Shelf Wall ({SHELVES.length} Shelves × 8 Columns)
              </h3>
            </div>
            <span className="text-xs text-[#A3A3A3]">
              Tap any box to view compatible models
            </span>
          </div>

          {SHELVES.filter(
            (s) => shelfFilter === "All" || shelfFilter === s
          ).map((shelfName) => {
            const shelfBoxes = boxes.filter((b) => b.shelf === shelfName);
            return (
              <div key={shelfName} className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#FFC20E]">
                  {shelfName} ({shelfBoxes.length} Boxes)
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((col) => {
                    const colBoxes = shelfBoxes.filter((b) => b.column === col);
                    return (
                      <div
                        key={col}
                        className="flex flex-col gap-1.5 rounded-md border border-[#2A2A2A] bg-[#0B0B0B] p-1.5"
                      >
                        <span className="px-1 text-[10px] font-bold uppercase text-[#A3A3A3]">
                          Col {col}
                        </span>
                        {colBoxes.length === 0 ? (
                          <div className="flex min-h-14 items-center justify-center rounded-md border border-dashed border-[#2A2A2A] text-[10px] text-[#52525B]">
                            Empty
                          </div>
                        ) : (
                          colBoxes.map((b) => {
                            const isHit = highlightedKeys.has(boxKey(b));
                            return (
                              <button
                                key={boxKey(b)}
                                type="button"
                                onClick={() => setActiveBox(b)}
                                className={`flex flex-col items-start gap-0.5 rounded-md border p-2 text-left transition-colors ${
                                  isHit
                                    ? "border-2 border-[#FFC20E] bg-[#FFC20E]/15"
                                    : "border-[#2A2A2A] bg-[#151515] hover:border-[#FFC20E]/60"
                                }`}
                              >
                                <span className="text-[10px] font-bold uppercase text-[#FFC20E]">
                                  {b.position}
                                </span>
                                <span className="text-[11px] font-bold leading-snug text-white">
                                  {b.boxCode}
                                </span>
                                <span className="text-[10px] text-[#A3A3A3]">
                                  {b.models.length} {b.models.length === 1 ? "model" : "models"}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Box Detail Dialog */}
      <Dialog
        open={activeBox !== null}
        onOpenChange={(open) => {
          if (!open) setActiveBox(null);
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto border-[#2A2A2A] bg-[#151515] text-white">
          {activeBox && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base font-extrabold text-white">
                  {activeBox.boxCode}
                </DialogTitle>
                <DialogDescription className="text-xs text-[#FFC20E]">
                  {activeBox.shelf} · Column {activeBox.column} ·{" "}
                  {activeBox.position} ({activeBox.models.length} compatible
                  models)
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-wrap gap-1.5 pt-2">
                {activeBox.models.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      onAddGlassToBill({
                        model: m,
                        boxLabel: `${activeBox.shelf} Col ${activeBox.column} (${activeBox.position})`,
                        price: activeBox.shelf === "UV Curved Shelf" ? 350 : 100,
                      });
                      setActiveBox(null);
                    }}
                    className="rounded-md border border-[#2A2A2A] bg-[#0B0B0B] px-2.5 py-1.5 text-xs font-semibold text-white hover:border-[#FFC20E] hover:text-[#FFC20E]"
                    title={`Tap to add to bill at ₹${activeBox.shelf === "UV Curved Shelf" ? 350 : 100}`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
