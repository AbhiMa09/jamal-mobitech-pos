"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Camera,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  GripVertical,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  ScanLine,
  Search,
  ShoppingBag,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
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
import {
  addModelToRack,
  addRackBlock,
  adjustRackItemQty,
  CoverInventorySchema,
  exportInventoryToCsv,
  getDefaultCoverInventory,
  loadCoverInventoryFromStorage,
  RackEntry,
  reorderRackBlocks,
  saveCoverInventoryToStorage,
  searchCoverModels,
  toggleRackBlockSpan,
} from "@/lib/cover-inventory";
import { CUTOUT_SHORT_LABELS, CutoutSvgIcon } from "./cutout-icons";

interface CoverLocatorProps {
  onAddCoverToBill: (cover: {
    model: string;
    rackId: string;
    price?: number;
  }) => void;
}

export function CoverLocator({ onAddCoverToBill }: CoverLocatorProps) {
  const [inventory, setInventory] = useState<CoverInventorySchema>(() =>
    getDefaultCoverInventory()
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCutout, setSelectedCutout] = useState<string | null>(null);
  const [activeRackId, setActiveRackId] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanningVision, setScanningVision] = useState(false);
  const [newModelName, setNewModelName] = useState("");
  const [newModelQty, setNewModelQty] = useState("1");
  const [shuffleMode, setShuffleMode] = useState(false);
  const [draggedRackId, setDraggedRackId] = useState<string | null>(null);
  const [swapSourceRackId, setSwapSourceRackId] = useState<string | null>(null);
  const [addBlockOpen, setAddBlockOpen] = useState(false);
  const [newBlockId, setNewBlockId] = useState("");
  const [newBlockCutout, setNewBlockCutout] = useState("left_2_camera");
  const [newBlockSpan, setNewBlockSpan] = useState<1 | 2>(1);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    const loaded = loadCoverInventoryFromStorage();
    queueMicrotask(() => setInventory(loaded));
  }, []);

  function updateInventory(next: CoverInventorySchema) {
    setInventory(next);
    saveCoverInventoryToStorage(next);
  }

  function stopCamera() {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
      }
    };
  }, []);

  async function startCamera() {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Camera API unavailable in this browser. Tap a cutout shape below."
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setCameraError(
        "Camera permission denied or unavailable. Use the visual cutout grid below."
      );
    }
  }

  async function captureAndDetect() {
    if (!videoRef.current) return;
    setScanningVision(true);
    try {
      const video = videoRef.current;
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.75);

      const res = await fetch("/api/cover-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: dataUrl, mimeType: "image/jpeg" }),
      });
      const data = (await res.json()) as {
        fallback?: boolean;
        cutoutTag?: string | null;
        message?: string;
        reason?: string;
      };
      if (data.cutoutTag) {
        setSelectedCutout(data.cutoutTag);
        setSearchQuery("");
        toast.success(
          `Detected: ${CUTOUT_SHORT_LABELS[data.cutoutTag] || data.cutoutTag}`
        );
        stopCamera();
      } else {
        toast.info(
          data.message ||
            "Tap the matching camera cutout shape below to filter racks."
        );
      }
    } catch {
      toast.info("Tap the matching camera cutout shape below.");
    } finally {
      setScanningVision(false);
    }
  }

  const searchResults = useMemo(
    () => searchCoverModels(inventory, searchQuery),
    [inventory, searchQuery]
  );

  const highlightedRackIds = useMemo(() => {
    const ids = new Set<string>();
    if (searchQuery.trim()) {
      for (const r of searchResults) {
        ids.add(r.rackId);
      }
    } else if (selectedCutout) {
      const group = inventory.visual_cutout_lookup[selectedCutout];
      if (group) {
        for (const r of group.racks) {
          ids.add(r.rack_id);
        }
      }
    }
    return ids;
  }, [inventory, searchQuery, searchResults, selectedCutout]);

  const cutoutRacks = useMemo(() => {
    if (!selectedCutout) return [];
    const group = inventory.visual_cutout_lookup[selectedCutout];
    if (!group) return [];
    return group.racks
      .map((r) => inventory.racks.find((full) => full.rack_id === r.rack_id))
      .filter((r): r is RackEntry => Boolean(r));
  }, [inventory, selectedCutout]);

  const activeRack = useMemo(
    () => inventory.racks.find((r) => r.rack_id === activeRackId) || null,
    [inventory, activeRackId]
  );

  const lines = useMemo(() => {
    const grouped: Record<number, RackEntry[]> = { 1: [], 2: [], 3: [], 4: [] };
    for (const rack of inventory.racks) {
      if (!grouped[rack.line]) grouped[rack.line] = [];
      grouped[rack.line].push(rack);
    }
    for (const key of Object.keys(grouped)) {
      grouped[Number(key)].sort((a, b) => a.position - b.position);
    }
    return grouped;
  }, [inventory]);

  const totalUnits = useMemo(
    () =>
      inventory.racks.reduce(
        (sum, r) => sum + r.items.reduce((s, i) => s + i.qty, 0),
        0
      ),
    [inventory]
  );

  function handleSellCover(rackId: string, modelLabel: string) {
    const rack = inventory.racks.find((r) => r.rack_id === rackId);
    const item = rack?.items.find((i) => i.model === modelLabel);
    if (!item || item.qty <= 0) {
      toast.error(`${modelLabel} is out of stock on ${rackId}`);
      return;
    }
    const next = adjustRackItemQty(inventory, rackId, modelLabel, -1);
    updateInventory(next);
    onAddCoverToBill({ model: modelLabel, rackId });
    toast.success(`Added ${modelLabel} (${rackId}) to bill · Stock -1`);
  }

  function handleAdjustQty(rackId: string, modelLabel: string, delta: number) {
    const next = adjustRackItemQty(inventory, rackId, modelLabel, delta);
    updateInventory(next);
  }

  function handleAddModel(rackId: string) {
    const qty = Math.max(1, parseInt(newModelQty, 10) || 1);
    if (!newModelName.trim()) return;
    const next = addModelToRack(inventory, rackId, newModelName, qty);
    updateInventory(next);
    setNewModelName("");
    setNewModelQty("1");
    toast.success(`Added ${newModelName.trim()} to ${rackId}`);
  }

  function downloadFile(content: string, filename: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  const cutoutTags = Object.keys(inventory.visual_cutout_lookup).filter(
    (t) => t !== "non_cover_slot"
  );

  return (
    <div className="space-y-4 pb-8">
      {/* Header & Search Bar (Tier 1) */}
      <Card className="border-[#DADCE0] bg-[#FFFFFF] text-[#1F1F1F]">
        <CardContent className="space-y-3 p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-extrabold text-[#1F1F1F] sm:text-lg">
                <MapPin className="size-5 text-[#1A73E8]" />
                Visual Rack Locator &amp; Back-Cover Scanner
              </h2>
              <p className="text-xs text-[#5F6368]">
                {inventory.total_lines} lines · {inventory.total_racks} racks ·{" "}
                {totalUnits} covers in stock
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={scannerOpen ? "default" : "outline"}
                className={
                  scannerOpen
                    ? "h-10 bg-[#1A73E8] font-bold text-white hover:bg-[#1557B0]"
                    : "h-10 border-[#1A73E8]/60 bg-[#F1F3F4] text-[#1A73E8] hover:bg-[#DADCE0]"
                }
                onClick={() => {
                  const next = !scannerOpen;
                  setScannerOpen(next);
                  if (!next) stopCamera();
                }}
              >
                <ScanLine className="mr-1.5 size-4" />
                {scannerOpen ? "Hide Scanner" : "Scan / Match Camera"}
              </Button>
            </div>
          </div>

          {/* Tier 1 Fuzzy Search Input */}
          <div className="relative flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#5F6368]" />
              <Input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (e.target.value.trim()) setSelectedCutout(null);
                }}
                placeholder="Search phone model (e.g. V50, Reno 14, A54, Nord CE, L2-R6)..."
                className="h-12 border-[#DADCE0] bg-[#F8F9FA] pr-10 pl-9 text-sm text-[#1F1F1F] placeholder:text-[#737373] focus-visible:border-[#1A73E8]"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery("")}
                  className="absolute top-1/2 right-2.5 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-[#5F6368] hover:bg-[#DADCE0] hover:text-[#1F1F1F]"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          </div>

          {/* Active Filter Pill */}
          {(selectedCutout || searchQuery.trim()) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1A73E8]/40 bg-[#E8F0FE] px-3 py-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-[#1A73E8]">
                <Sparkles className="size-4 shrink-0" />
                {searchQuery.trim() ? (
                  <span>
                    Found {searchResults.length} match
                    {searchResults.length === 1 ? "" : "es"} across{" "}
                    {highlightedRackIds.size} rack
                    {highlightedRackIds.size === 1 ? "" : "s"}
                  </span>
                ) : (
                  <span>
                    Cutout:{" "}
                    {inventory.visual_cutout_lookup[selectedCutout!]
                      ?.description || selectedCutout}{" "}
                    ({highlightedRackIds.size} rack
                    {highlightedRackIds.size === 1 ? "" : "s"})
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedCutout(null);
                }}
                className="font-bold text-[#1F1F1F] underline hover:text-[#1A73E8]"
              >
                Clear
              </button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tier 2: Visual Camera Cutout Scanner & Shape Picker */}
      {scannerOpen && (
        <Card className="border-[#1A73E8]/40 bg-[#FFFFFF] text-[#1F1F1F]">
          <CardContent className="space-y-4 p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#1A73E8]">
                  Tier 2 · Back-Camera Cutout Scanner &amp; Visual Picker
                </h3>
                <p className="text-xs text-[#5F6368]">
                  Hold the customer&apos;s phone to the camera or tap the
                  matching camera cutout shape below.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-10 border-[#DADCE0] bg-[#F1F3F4] text-[#1F1F1F] hover:bg-[#DADCE0]"
                onClick={() => (cameraActive ? stopCamera() : void startCamera())}
              >
                <Camera className="mr-1.5 size-4 text-[#1A73E8]" />
                {cameraActive ? "Close Camera" : "Open Camera"}
              </Button>
            </div>

            {cameraError && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                {cameraError}
              </div>
            )}

            {cameraActive && (
              <div className="relative overflow-hidden rounded-xl border border-[#1A73E8]/50 bg-black">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="h-56 w-full object-cover sm:h-64"
                />
                {/* Alignment reticle */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="h-36 w-28 rounded-2xl border-2 border-dashed border-[#1A73E8]/80 bg-[#1A73E8]/5" />
                </div>
                <div className="absolute inset-x-0 bottom-3 flex justify-center px-3">
                  <Button
                    type="button"
                    disabled={scanningVision}
                    onClick={() => void captureAndDetect()}
                    className="h-11 bg-[#1A73E8] px-5 font-bold text-[#F8F9FA] shadow-lg hover:bg-[#1557B0]"
                  >
                    <ScanLine className="mr-1.5 size-4" />
                    {scanningVision ? "Analyzing..." : "Capture & Match Cutout"}
                  </Button>
                </div>
              </div>
            )}

            {/* 16 Visual Cutout SVG Cards */}
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
              {cutoutTags.map((tag) => {
                const active = selectedCutout === tag;
                const rackCount =
                  inventory.visual_cutout_lookup[tag]?.racks.length || 0;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setSelectedCutout(active ? null : tag);
                      setSearchQuery("");
                    }}
                    className={`flex min-h-24 flex-col items-center justify-between rounded-xl border p-2 text-center transition-all ${
                      active
                        ? "border-[#1A73E8] bg-[#1A73E8]/15 text-white shadow-sm ring-1 ring-[#1A73E8]"
                        : "border-[#DADCE0] bg-[#F8F9FA] text-[#5F6368] hover:border-[#52525B] hover:text-[#1F1F1F]"
                    }`}
                  >
                    <CutoutSvgIcon tag={tag} className="size-10" />
                    <span className="mt-1 line-clamp-1 text-[11px] font-bold leading-tight text-[#1F1F1F]">
                      {CUTOUT_SHORT_LABELS[tag] || tag}
                    </span>
                    <span className="text-[10px] text-[#1A73E8]">
                      {rackCount} {rackCount === 1 ? "rack" : "racks"}
                    </span>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tier 1 Search Results */}
      {searchQuery.trim() && (
        <div className="space-y-2">
          {searchResults.length === 0 ? (
            <Card className="border-[#DADCE0] bg-[#FFFFFF] text-[#1F1F1F]">
              <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
                <p className="text-sm font-semibold text-[#5F6368]">
                  No exact model match for &ldquo;{searchQuery}&rdquo;.
                </p>
                <Button
                  type="button"
                  size="sm"
                  className="h-10 bg-[#1A73E8] font-bold text-white hover:bg-[#1557B0]"
                  onClick={() => setScannerOpen(true)}
                >
                  <ScanLine className="mr-1.5 size-4" />
                  Try Visual Camera Cutout Picker
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {searchResults.map((res) => (
                <Card
                  key={res.key}
                  className="border-[#DADCE0] bg-[#FFFFFF] text-[#1F1F1F] transition-colors hover:border-[#1A73E8]/60"
                >
                  <CardContent className="flex flex-col justify-between gap-3 p-3.5">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5">
                        <div className="shrink-0 rounded-lg border border-[#DADCE0] bg-[#F8F9FA] p-1">
                          <CutoutSvgIcon
                            tag={res.cutoutTag}
                            className="size-10"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge className="bg-[#1A73E8] font-extrabold text-[#F8F9FA] hover:bg-[#1A73E8]">
                              Line {res.line} • Rack {res.position} ({res.rackId})
                            </Badge>
                            <Badge
                              variant="outline"
                              className="border-[#DADCE0] bg-[#F1F3F4] text-[11px] text-[#5F6368]"
                            >
                              {CUTOUT_SHORT_LABELS[res.cutoutTag] ||
                                res.cutoutDesc}
                            </Badge>
                          </div>
                          <p className="mt-1.5 text-sm font-bold text-[#1F1F1F]">
                            {res.labelOnCover}
                          </p>
                          {res.compatibleModels.length > 0 && (
                            <p className="mt-0.5 text-xs text-[#5F6368]">
                              Fits: {res.compatibleModels.join(", ")}
                            </p>
                          )}
                        </div>
                      </div>
                      <Badge
                        className={
                          res.qty > 0
                            ? "shrink-0 bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                            : "shrink-0 bg-red-500/15 text-red-400 border border-red-500/30"
                        }
                      >
                        Qty: {res.qty}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        disabled={res.qty <= 0}
                        onClick={() =>
                          handleSellCover(res.rackId, res.labelOnCover)
                        }
                        className="h-11 flex-1 bg-[#1A73E8] font-bold text-white hover:bg-[#1557B0] disabled:opacity-40"
                      >
                        <ShoppingBag className="mr-1.5 size-4" />
                        Sell &amp; Add to Bill (-1)
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setActiveRackId(res.rackId)}
                        className="h-11 border-[#DADCE0] bg-[#F1F3F4] text-[#1F1F1F] hover:bg-[#DADCE0]"
                      >
                        Open {res.rackId}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tier 2 Selected Cutout Matching Racks */}
      {!searchQuery.trim() && selectedCutout && cutoutRacks.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold tracking-wider text-[#1A73E8] uppercase">
            Matching Racks for{" "}
            {CUTOUT_SHORT_LABELS[selectedCutout] || selectedCutout}
          </h3>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {cutoutRacks.map((rack) => {
              const total = rack.items.reduce((s, i) => s + i.qty, 0);
              return (
                <Card
                  key={rack.rack_id}
                  className="border-[#1A73E8]/40 bg-[#FFFFFF] text-[#1F1F1F]"
                >
                  <CardContent className="space-y-2.5 p-3.5">
                    <div className="flex items-center justify-between">
                      <Badge className="bg-[#1A73E8] font-extrabold text-[#F8F9FA]">
                        Line {rack.line} • Rack {rack.position} ({rack.rack_id})
                      </Badge>
                      <span className="text-xs font-semibold text-[#5F6368]">
                        {total} units · {rack.items.length} models
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {rack.items.map((item) => (
                        <button
                          key={item.model}
                          type="button"
                          onClick={() => setActiveRackId(rack.rack_id)}
                          className="rounded-md border border-[#DADCE0] bg-[#F8F9FA] px-2 py-1 text-left text-xs text-[#1F1F1F] hover:border-[#1A73E8]"
                        >
                          {item.model}{" "}
                          <span className="font-bold text-[#1A73E8]">
                            ×{item.qty}
                          </span>
                        </button>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Interactive Lego-Style Dense Wall Grid Map */}
      <Card className="border-[#DADCE0] bg-[#FFFFFF] text-[#1F1F1F] shadow-none">
        <CardContent className="space-y-4 p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[#1F1F1F]">
                Shop Wall Rack Map ({inventory.racks.length} Blocks)
              </h3>
              <p className="text-xs text-[#5F6368]">
                {shuffleMode
                  ? "Drag or tap two blocks to shuffle & snap. Tap 1×/2× to resize."
                  : "Tap any peg to inspect models, add models, or adjust stock (+1 / -1)."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={shuffleMode ? "default" : "outline"}
                onClick={() => {
                  setShuffleMode((v) => !v);
                  setSwapSourceRackId(null);
                  setDraggedRackId(null);
                }}
                className={
                  shuffleMode
                    ? "h-8 bg-[#1A73E8] text-xs font-semibold text-white hover:bg-[#1557B0]"
                    : "h-8 border-[#DADCE0] bg-[#F8F9FA] text-xs font-semibold text-[#1F1F1F] hover:bg-[#F1F3F4]"
                }
              >
                <ArrowLeftRight className="mr-1.5 size-3.5" />
                {shuffleMode ? "Done Shuffling" : "Shuffle Racks"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setAddBlockOpen((v) => !v)}
                className="h-8 border-[#DADCE0] bg-[#F8F9FA] text-xs font-semibold text-[#1F1F1F] hover:bg-[#F1F3F4]"
              >
                <Plus className="mr-1 size-3.5 text-[#1A73E8]" />
                Add Grid Block
              </Button>
            </div>
          </div>

          {addBlockOpen && (
            <div className="flex flex-wrap items-end gap-2 rounded-lg border border-[#DADCE0] bg-[#F8F9FA] p-3">
              <div className="min-w-[130px] flex-1 space-y-1">
                <span className="text-[11px] font-semibold text-[#5F6368]">
                  Rack ID
                </span>
                <Input
                  value={newBlockId}
                  onChange={(e) => setNewBlockId(e.target.value)}
                  placeholder="e.g. L4-R10"
                  className="h-9 border-[#DADCE0] bg-[#FFFFFF] text-xs text-[#1F1F1F]"
                />
              </div>
              <div className="min-w-[160px] flex-1 space-y-1">
                <span className="text-[11px] font-semibold text-[#5F6368]">
                  Camera Cutout
                </span>
                <select
                  value={newBlockCutout}
                  onChange={(e) => setNewBlockCutout(e.target.value)}
                  className="h-9 w-full rounded-md border border-[#DADCE0] bg-[#FFFFFF] px-2 text-xs text-[#1F1F1F]"
                >
                  {Object.entries(CUTOUT_SHORT_LABELS).map(([tag, label]) => (
                    <option key={tag} value={tag}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-[#5F6368]">
                  Block Size
                </span>
                <div className="flex h-9 overflow-hidden rounded-md border border-[#DADCE0] bg-[#FFFFFF]">
                  {([1, 2] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setNewBlockSpan(sp)}
                      className={`px-3 text-xs font-semibold transition-colors ${
                        newBlockSpan === sp
                          ? "bg-[#1A73E8] text-white"
                          : "text-[#5F6368] hover:bg-[#F1F3F4]"
                      }`}
                    >
                      {sp}×
                    </button>
                  ))}
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                className="h-9 bg-[#1A73E8] text-xs font-semibold text-white hover:bg-[#1557B0]"
                onClick={() => {
                  const id = newBlockId.trim().toUpperCase();
                  if (!id) {
                    toast.error("Enter a Rack ID (e.g. L4-R10)");
                    return;
                  }
                  if (
                    inventory.racks.some(
                      (r) => r.rack_id.toUpperCase() === id
                    )
                  ) {
                    toast.error(`Rack ${id} already exists.`);
                    return;
                  }
                  const next = addRackBlock(inventory, {
                    rackId: id,
                    cutoutTag: newBlockCutout,
                    cutoutDesc:
                      CUTOUT_SHORT_LABELS[newBlockCutout] || newBlockCutout,
                    colSpan: newBlockSpan,
                  });
                  updateInventory(next);
                  setNewBlockId("");
                  setAddBlockOpen(false);
                  toast.success(`Added rack block ${id}`);
                }}
              >
                Spawn Block
              </Button>
            </div>
          )}

          <div className="grid grid-flow-dense grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
            {inventory.racks.map((rack) => {
              const isHighlighted = highlightedRackIds.has(rack.rack_id);
              const rackQty = rack.items.reduce((s, i) => s + i.qty, 0);
              const isPlaceholder = rack.cutout_tag === "non_cover_slot";
              const isSwapSelected = swapSourceRackId === rack.rack_id;
              const colSpanClass = rack.col_span === 2 ? "col-span-2" : "";

              return (
                <div
                  key={rack.rack_id}
                  draggable={shuffleMode}
                  onDragStart={() => setDraggedRackId(rack.rack_id)}
                  onDragOver={(e) => {
                    if (shuffleMode) e.preventDefault();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (shuffleMode && draggedRackId && draggedRackId !== rack.rack_id) {
                      updateInventory(
                        reorderRackBlocks(inventory, draggedRackId, rack.rack_id)
                      );
                      toast.success(`Moved ${draggedRackId} → ${rack.rack_id}`);
                    }
                    setDraggedRackId(null);
                  }}
                  onClick={() => {
                    if (!shuffleMode) {
                      setActiveRackId(rack.rack_id);
                      return;
                    }
                    if (!swapSourceRackId) {
                      setSwapSourceRackId(rack.rack_id);
                    } else if (swapSourceRackId === rack.rack_id) {
                      setSwapSourceRackId(null);
                    } else {
                      updateInventory(
                        reorderRackBlocks(inventory, swapSourceRackId, rack.rack_id)
                      );
                      toast.success(
                        `Moved ${swapSourceRackId} → ${rack.rack_id}`
                      );
                      setSwapSourceRackId(null);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      if (!shuffleMode) setActiveRackId(rack.rack_id);
                    }
                  }}
                  className={`relative flex min-h-22 cursor-pointer flex-col items-center justify-between rounded-lg border p-2 text-center transition-colors ${colSpanClass} ${
                    isSwapSelected
                      ? "border-2 border-[#1A73E8] bg-[#E8F0FE]"
                      : isHighlighted
                        ? "border-2 border-[#1A73E8] bg-[#E8F0FE]"
                        : isPlaceholder
                          ? "border-dashed border-[#DADCE0] bg-[#F8F9FA] opacity-80 hover:border-[#5F6368]"
                          : "border-[#DADCE0] bg-[#F8F9FA] hover:border-[#1A73E8]/60 hover:bg-[#F1F3F4]"
                  }`}
                >
                  <div className="flex w-full items-center justify-between text-[10px] font-bold">
                    <span className="flex items-center gap-0.5 text-[#1F1F1F]">
                      {shuffleMode && (
                        <GripVertical className="size-3 text-[#5F6368]" />
                      )}
                      {rack.rack_id}
                    </span>
                    <div className="flex items-center gap-1">
                      {shuffleMode && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateInventory(
                              toggleRackBlockSpan(inventory, rack.rack_id)
                            );
                          }}
                          className="rounded border border-[#DADCE0] bg-[#FFFFFF] px-1 py-0.5 text-[9px] font-bold text-[#1A73E8] hover:bg-[#E8F0FE]"
                          title="Toggle 1× / 2× width"
                        >
                          {rack.col_span === 2 ? "2×" : "1×"}
                        </button>
                      )}
                      <span className="rounded bg-[#FFFFFF] px-1.5 py-0.5 text-[10px] text-[#5F6368] border border-[#DADCE0]">
                        {rackQty}
                      </span>
                    </div>
                  </div>
                  <CutoutSvgIcon
                    tag={rack.cutout_tag}
                    className="my-0.5 size-8"
                  />
                  <span className="line-clamp-1 text-[10px] font-medium text-[#5F6368]">
                    {CUTOUT_SHORT_LABELS[rack.cutout_tag] || rack.cutout_tag}
                  </span>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Export / Backup Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-3">
        <span className="text-xs text-[#5F6368]">
          Rack adjustments are saved locally on this device.
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-9 border-[#DADCE0] bg-[#F1F3F4] text-xs text-[#1F1F1F] hover:bg-[#DADCE0]"
            onClick={() =>
              downloadFile(
                JSON.stringify(inventory, null, 2),
                "jamal_mobitech_cover_inventory.json",
                "application/json"
              )
            }
          >
            <Download className="mr-1.5 size-3.5 text-[#1A73E8]" />
            Export JSON
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-9 border-[#DADCE0] bg-[#F1F3F4] text-xs text-[#1F1F1F] hover:bg-[#DADCE0]"
            onClick={() =>
              downloadFile(
                exportInventoryToCsv(inventory),
                "jamal_mobitech_cover_inventory.csv",
                "text/csv"
              )
            }
          >
            <FileSpreadsheet className="mr-1.5 size-3.5 text-[#1A73E8]" />
            Export CSV
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-9 text-xs text-[#5F6368] hover:bg-[#DADCE0] hover:text-[#1F1F1F]"
            onClick={() => {
              const reset = getDefaultCoverInventory();
              updateInventory(reset);
              toast.success("Rack inventory reset to factory schema.");
            }}
          >
            <RotateCcw className="mr-1.5 size-3.5" />
            Reset
          </Button>
        </div>
      </div>

      {/* Rack Detail Modal */}
      <Dialog
        open={Boolean(activeRack)}
        onOpenChange={(open) => {
          if (!open) setActiveRackId(null);
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto border-[#DADCE0] bg-[#FFFFFF] text-[#1F1F1F] sm:max-w-lg">
          {activeRack && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-3">
                  <div className="rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-1.5">
                    <CutoutSvgIcon
                      tag={activeRack.cutout_tag}
                      className="size-11"
                    />
                  </div>
                  <div>
                    <DialogTitle className="flex items-center gap-2 text-lg font-extrabold text-[#1F1F1F]">
                      <span>{activeRack.rack_id}</span>
                      <Badge className="bg-[#1A73E8] text-white">
                        Line {activeRack.line} • Peg {activeRack.position}
                      </Badge>
                    </DialogTitle>
                    <DialogDescription className="text-xs text-[#5F6368]">
                      {activeRack.cutout_desc} ·{" "}
                      {activeRack.items.reduce((s, i) => s + i.qty, 0)} total
                      units
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-2 pt-2">
                {activeRack.items.map((item) => (
                  <div
                    key={item.model}
                    className="flex flex-col gap-2 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1F1F1F]">
                        {item.model}
                      </p>
                      {item.combined && item.combined.length > 0 && (
                        <p className="text-xs text-[#5F6368]">
                          Compatible: {item.combined.join(", ")}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 sm:justify-end">
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          disabled={item.qty <= 0}
                          onClick={() =>
                            handleAdjustQty(activeRack.rack_id, item.model, -1)
                          }
                          className="size-10 border-[#DADCE0] bg-[#F1F3F4] text-[#1F1F1F] hover:bg-[#DADCE0]"
                        >
                          <Minus className="size-4" />
                        </Button>
                        <span className="w-8 text-center text-sm font-extrabold text-[#1A73E8]">
                          {item.qty}
                        </span>
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          onClick={() =>
                            handleAdjustQty(activeRack.rack_id, item.model, 1)
                          }
                          className="size-10 border-[#DADCE0] bg-[#F1F3F4] text-[#1F1F1F] hover:bg-[#DADCE0]"
                        >
                          <Plus className="size-4" />
                        </Button>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        disabled={item.qty <= 0}
                        onClick={() => {
                          handleSellCover(activeRack.rack_id, item.model);
                          setActiveRackId(null);
                        }}
                        className="h-10 bg-[#1A73E8] font-bold text-white hover:bg-[#1557B0]"
                      >
                        <CheckCircle2 className="mr-1 size-4" />
                        Bill
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Add Model to this Rack */}
              <div className="mt-3 space-y-2 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-3">
                <p className="text-xs font-bold text-[#1A73E8]">
                  Add New Cover Model to {activeRack.rack_id}
                </p>
                <div className="flex gap-2">
                  <Input
                    value={newModelName}
                    onChange={(e) => setNewModelName(e.target.value)}
                    placeholder="Model name (e.g. Vivo V50 Pro)"
                    className="h-10 flex-1 border-[#DADCE0] bg-[#FFFFFF] text-sm text-[#1F1F1F]"
                  />
                  <Input
                    type="number"
                    min={1}
                    value={newModelQty}
                    onChange={(e) => setNewModelQty(e.target.value)}
                    className="h-10 w-16 border-[#DADCE0] bg-[#FFFFFF] text-center text-sm text-[#1F1F1F]"
                  />
                  <Button
                    type="button"
                    onClick={() => handleAddModel(activeRack.rack_id)}
                    className="h-10 bg-[#1A73E8] font-bold text-white hover:bg-[#1557B0]"
                  >
                    Add
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
