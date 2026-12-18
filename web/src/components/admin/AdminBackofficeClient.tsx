"use client";

import { useState } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  Lock,
  Palette,
  Sparkles,
  Sticker,
  Type,
} from "lucide-react";
import { useAppAuth } from "@/components/AppAuthContext";
import { FontsManager } from "./FontsManager";
import { StickerPacksManager } from "./StickerPacksManager";
import { ThemeWorldsManager } from "./ThemeWorldsManager";

type AdminTab = "themes" | "stickers" | "fonts";

export function AdminBackofficeClient() {
  const { isLoaded, isSignedIn, isAdmin } = useAppAuth();
  const [tab, setTab] = useState<AdminTab>("themes");

  if (!isLoaded) {
    return (
      <main className="min-h-screen bg-[#f7f3eb] flex items-center justify-center text-sm text-[#6c5b4b]">
        Checking admin session...
      </main>
    );
  }

  if (!isSignedIn || !isAdmin) {
    return (
      <main className="min-h-screen bg-[#f7f3eb] text-[#29221d] flex items-center justify-center px-6">
        <div className="max-w-md rounded-2xl border border-red-200 bg-[#fcf9f2] p-8 text-center shadow-sm space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-700">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="font-serif text-2xl">Admin Access Required</h1>
          <p className="text-sm text-[#6c5b4b]">
            This backoffice is restricted to users with the{" "}
            <code className="font-mono">admin</code> role.
          </p>
          <div className="flex justify-center gap-3">
            <Link
              href="/dashboard"
              className="rounded-full bg-[#29221d] px-5 py-2.5 text-xs font-medium text-[#f7f3eb]"
            >
              My Dashboard
            </Link>
            <Link
              href="/"
              className="rounded-full border border-[#d9ccb8] px-5 py-2.5 text-xs font-medium"
            >
              Home
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#f7f3eb] text-[#29221d]">
      <header className="border-b border-[#e4dac8] bg-[#fcf9f2]/95 sticky top-0 z-30 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#29221d] text-[#f7f3eb]">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#8b6b4a]">
                Platform Backoffice
              </p>
              <h1 className="font-serif text-lg leading-tight">
                Postcard Catalog Studio
              </h1>
            </div>
          </div>

          <nav className="flex items-center gap-2 text-xs font-medium">
            <Link
              href="/create"
              className="rounded-full border border-[#d9ccb8] bg-white px-3.5 py-1.5 hover:bg-[#f7f3eb]"
            >
              Open Studio
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#d9ccb8] bg-white px-3.5 py-1.5 hover:bg-[#f7f3eb]"
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              All Postcards
            </Link>
          </nav>
        </div>

        {/* Navigation tabs */}
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex gap-1 border-t border-[#efe7da] pt-2">
            {(
              [
                { id: "themes", label: "Theme Worlds", icon: Palette },
                { id: "stickers", label: "Sticker Packs", icon: Sticker },
                { id: "fonts", label: "Fonts", icon: Type },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? "border-[#29221d] text-[#29221d]"
                      : "border-transparent text-[#6c5b4b] hover:text-[#29221d]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        {tab === "themes" && <ThemeWorldsManager />}
        {tab === "stickers" && <StickerPacksManager />}
        {tab === "fonts" && <FontsManager />}
      </main>
    </div>
  );
}
