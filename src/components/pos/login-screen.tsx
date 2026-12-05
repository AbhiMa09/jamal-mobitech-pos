"use client";

import { useState } from "react";
import { Lock, ShieldCheck, Store } from "lucide-react";
import { toast } from "sonner";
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
import { AuthUser, StoreSettingsDTO } from "@/lib/pos-types";

interface LoginScreenProps {
  storeName: string;
  onSuccess: (user: AuthUser, settings: StoreSettingsDTO) => void;
}

export function LoginScreen({ storeName, onSuccess }: LoginScreenProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid username or password.");
        toast.error(data.error || "Sign in failed");
        return;
      }
      toast.success(`Welcome back, ${data.user.displayName}`);
      onSuccess(data.user, data.settings);
    } catch {
      setError("Network error while signing in.");
      toast.error("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-1 items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md rounded-xl border-[#DADCE0] bg-[#FFFFFF] text-[#1F1F1F] shadow-xl">
        <CardHeader className="space-y-2 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-gradient-to-b from-[#1557B0] to-[#1A73E8] text-[#F8F9FA] shadow-sm">
            <Store className="size-6" />
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight">
            {storeName}
          </CardTitle>
          <CardDescription>
            Sign in with your staff credentials to access billing and stock
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="loginUsername">Username</Label>
              <Input
                id="loginUsername"
                type="text"
                placeholder="Enter username"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="loginPassword">Password</Label>
              <Input
                id="loginPassword"
                type="password"
                placeholder="Enter password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {error && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </div>
            )}

            <Button
              type="submit"
              className="min-h-11 w-full rounded-xl bg-gradient-to-b from-[#1557B0] to-[#1A73E8] font-bold text-[#F8F9FA] hover:brightness-105"
              disabled={loading}
            >
              <Lock className="mr-2 size-4" />
              {loading ? "Signing in..." : "Sign In"}
            </Button>
          </form>

          <div className="mt-5 flex items-center justify-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="size-3.5 text-emerald-600" />
            <span>Role-based encrypted SQL session</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
