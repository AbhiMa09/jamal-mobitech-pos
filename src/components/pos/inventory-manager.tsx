"use client";

import { useMemo, useState } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ProductDTO, StoreSettingsDTO, formatINR } from "@/lib/pos-types";

interface InventoryManagerProps {
  products: ProductDTO[];
  settings: StoreSettingsDTO;
  onRefresh: () => Promise<void>;
}

export function InventoryManager({
  products,
  settings,
  onRefresh,
}: InventoryManagerProps) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [category, setCategory] = useState("");
  const [buyPrice, setBuyPrice] = useState("");
  const [customNoWar, setCustomNoWar] = useState("");
  const [customWar, setCustomWar] = useState("");
  const [stock, setStock] = useState("10");
  const [adding, setAdding] = useState(false);

  const [filterQuery, setFilterQuery] = useState("");
  const [editingProduct, setEditingProduct] = useState<ProductDTO | null>(null);
  const [editName, setEditName] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editBuy, setEditBuy] = useState("");
  const [editStock, setEditStock] = useState("");
  const [editNoWarOverride, setEditNoWarOverride] = useState("");
  const [editWarOverride, setEditWarOverride] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ProductDTO | null>(null);

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category))),
    [products]
  );

  const filtered = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, filterQuery]);

  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    setAdding(true);
    try {
      const autoCode =
        code.trim() ||
        name
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 12);
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          code: autoCode,
          category,
          buyPrice: buyPrice.trim() ? Number(buyPrice) : 0,
          stock: Number(stock),
          customNoWarrantyPrice: customNoWar.trim() ? Number(customNoWar) : null,
          customWarrantyPrice: customWar.trim() ? Number(customWar) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to add product.");
        return;
      }
      toast.success(`Added ${data.product.name} (#${data.product.code})`);
      setName("");
      setCode("");
      setCategory("");
      setBuyPrice("");
      setCustomNoWar("");
      setCustomWar("");
      setStock("10");
      await onRefresh();
    } catch {
      toast.error("Network error while adding product.");
    } finally {
      setAdding(false);
    }
  }

  function openEditDialog(product: ProductDTO) {
    setEditingProduct(product);
    setEditName(product.name);
    setEditCategory(product.category);
    setEditBuy(String(product.buyPrice ?? 0));
    setEditStock(String(product.stock));
    setEditNoWarOverride(
      product.customNoWarrantyPrice !== null
        ? String(product.customNoWarrantyPrice)
        : ""
    );
    setEditWarOverride(
      product.customWarrantyPrice !== null
        ? String(product.customWarrantyPrice)
        : ""
    );
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProduct) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/products/${editingProduct.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          category: editCategory,
          buyPrice: Number(editBuy),
          stock: Number(editStock),
          customNoWarrantyPrice: editNoWarOverride.trim()
            ? Number(editNoWarOverride)
            : null,
          customWarrantyPrice: editWarOverride.trim()
            ? Number(editWarOverride)
            : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to update product.");
        return;
      }
      toast.success(`Updated ${data.product.name}`);
      setEditingProduct(null);
      await onRefresh();
    } catch {
      toast.error("Network error while updating product.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/products/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json();
        toast.error(data.error || "Failed to remove product.");
        return;
      }
      toast.success(`Removed ${deleteTarget.name}`);
      setDeleteTarget(null);
      await onRefresh();
    } catch {
      toast.error("Network error while removing product.");
    }
  }

  const sym = settings.currencySymbol;

  return (
    <div className="space-y-6">
      {/* Add New Product Card */}
      <Card>
        <CardHeader>
          <CardTitle>Add New Product</CardTitle>
          <CardDescription>
            Automatically calculates {settings.noWarMultiplier}x No-Warranty and{" "}
            {settings.warMultiplier}x Warranty selling prices
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleAddProduct}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6"
          >
            <div className="space-y-1.5 lg:col-span-2">
              <Label htmlFor="addName">Product Name (Include Code)</Label>
              <Input
                id="addName"
                placeholder="e.g. Solar LED Torch 310"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="addCode">Short Code (Optional)</Label>
              <Input
                id="addCode"
                placeholder="Auto if blank"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="addCat">Category</Label>
              <Input
                id="addCat"
                list="catList"
                placeholder="e.g. Torches"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                required
              />
              <datalist id="catList">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="addBuy">Buying Price ({sym})</Label>
              <Input
                id="addBuy"
                type="number"
                min="0"
                step="0.01"
                placeholder="0 (optional)"
                value={buyPrice}
                onChange={(e) => setBuyPrice(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="addNoWar">Sell No-War ({sym})</Label>
              <Input
                id="addNoWar"
                type="number"
                min="0"
                step="0.01"
                placeholder="Auto (2×)"
                value={customNoWar}
                onChange={(e) => setCustomNoWar(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="addWar">Sell Warranty ({sym})</Label>
              <Input
                id="addWar"
                type="number"
                min="0"
                step="0.01"
                placeholder="Auto (3×)"
                value={customWar}
                onChange={(e) => setCustomWar(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="addStock">Stock Qty</Label>
              <div className="flex gap-2">
                <Input
                  id="addStock"
                  type="number"
                  min="0"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  required
                />
                <Button
                  type="submit"
                  className="shrink-0 bg-blue-600 hover:bg-blue-700"
                  disabled={adding}
                >
                  <Plus className="mr-1 size-4" />
                  {adding ? "Adding..." : "Add"}
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Full Rate Sheet */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Full Rate Sheet ({products.length} Items)</CardTitle>
            <CardDescription>
              Edit buy rates, stock levels, or set custom selling price
              overrides
            </CardDescription>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Filter stock..."
              className="pl-9"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
            />
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow className="bg-[#F1F3F4]">
                  <TableHead>Code</TableHead>
                  <TableHead>Product Name</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-right">Buy Rate</TableHead>
                  <TableHead className="text-right">
                    No War ({settings.noWarMultiplier}x)
                  </TableHead>
                  <TableHead className="text-right">
                    Warranty ({settings.warMultiplier}x)
                  </TableHead>
                  <TableHead className="text-right">Stock</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      <Badge variant="secondary" className="font-mono">
                        #{p.code}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell className="text-slate-500">
                      {p.category}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatINR(p.buyPrice ?? 0, sym)}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatINR(p.noWarrantyPrice, sym)}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatINR(p.warrantyPrice, sym)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge
                        variant="outline"
                        className={
                          p.stock <= p.minStock
                            ? "border-amber-300 bg-amber-50 text-amber-800"
                            : ""
                        }
                      >
                        {p.stock}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => openEditDialog(p)}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() => setDeleteTarget(p)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Edit Product Dialog */}
      <Dialog
        open={Boolean(editingProduct)}
        onOpenChange={(open) => !open && setEditingProduct(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Edit Product #{editingProduct?.code}
            </DialogTitle>
            <DialogDescription>
              Update stock, buying rate, or optional custom price overrides.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="editName">Product Name</Label>
              <Input
                id="editName"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="editCategory">Category</Label>
              <Input
                id="editCategory"
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="editBuy">Buy Price ({sym})</Label>
                <Input
                  id="editBuy"
                  type="number"
                  min="1"
                  step="0.01"
                  value={editBuy}
                  onChange={(e) => setEditBuy(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="editStock">Stock Qty</Label>
                <Input
                  id="editStock"
                  type="number"
                  min="0"
                  value={editStock}
                  onChange={(e) => setEditStock(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="editNoWar">
                  Custom No-War ({sym}, optional)
                </Label>
                <Input
                  id="editNoWar"
                  type="number"
                  min="1"
                  step="0.01"
                  placeholder="Auto"
                  value={editNoWarOverride}
                  onChange={(e) => setEditNoWarOverride(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="editWar">
                  Custom Warranty ({sym}, optional)
                </Label>
                <Input
                  id="editWar"
                  type="number"
                  min="1"
                  step="0.01"
                  placeholder="Auto"
                  value={editWarOverride}
                  onChange={(e) => setEditWarOverride(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingProduct(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="bg-blue-600 hover:bg-blue-700"
                disabled={savingEdit}
              >
                {savingEdit ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove product from catalog?</AlertDialogTitle>
            <AlertDialogDescription>
              This will hide <strong>{deleteTarget?.name}</strong> (#
              {deleteTarget?.code}) from billing and stock. Past bill history is
              preserved safely in SQL.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={handleConfirmDelete}
            >
              Remove Product
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
