"use client";

import { useState } from "react";
import { KeyRound, Save, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AuthUser,
  StaffUserDTO,
  StoreSettingsDTO,
} from "@/lib/pos-types";

interface StaffSettingsProps {
  currentUser: AuthUser;
  settings: StoreSettingsDTO;
  staffUsers: StaffUserDTO[];
  onRefresh: () => Promise<void>;
  onSettingsUpdated: (next: StoreSettingsDTO) => void;
}

export function StaffSettings({
  currentUser,
  settings,
  staffUsers,
  onRefresh,
  onSettingsUpdated,
}: StaffSettingsProps) {
  const [storeName, setStoreName] = useState(settings.storeName);
  const [currencySymbol, setCurrencySymbol] = useState(settings.currencySymbol);
  const [noWarMult, setNoWarMult] = useState(String(settings.noWarMultiplier));
  const [warMult, setWarMult] = useState(String(settings.warMultiplier));
  const [savingSettings, setSavingSettings] = useState(false);

  const [newUsername, setNewUsername] = useState("");
  const [newDisplay, setNewDisplay] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"executive" | "admin">("executive");
  const [creatingUser, setCreatingUser] = useState(false);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeName,
          currencySymbol,
          noWarMultiplier: Number(noWarMult),
          warMultiplier: Number(warMult),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to save settings.");
        return;
      }
      onSettingsUpdated(data.settings);
      toast.success("Store settings saved.");
      await onRefresh();
    } catch {
      toast.error("Network error while saving settings.");
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setCreatingUser(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: newUsername,
          displayName: newDisplay,
          password: newPassword,
          role: newRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to create staff user.");
        return;
      }
      toast.success(`Created staff account "${data.user.username}"`);
      setNewUsername("");
      setNewDisplay("");
      setNewPassword("");
      setNewRole("executive");
      await onRefresh();
    } catch {
      toast.error("Network error while creating staff account.");
    } finally {
      setCreatingUser(false);
    }
  }

  async function toggleUserActive(staff: StaffUserDTO) {
    try {
      const res = await fetch(`/api/users/${staff.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !staff.isActive }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to update account.");
        return;
      }
      toast.success(
        `${staff.displayName} ${data.user.isActive ? "activated" : "deactivated"}`
      );
      await onRefresh();
    } catch {
      toast.error("Network error while updating account.");
    }
  }

  return (
    <div className="space-y-6">
      {/* Store Settings */}
      <Card>
        <CardHeader>
          <CardTitle>Store & Pricing Rules</CardTitle>
          <CardDescription>
            Configure store branding and default buy-to-sell multipliers for
            future products
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSaveSettings}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div className="space-y-1.5 lg:col-span-2">
              <Label htmlFor="storeName">Store Name</Label>
              <Input
                id="storeName"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="currencySymbol">Currency</Label>
              <Input
                id="currencySymbol"
                value={currencySymbol}
                onChange={(e) => setCurrencySymbol(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="noWarMult">No-Warranty Multiplier</Label>
              <Input
                id="noWarMult"
                type="number"
                min="1"
                step="0.1"
                value={noWarMult}
                onChange={(e) => setNoWarMult(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="warMult">Warranty Multiplier</Label>
              <div className="flex gap-2">
                <Input
                  id="warMult"
                  type="number"
                  min="1"
                  step="0.1"
                  value={warMult}
                  onChange={(e) => setWarMult(e.target.value)}
                  required
                />
                <Button
                  type="submit"
                  className="shrink-0 bg-blue-600 hover:bg-blue-700"
                  disabled={savingSettings}
                >
                  <Save className="mr-1.5 size-4" />
                  Save
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Staff Accounts */}
      <Card>
        <CardHeader>
          <CardTitle>Staff Accounts</CardTitle>
          <CardDescription>
            Add counter executives or extra admins without touching code
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <form
            onSubmit={handleCreateUser}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div className="space-y-1.5">
              <Label htmlFor="staffUsername">Username</Label>
              <Input
                id="staffUsername"
                placeholder="e.g. rahul"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="staffDisplay">Display Name</Label>
              <Input
                id="staffDisplay"
                placeholder="e.g. Rahul Counter 2"
                value={newDisplay}
                onChange={(e) => setNewDisplay(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="staffPassword">Password</Label>
              <Input
                id="staffPassword"
                type="password"
                placeholder="Min 4 chars"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Role</Label>
              <Select
                value={newRole}
                onValueChange={(v) => setNewRole(v as "executive" | "admin")}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="executive">Executive</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button
                type="submit"
                className="w-full bg-blue-600 hover:bg-blue-700"
                disabled={creatingUser}
              >
                <UserPlus className="mr-1.5 size-4" />
                {creatingUser ? "Creating..." : "Add Staff"}
              </Button>
            </div>
          </form>

          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow className="bg-[#1F1F1F]">
                  <TableHead>Username</TableHead>
                  <TableHead>Display Name</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {staffUsers.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-mono text-sm">
                      {u.username}
                    </TableCell>
                    <TableCell className="font-medium">
                      {u.displayName}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={u.role === "admin" ? "default" : "secondary"}
                        className={
                          u.role === "admin"
                            ? "bg-amber-500 text-black hover:bg-amber-500"
                            : ""
                        }
                      >
                        {u.role}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={
                          u.isActive
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-red-200 bg-red-50 text-red-700"
                        }
                      >
                        {u.isActive ? "Active" : "Disabled"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {u.id !== currentUser.id ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => toggleUserActive(u)}
                        >
                          <KeyRound className="mr-1 size-3.5" />
                          {u.isActive ? "Disable" : "Enable"}
                        </Button>
                      ) : (
                        <span className="text-xs text-slate-400">
                          Current session
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
