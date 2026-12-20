"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Film,
  Lock,
  Palette,
  Sticker,
  Type,
} from "lucide-react";
import { useAppAuth } from "@/components/AppAuthContext";
import { StudioHeader } from "@/components/StudioHeader";
import { ThemeWorldsManager } from "./ThemeWorldsManager";

const TabLoadingFallback = () => (
  <div role="status" aria-live="polite" className="py-10 text-center text-xs text-[#6c5b4b]">
    Loading catalog section...
  </div>
);

const StickerPacksManager = dynamic(
  () => import("./StickerPacksManager").then((m) => m.StickerPacksManager),
  { loading: TabLoadingFallback }
);
const FontsManager = dynamic(
  () => import("./FontsManager").then((m) => m.FontsManager),
  { loading: TabLoadingFallback }
);
const LivingPhotoManager = dynamic(
  () => import("./LivingPhotoManager").then((m) => m.LivingPhotoManager),
  { loading: TabLoadingFallback }
);

type AdminTab = "themes" | "stickers" | "fonts" | "living-photo";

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
      <StudioHeader active="admin" />

      <div className="sticky top-[89px] sm:top-[53px] z-20 border-b border-[#e4dac8] bg-[#fcf9f2]/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-x-4 gap-y-1.5 px-3.5 sm:px-6 pt-2.5 sm:pt-3">
          <div className="pb-1.5 sm:pb-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#73563a]">
              Platform Backoffice
            </p>
            <h1 className="font-serif text-base sm:text-lg leading-tight">
              Postcard Catalog Studio
            </h1>
          </div>

          <div
            role="tablist"
            aria-label="Catalog sections"
            className="-mx-3.5 flex w-[calc(100%+1.75rem)] sm:mx-0 sm:w-auto gap-1 overflow-x-auto px-3.5 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {(
              [
                { id: "themes", label: "Theme Worlds", icon: Palette },
                { id: "stickers", label: "Sticker Packs", icon: Sticker },
                { id: "fonts", label: "Fonts", icon: Type },
                { id: "living-photo", label: "Living Photo", icon: Film },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  id={`admin-tab-${item.id}`}
                  aria-selected={active}
                  aria-controls={`admin-panel-${item.id}`}
                  onClick={() => setTab(item.id)}
                  className={`inline-flex min-h-11 lg:min-h-0 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3.5 sm:px-4 py-2.5 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8b6b4a] ${
                    active
                      ? "border-[#29221d] text-[#29221d]"
                      : "border-transparent text-[#6c5b4b] hover:text-[#29221d]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <main
        role="tabpanel"
        id={`admin-panel-${tab}`}
        aria-labelledby={`admin-tab-${tab}`}
        className="mx-auto max-w-7xl px-3.5 sm:px-6 py-4 sm:py-8"
      >
        {tab === "themes" && <ThemeWorldsManager />}
        {tab === "stickers" && <StickerPacksManager />}
        {tab === "fonts" && <FontsManager />}
        {tab === "living-photo" && <LivingPhotoManager />}
      </main>
    </div>
  );
}
