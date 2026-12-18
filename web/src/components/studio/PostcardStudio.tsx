"use client";

import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import QRCode from "qrcode";
import {
  Check,
  Copy,
  ExternalLink,
  ImagePlus,
  LayoutDashboard,
  Mail,
  RotateCw,
  Send,
  Shield,
  Sparkles,
  Sticker as StickerIcon,
  Trash2,
  Users,
} from "lucide-react";
import {
  ApiError,
  createPostcard,
  getCatalog,
  uploadPhoto,
  type CatalogFont,
  type CatalogSticker,
  type CatalogStickerPack,
  type CatalogThemeWorld,
  type PostcardContent,
  type PostcardMode,
} from "@/lib/api";
import {
  DEFAULT_FONTS,
  FALLBACK_SNAPSHOT,
  FRAME_SHAPE_OPTIONS,
  INNER_BORDER_OPTIONS,
  MAX_PLACED_STICKERS,
  MOTION_MOOD_OPTIONS,
  PHOTO_PLACEMENT_OPTIONS,
  fontFromCatalog,
  resolveSnapshotFromThemeWorld,
  type FrameShape,
  type InnerBorderStyle,
  type PhotoPlacement,
  type PlacedSticker,
  type PostcardThemeSnapshot,
  type ThemeWorldConfig,
} from "@/lib/themes";
import { useAppAuth } from "@/components/AppAuthContext";
import { FlippablePostcard } from "@/components/stationery/FlippablePostcard";
import {
  PostcardBackFace,
  PostcardFrontFace,
} from "@/components/stationery/PostcardCardFaces";
import { StickerCanvas } from "@/components/stationery/StickerCanvas";
import { AmbientLayer } from "@/components/stationery/AmbientLayer";

interface PublishedResult {
  slug: string;
  hostToken: string;
  shareUrl: string;
  manageUrl: string;
  qrDataUrl: string;
}

export function PostcardStudio() {
  const { isAdmin, getToken } = useAppAuth();

  const [catalogLoading, setCatalogLoading] = useState(true);
  const [themes, setThemes] = useState<CatalogThemeWorld[]>([]);
  const [fonts, setFonts] = useState<CatalogFont[]>([]);
  const [stickerPacks, setStickerPacks] = useState<CatalogStickerPack[]>([]);
  const [activePackSlug, setActivePackSlug] = useState<string>("");

  const [mode, setMode] = useState<PostcardMode>("personal");
  const [snapshot, setSnapshot] =
    useState<PostcardThemeSnapshot>(FALLBACK_SNAPSHOT);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(
    null
  );
  const [stickerLimitNotice, setStickerLimitNotice] = useState<string | null>(
    null
  );

  const [content, setContent] = useState<PostcardContent>({
    title: "Sunday Coffee & Catch-Up",
    message:
      "It has been far too long! Let's grab cortados and pastries on the patio this weekend.",
    senderName: "Alex",
    recipientName: "Sam",
    eventDate: "Sunday, 10:30 AM",
    location: "Blue Bottle Courtyard",
  });
  const [photoUrl, setPhotoUrl] = useState<string>("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [previewView, setPreviewView] = useState<"card" | "envelope">("card");
  const [isFlipped, setIsFlipped] = useState(false);

  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [published, setPublished] = useState<PublishedResult | null>(null);
  const [copiedField, setCopiedField] = useState<"share" | "manage" | null>(
    null
  );

  useEffect(() => {
    let active = true;
    async function loadCatalog() {
      try {
        const cat = await getCatalog();
        if (!active) return;
        setThemes(cat.themes ?? []);
        setFonts(cat.fonts ?? []);
        setStickerPacks(cat.stickerPacks ?? []);
        if (cat.themes && cat.themes.length > 0) {
          setSnapshot((prev) =>
            resolveSnapshotFromThemeWorld(
              cat.themes[0],
              cat.fonts ?? [],
              prev.placedStickers
            )
          );
        }
        if (cat.stickerPacks && cat.stickerPacks.length > 0) {
          setActivePackSlug(cat.stickerPacks[0].slug);
        }
      } catch {
        // Fallback snapshot remains active if API is temporarily unavailable
      } finally {
        if (active) setCatalogLoading(false);
      }
    }
    loadCatalog();
    return () => {
      active = false;
    };
  }, []);

  const orderedPacks = useMemo(() => {
    const activeWorld = themes.find(
      (t) => t.slug === snapshot.themeWorldSlug
    );
    const featured = new Set(
      ((activeWorld?.config as Partial<ThemeWorldConfig> | undefined)
        ?.featuredPackSlugs ?? [])
    );
    return [...stickerPacks].sort((a, b) => {
      const aFeat = featured.has(a.slug) ? 0 : 1;
      const bFeat = featured.has(b.slug) ? 0 : 1;
      if (aFeat !== bFeat) return aFeat - bFeat;
      return a.sortOrder - b.sortOrder;
    });
  }, [stickerPacks, themes, snapshot.themeWorldSlug]);

  const currentPack =
    orderedPacks.find((p) => p.slug === activePackSlug) ??
    orderedPacks[0] ??
    null;

  const availableFonts = useMemo(() => {
    if (fonts.length > 0) return fonts.map(fontFromCatalog);
    return DEFAULT_FONTS;
  }, [fonts]);

  function selectThemeWorld(world: CatalogThemeWorld) {
    setSnapshot((prev) =>
      resolveSnapshotFromThemeWorld(world, fonts, prev.placedStickers)
    );
  }

  function addStickerToCurrentFace(sticker: CatalogSticker) {
    setStickerLimitNotice(null);
    if (snapshot.placedStickers.length >= MAX_PLACED_STICKERS) {
      setStickerLimitNotice(
        `Maximum of ${MAX_PLACED_STICKERS} stickers per postcard reached. Remove one to add another.`
      );
      return;
    }
    const face: "front" | "back" = isFlipped ? "back" : "front";
    const maxZ = snapshot.placedStickers.reduce(
      (m, s) => Math.max(m, s.zIndex),
      0
    );
    const offset = (snapshot.placedStickers.length % 5) * 6;
    const placed: PlacedSticker = {
      id: `placed-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      stickerId: sticker.id,
      imageUrl: sticker.imageUrl,
      label: sticker.label,
      face,
      xPct: Math.min(82, 32 + offset),
      yPct: Math.min(82, 32 + offset),
      scale: sticker.defaultScale || 1,
      rotationDeg: sticker.defaultTiltDeg || 0,
      zIndex: maxZ + 1,
    };
    setSnapshot((prev) => ({
      ...prev,
      placedStickers: [...prev.placedStickers, placed],
    }));
    setSelectedStickerId(placed.id);
    setPreviewView("card");
  }

  function updatePlacedSticker(updated: PlacedSticker) {
    setSnapshot((prev) => ({
      ...prev,
      placedStickers: prev.placedStickers.map((s) =>
        s.id === updated.id ? updated : s
      ),
    }));
  }

  function deletePlacedSticker(id: string) {
    setStickerLimitNotice(null);
    setSnapshot((prev) => ({
      ...prev,
      placedStickers: prev.placedStickers.filter((s) => s.id !== id),
    }));
    setSelectedStickerId((cur) => (cur === id ? null : cur));
  }

  async function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const authToken = await getToken();
      const res = await uploadPhoto(file, authToken);
      setPhotoUrl(res.url);
    } catch (err) {
      setUploadError(
        err instanceof ApiError
          ? err.message
          : "Photo upload failed. Please use a JPEG, PNG, or WebP under 5 MB."
      );
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handlePublish(e: FormEvent) {
    e.preventDefault();
    setPublishError(null);

    if (!content.title.trim()) {
      setPublishError("Please enter a postcard title.");
      return;
    }
    if (!content.message.trim()) {
      setPublishError("Please write a message before publishing.");
      return;
    }

    setPublishing(true);
    try {
      const authToken = await getToken();
      const res = await createPostcard(
        {
          mode,
          theme: snapshot as unknown as Record<string, unknown>,
          content,
          photoUrl: photoUrl || undefined,
        },
        authToken
      );

      const origin =
        typeof window !== "undefined"
          ? window.location.origin
          : process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

      const shareUrl = `${origin}/p/${res.slug}`;
      const manageUrl = `${origin}/manage/${res.slug}`;
      const qrDataUrl = await QRCode.toDataURL(shareUrl, {
        width: 240,
        margin: 2,
        color: { dark: "#29221d", light: "#fcf9f2" },
      });

      setPublished({
        slug: res.slug,
        hostToken: res.hostToken,
        shareUrl,
        manageUrl,
        qrDataUrl,
      });
    } catch (err) {
      setPublishError(
        err instanceof ApiError
          ? err.message
          : "Could not publish postcard. Ensure you are signed in and the API server is running."
      );
    } finally {
      setPublishing(false);
    }
  }

  async function copyText(text: string, field: "share" | "manage") {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Clipboard may be unavailable
    }
  }

  if (published) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-14">
        <div className="rounded-2xl border border-[#d9ccb8] bg-[#fcf9f2] p-8 shadow-lg space-y-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#29221d] text-[#f7f3eb]">
              <Check className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-[#8b6b4a]">
                Postcard Sealed &amp; Ready
              </p>
              <h1 className="font-serif text-2xl text-[#29221d]">
                Your invitation is ready to share
              </h1>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-12 items-center">
            <div className="sm:col-span-5 flex flex-col items-center rounded-xl border border-[#e5dac9] bg-white p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={published.qrDataUrl}
                alt="QR code for your postcard link"
                className="h-44 w-44"
              />
              <a
                href={published.qrDataUrl}
                download={`postcard-${published.slug}.png`}
                className="mt-2 text-xs font-medium text-[#8b6b4a] underline underline-offset-4"
              >
                Download QR Code
              </a>
            </div>

            <div className="sm:col-span-7 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6c5b4b]">
                  Shareable Recipient Link
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={published.shareUrl}
                    className="w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-xs font-mono text-[#29221d]"
                  />
                  <button
                    type="button"
                    onClick={() => copyText(published.shareUrl, "share")}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#29221d] px-3 py-2 text-xs font-medium text-[#f7f3eb]"
                  >
                    {copiedField === "share" ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedField === "share" ? "Copied" : "Copy"}
                  </button>
                </div>
                <Link
                  href={`/p/${published.slug}`}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#a8382b] hover:underline"
                >
                  Open Recipient View <ExternalLink className="h-3 w-3" />
                </Link>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-amber-900">
                  Host RSVP Management
                </label>
                <p className="mt-0.5 text-[11px] text-amber-800">
                  Saved to your Partyholder Dashboard. View guest responses
                  anytime.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <Link
                    href={`/manage/${published.slug}`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-amber-900 hover:underline"
                  >
                    Open RSVP Manager <ExternalLink className="h-3 w-3" />
                  </Link>
                  <Link
                    href="/dashboard"
                    className="inline-flex items-center gap-1 text-xs font-medium text-amber-900 hover:underline"
                  >
                    All My Invitations →
                  </Link>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-[#e5dac9] pt-4 flex justify-between items-center">
            <button
              type="button"
              onClick={() => setPublished(null)}
              className="text-sm font-medium text-[#6c5b4b] hover:text-[#29221d]"
            >
              ← Create another postcard
            </button>
          </div>
        </div>
      </div>
    );
  }

  const { surface, envelope } = snapshot;

  return (
    <div className="min-h-screen bg-[#f7f3eb] text-[#29221d]">
      <header className="border-b border-[#e4dac8] bg-[#fcf9f2]/90 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <Link href="/" className="font-serif text-xl tracking-tight">
            Postcard Studio
          </Link>
          <nav className="flex items-center gap-3 text-xs font-medium">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#d9ccb8] bg-white px-3.5 py-1.5 hover:bg-[#f7f3eb]"
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              My Invitations
            </Link>
            {isAdmin && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#29221d] px-3.5 py-1.5 text-[#f7f3eb]"
              >
                <Shield className="h-3.5 w-3.5" />
                Backoffice
              </Link>
            )}
          </nav>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-6 py-8 lg:grid-cols-12">
        {/* Left: Authoring & Theme World controls */}
        <form
          onSubmit={handlePublish}
          className="lg:col-span-5 space-y-6 rounded-2xl border border-[#dfd4c1] bg-[#fcf9f2] p-6 shadow-xs"
        >
          {/* 1. Invitation mode */}
          <div>
            <span className="block text-xs font-semibold uppercase tracking-[0.18em] text-[#6c5b4b]">
              1. Invitation Mode
            </span>
            <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl bg-[#efe7da] p-1">
              {(
                [
                  { id: "personal", label: "Personal (1-to-1)", icon: Mail },
                  { id: "group", label: "Group (1-to-Many)", icon: Users },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = mode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMode(item.id)}
                    className={`relative flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                      active ? "text-[#f7f3eb]" : "text-[#5d4f43]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="studio-mode-pill"
                        className="absolute inset-0 rounded-lg bg-[#29221d]"
                        transition={{
                          type: "spring",
                          stiffness: 360,
                          damping: 28,
                        }}
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-1.5">
                      <Icon className="h-3.5 w-3.5" />
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Live Catalog Theme Worlds */}
          <div>
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#6c5b4b]">
              <Sparkles className="h-3.5 w-3.5" />
              2. Theme Worlds
            </span>
            {catalogLoading ? (
              <p className="mt-2 text-xs text-[#6c5b4b]">
                Loading live catalog...
              </p>
            ) : (
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                {themes.map((world) => {
                  const active = snapshot.themeWorldSlug === world.slug;
                  const cfg = (world.config ?? {}) as Partial<ThemeWorldConfig>;
                  const cardBg = cfg.surface?.cardBg || "#fcf9f2";
                  const textPrimary = cfg.surface?.textPrimary || "#29221d";
                  const textMuted = cfg.surface?.textMuted || "#6c5b4b";
                  return (
                    <button
                      key={world.id}
                      type="button"
                      onClick={() => selectThemeWorld(world)}
                      className={`relative rounded-xl border p-2.5 text-left transition-colors ${
                        active
                          ? "border-[#29221d] ring-1 ring-[#29221d]"
                          : "border-[#dfd4c1] hover:border-[#b5a48b]"
                      }`}
                      style={{ backgroundColor: cardBg }}
                    >
                      <p
                        className="text-xs font-semibold truncate"
                        style={{ color: textPrimary }}
                      >
                        {world.name}
                      </p>
                      <p
                        className="mt-0.5 line-clamp-1 text-[10px]"
                        style={{ color: textMuted }}
                      >
                        {world.tagline}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Fine-tune overrides */}
          <div className="space-y-3 rounded-xl border border-[#e6dccb] bg-[#f7f3eb]/60 p-4">
            <span className="block text-xs font-semibold uppercase tracking-[0.18em] text-[#6c5b4b]">
              3. Fine-Tune Style
            </span>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs">
                <span className="text-[#6c5b4b]">Font</span>
                <select
                  value={snapshot.font.slug}
                  onChange={(e) => {
                    const next = availableFonts.find(
                      (f) => f.slug === e.target.value
                    );
                    if (next) {
                      setSnapshot((prev) => ({ ...prev, font: next }));
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5 text-xs"
                >
                  {availableFonts.map((f) => (
                    <option key={f.slug} value={f.slug}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs">
                <span className="text-[#6c5b4b]">Frame Shape</span>
                <select
                  value={snapshot.layoutConfig.frameShape}
                  onChange={(e) =>
                    setSnapshot((prev) => ({
                      ...prev,
                      layoutConfig: {
                        ...prev.layoutConfig,
                        frameShape: e.target.value as FrameShape,
                      },
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5 text-xs"
                >
                  {FRAME_SHAPE_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs">
                <span className="text-[#6c5b4b]">Inner Border</span>
                <select
                  value={snapshot.layoutConfig.innerBorder}
                  onChange={(e) =>
                    setSnapshot((prev) => ({
                      ...prev,
                      layoutConfig: {
                        ...prev.layoutConfig,
                        innerBorder: e.target.value as InnerBorderStyle,
                      },
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5 text-xs"
                >
                  {INNER_BORDER_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs">
                <span className="text-[#6c5b4b]">Photo Placement</span>
                <select
                  value={snapshot.layoutConfig.photoPlacement}
                  onChange={(e) =>
                    setSnapshot((prev) => ({
                      ...prev,
                      layoutConfig: {
                        ...prev.layoutConfig,
                        photoPlacement: e.target.value as PhotoPlacement,
                      },
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5 text-xs"
                >
                  {PHOTO_PLACEMENT_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div>
              <span className="text-xs text-[#6c5b4b]">Motion Mood</span>
              <div className="mt-1 flex gap-2">
                {MOTION_MOOD_OPTIONS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setSnapshot((prev) => ({ ...prev, motionMood: m.id }))
                    }
                    className={`rounded-full px-3 py-1 text-xs font-medium border ${
                      snapshot.motionMood === m.id
                        ? "border-[#29221d] bg-[#29221d] text-[#f7f3eb]"
                        : "border-[#d9ccb8] bg-white text-[#5d4f43]"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 4. Both-Sides Cross-Pack Sticker Tray */}
          <div className="space-y-3 rounded-xl border border-[#e6dccb] bg-[#f7f3eb]/60 p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#6c5b4b]">
                <StickerIcon className="h-3.5 w-3.5" />
                4. Stickers ({snapshot.placedStickers.length}/
                {MAX_PLACED_STICKERS})
              </span>
              <span className="text-[11px] text-[#8b6b4a]">
                Drops onto {isFlipped ? "Back" : "Front"} face
              </span>
            </div>

            {orderedPacks.length === 0 ? (
              <p className="text-xs text-[#6c5b4b]">
                No published sticker packs yet. Admins can upload transparent
                sticker packs in the Backoffice.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {orderedPacks.map((pack) => (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => setActivePackSlug(pack.slug)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                        currentPack?.slug === pack.slug
                          ? "border-[#29221d] bg-[#29221d] text-[#f7f3eb]"
                          : "border-[#d9ccb8] bg-white text-[#5d4f43]"
                      }`}
                    >
                      {pack.name}
                    </button>
                  ))}
                </div>

                {currentPack && (
                  <div className="grid grid-cols-4 gap-2 pt-1">
                    {currentPack.stickers.map((stk) => (
                      <button
                        key={stk.id}
                        type="button"
                        onClick={() => addStickerToCurrentFace(stk)}
                        title={`Add ${stk.label} to ${isFlipped ? "back" : "front"}`}
                        className="flex flex-col items-center gap-1 rounded-lg border border-[#dfd4c1] bg-white p-2 hover:border-[#29221d] transition-colors"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={stk.imageUrl}
                          alt={stk.label}
                          className="h-10 w-10 object-contain"
                        />
                        <span className="text-[10px] truncate w-full text-center text-[#5d4f43]">
                          {stk.label}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            {stickerLimitNotice && (
              <p role="alert" className="text-xs text-amber-800">
                {stickerLimitNotice}
              </p>
            )}
          </div>

          {/* 5. Content fields */}
          <div className="space-y-3">
            <span className="block text-xs font-semibold uppercase tracking-[0.18em] text-[#6c5b4b]">
              5. Invitation Details
            </span>

            <label className="block text-xs">
              <span className="text-[#6c5b4b]">Title *</span>
              <input
                type="text"
                required
                maxLength={140}
                value={content.title}
                onChange={(e) =>
                  setContent((prev) => ({ ...prev, title: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-sm"
                placeholder="Rooftop Dinner / Sunday Coffee"
              />
            </label>

            <label className="block text-xs">
              <span className="text-[#6c5b4b]">Message *</span>
              <textarea
                required
                rows={3}
                maxLength={2000}
                value={content.message}
                onChange={(e) =>
                  setContent((prev) => ({ ...prev, message: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-sm"
                placeholder="Write a warm note for the back of your postcard..."
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs">
                <span className="text-[#6c5b4b]">From (Sender)</span>
                <input
                  type="text"
                  maxLength={100}
                  value={content.senderName}
                  onChange={(e) =>
                    setContent((prev) => ({
                      ...prev,
                      senderName: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-sm"
                />
              </label>

              <label className="block text-xs">
                <span className="text-[#6c5b4b]">
                  {mode === "personal" ? "To (Recipient)" : "Group Label"}
                </span>
                <input
                  type="text"
                  maxLength={100}
                  value={content.recipientName || ""}
                  onChange={(e) =>
                    setContent((prev) => ({
                      ...prev,
                      recipientName: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-sm"
                  placeholder={mode === "personal" ? "Sam" : "Friends & Family"}
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs">
                <span className="text-[#6c5b4b]">Date &amp; Time</span>
                <input
                  type="text"
                  maxLength={100}
                  value={content.eventDate || ""}
                  onChange={(e) =>
                    setContent((prev) => ({
                      ...prev,
                      eventDate: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-sm"
                  placeholder="Sat, Oct 18 · 7:00 PM"
                />
              </label>

              <label className="block text-xs">
                <span className="text-[#6c5b4b]">Location</span>
                <input
                  type="text"
                  maxLength={200}
                  value={content.location || ""}
                  onChange={(e) =>
                    setContent((prev) => ({
                      ...prev,
                      location: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-sm"
                  placeholder="42 Elm Street Roof"
                />
              </label>
            </div>

            {/* Photo Upload */}
            <div className="pt-1">
              <span className="block text-xs text-[#6c5b4b]">
                Front Photo (JPEG, PNG, WebP · max 5 MB · EXIF stripped)
              </span>
              <div className="mt-1.5 flex items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-xs font-medium hover:bg-[#f7f3eb]">
                  <ImagePlus className="h-4 w-4" />
                  {uploading ? "Sanitizing & Uploading..." : "Upload Photo"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoChange}
                    disabled={uploading}
                    className="hidden"
                  />
                </label>
                {photoUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoUrl("")}
                    className="inline-flex items-center gap-1 text-xs text-red-700 hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                )}
              </div>
              {uploadError && (
                <p className="mt-1.5 text-xs text-red-700" role="alert">
                  {uploadError}
                </p>
              )}
            </div>
          </div>

          {publishError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              {publishError}
            </div>
          )}

          <button
            type="submit"
            disabled={publishing || uploading}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#29221d] px-6 py-3.5 text-sm font-medium text-[#f7f3eb] shadow-sm transition-transform hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {publishing ? "Sealing & Publishing..." : "Publish & Get Share Link"}
          </button>
        </form>

        {/* Right: Live tactile preview with both-sides interactive StickerCanvas */}
        <div className="lg:col-span-7">
          <div
            className="sticky top-8 relative overflow-hidden rounded-2xl border border-[#dfd4c1] p-6 sm:p-10 transition-colors duration-300"
            style={{
              backgroundColor: surface.deskBg,
              backgroundImage: surface.deskTextureUrl
                ? `url("${surface.deskTextureUrl}")`
                : undefined,
              backgroundSize: "cover",
            }}
          >
            <AmbientLayer effect={snapshot.ambientEffect} />

            <div className="relative z-10 mb-6 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-full bg-black/10 p-1 backdrop-blur-xs">
                <button
                  type="button"
                  onClick={() => setPreviewView("card")}
                  className={`rounded-full px-3.5 py-1 text-xs font-medium ${
                    previewView === "card"
                      ? "bg-white text-[#29221d] shadow-xs"
                      : surface.isDark
                        ? "text-white/80"
                        : "text-[#29221d]/75"
                  }`}
                >
                  Postcard
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewView("envelope")}
                  className={`rounded-full px-3.5 py-1 text-xs font-medium ${
                    previewView === "envelope"
                      ? "bg-white text-[#29221d] shadow-xs"
                      : surface.isDark
                        ? "text-white/80"
                        : "text-[#29221d]/75"
                  }`}
                >
                  Envelope
                </button>
              </div>

              {previewView === "card" && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStickerId(null);
                    setIsFlipped((f) => !f);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3.5 py-1.5 text-xs font-medium text-[#29221d] shadow-xs hover:bg-white"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  {isFlipped ? "Show Front" : "Flip to Back"}
                </button>
              )}
            </div>

            <div className="relative z-10">
              {previewView === "card" ? (
                <FlippablePostcard
                  isFlipped={isFlipped}
                  motionMood={snapshot.motionMood}
                  front={
                    <PostcardFrontFace
                      theme={snapshot}
                      content={content}
                      photoUrl={photoUrl}
                      overlay={
                        <StickerCanvas
                          face="front"
                          stickers={snapshot.placedStickers}
                          motionMood={snapshot.motionMood}
                          editable={!isFlipped}
                          selectedId={selectedStickerId}
                          onSelect={setSelectedStickerId}
                          onChange={updatePlacedSticker}
                          onDelete={deletePlacedSticker}
                        />
                      }
                    />
                  }
                  back={
                    <PostcardBackFace
                      theme={snapshot}
                      content={content}
                      overlay={
                        <StickerCanvas
                          face="back"
                          stickers={snapshot.placedStickers}
                          motionMood={snapshot.motionMood}
                          editable={isFlipped}
                          selectedId={selectedStickerId}
                          onSelect={setSelectedStickerId}
                          onChange={updatePlacedSticker}
                          onDelete={deletePlacedSticker}
                        />
                      }
                    />
                  }
                />
              ) : (
                <div
                  className="mx-auto flex min-h-[340px] max-w-lg flex-col justify-between overflow-hidden rounded-xl border shadow-xl transition-colors duration-300"
                  style={{
                    backgroundColor: envelope.bodyBg,
                    borderColor: envelope.borderColor,
                    color: surface.isDark ? "#f7efe0" : "#29221d",
                  }}
                >
                  {envelope.stripeBorder && (
                    <div
                      className="h-2.5 w-full"
                      style={{
                        backgroundImage:
                          "repeating-linear-gradient(135deg, #b84035 0 12px, #f8f4ea 12px 20px, #264f73 20px 32px, #f8f4ea 32px 40px)",
                      }}
                    />
                  )}
                  <div
                    className="flex h-32 flex-col items-center justify-center border-b px-6 text-center"
                    style={{
                      backgroundColor: envelope.flapBg,
                      borderColor: envelope.borderColor,
                    }}
                  >
                    <p className="text-[11px] uppercase tracking-[0.22em] opacity-70">
                      {content.senderName
                        ? `From ${content.senderName}`
                        : "Sealed Stationery"}
                    </p>
                    {content.recipientName && (
                      <p className="mt-1 font-serif text-xl">
                        For {content.recipientName}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col items-center justify-center py-8">
                    <div
                      className="flex h-16 w-16 items-center justify-center rounded-full shadow-md"
                      style={{
                        backgroundColor: envelope.sealBg,
                        color: envelope.sealText,
                      }}
                    >
                      {envelope.waxSealIconUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={envelope.waxSealIconUrl}
                          alt="Wax seal emblem"
                          className="h-9 w-9 object-contain"
                        />
                      ) : (
                        <span className="font-serif text-[10px] uppercase tracking-[0.18em]">
                          Open
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
