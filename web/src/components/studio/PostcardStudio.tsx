"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import QRCode from "qrcode";
import {
  Check,
  Copy,
  ExternalLink,
  ImagePlus,
  Mail,
  RotateCw,
  Send,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import {
  ApiError,
  createPostcard,
  uploadPhoto,
  type PostcardContent,
  type PostcardMode,
} from "@/lib/api";
import {
  ACCENT_TOKENS,
  DEFAULT_THEME_RECIPE,
  ENVELOPE_TOKENS,
  LAYOUT_OPTIONS,
  MOTION_MOOD_OPTIONS,
  SURFACE_TOKENS,
  THEME_PRESETS,
  TYPOGRAPHY_TOKENS,
  type AccentId,
  type EnvelopeId,
  type SurfaceId,
  type ThemeRecipe,
  type TypographyId,
} from "@/lib/themes";
import { FlippablePostcard } from "@/components/stationery/FlippablePostcard";
import {
  PostcardBackFace,
  PostcardFrontFace,
} from "@/components/stationery/PostcardCardFaces";

interface PublishedResult {
  slug: string;
  hostToken: string;
  shareUrl: string;
  manageUrl: string;
  qrDataUrl: string;
}

export function PostcardStudio() {
  const [mode, setMode] = useState<PostcardMode>("personal");
  const [theme, setTheme] = useState<ThemeRecipe>(DEFAULT_THEME_RECIPE);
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

  const surface = SURFACE_TOKENS[theme.surface];
  const envelope = ENVELOPE_TOKENS[theme.envelope];

  function selectPreset(presetId: string) {
    const found = THEME_PRESETS.find((p) => p.id === presetId);
    if (found) {
      setTheme({ ...found.recipe, accents: [...found.recipe.accents] });
    }
  }

  function toggleAccent(accentId: AccentId) {
    setTheme((prev) => {
      const exists = prev.accents.includes(accentId);
      const nextAccents = exists
        ? prev.accents.filter((a) => a !== accentId)
        : [...prev.accents, accentId].slice(-3);
      return { ...prev, accents: nextAccents };
    });
  }

  async function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const res = await uploadPhoto(file);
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
      const res = await createPostcard({
        mode,
        theme,
        content,
        photoUrl: photoUrl || undefined,
      });

      const origin =
        typeof window !== "undefined"
          ? window.location.origin
          : process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

      const shareUrl = `${origin}/p/${res.slug}`;
      const manageUrl = `${origin}/manage/${res.slug}?token=${encodeURIComponent(res.hostToken)}`;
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
          : "Could not publish postcard. Ensure the API server is running."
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
      // Fallback ignored if clipboard is unavailable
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
                Postcard Sealed & Ready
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
                  Private Host Management Link
                </label>
                <p className="mt-0.5 text-[11px] text-amber-800">
                  Save this secret link to view RSVPs and guest notes. Anyone
                  with this link can view responses.
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={published.manageUrl}
                    className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs font-mono text-[#29221d]"
                  />
                  <button
                    type="button"
                    onClick={() => copyText(published.manageUrl, "manage")}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-medium text-amber-950"
                  >
                    {copiedField === "manage" ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedField === "manage" ? "Copied" : "Copy"}
                  </button>
                </div>
                <Link
                  href={`/manage/${published.slug}?token=${encodeURIComponent(published.hostToken)}`}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-amber-900 hover:underline"
                >
                  Open Host Dashboard <ExternalLink className="h-3 w-3" />
                </Link>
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

  return (
    <div className="min-h-screen bg-[#f7f3eb] text-[#29221d]">
      <header className="border-b border-[#e4dac8] bg-[#fcf9f2]/90 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <Link href="/" className="font-serif text-xl tracking-tight">
            Postcard Studio
          </Link>
          <span className="text-xs uppercase tracking-[0.2em] text-[#8b6b4a]">
            Zero-Signup Stationery
          </span>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-6 py-8 lg:grid-cols-12">
        {/* Left: Authoring & 6-layer customization controls */}
        <form
          onSubmit={handlePublish}
          className="lg:col-span-5 space-y-6 rounded-2xl border border-[#dfd4c1] bg-[#fcf9f2] p-6 shadow-xs"
        >
          {/* Invitation mode */}
          <div>
            <span className="block text-xs font-semibold uppercase tracking-[0.18em] text-[#6c5b4b]">
              1. Invitation Mode
            </span>
            <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl bg-[#efe7da] p-1">
              {(
                [
                  {
                    id: "personal",
                    label: "Personal (1-to-1)",
                    icon: Mail,
                  },
                  {
                    id: "group",
                    label: "Group (1-to-Many)",
                    icon: Users,
                  },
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
                        transition={{ type: "spring", stiffness: 360, damping: 28 }}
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

          {/* Curated presets */}
          <div>
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#6c5b4b]">
              <Sparkles className="h-3.5 w-3.5" />
              2. Curated Design Presets
            </span>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {THEME_PRESETS.map((preset) => {
                const active = theme.presetId === preset.id;
                const pSurface = SURFACE_TOKENS[preset.recipe.surface];
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => selectPreset(preset.id)}
                    className={`relative rounded-xl border p-2.5 text-left transition-colors ${
                      active
                        ? "border-[#29221d] ring-1 ring-[#29221d]"
                        : "border-[#dfd4c1] hover:border-[#b5a48b]"
                    }`}
                    style={{ backgroundColor: pSurface.cardBg }}
                  >
                    <p
                      className="text-xs font-semibold"
                      style={{ color: pSurface.textPrimary }}
                    >
                      {preset.name}
                    </p>
                    <p
                      className="mt-0.5 line-clamp-1 text-[10px]"
                      style={{ color: pSurface.textMuted }}
                    >
                      {preset.tagline}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Individual 6-layer overrides */}
          <div className="space-y-3 rounded-xl border border-[#e6dccb] bg-[#f7f3eb]/60 p-4">
            <span className="block text-xs font-semibold uppercase tracking-[0.18em] text-[#6c5b4b]">
              3. Fine-Tune Layers
            </span>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs">
                <span className="text-[#6c5b4b]">Surface</span>
                <select
                  value={theme.surface}
                  onChange={(e) =>
                    setTheme((prev) => ({
                      ...prev,
                      surface: e.target.value as SurfaceId,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5 text-xs"
                >
                  {Object.values(SURFACE_TOKENS).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs">
                <span className="text-[#6c5b4b]">Envelope</span>
                <select
                  value={theme.envelope}
                  onChange={(e) =>
                    setTheme((prev) => ({
                      ...prev,
                      envelope: e.target.value as EnvelopeId,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5 text-xs"
                >
                  {Object.values(ENVELOPE_TOKENS).map((env) => (
                    <option key={env.id} value={env.id}>
                      {env.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs">
                <span className="text-[#6c5b4b]">Layout</span>
                <select
                  value={theme.layout}
                  onChange={(e) =>
                    setTheme((prev) => ({
                      ...prev,
                      layout: e.target.value as ThemeRecipe["layout"],
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5 text-xs"
                >
                  {LAYOUT_OPTIONS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs">
                <span className="text-[#6c5b4b]">Typography</span>
                <select
                  value={theme.typography}
                  onChange={(e) =>
                    setTheme((prev) => ({
                      ...prev,
                      typography: e.target.value as TypographyId,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5 text-xs"
                >
                  {Object.values(TYPOGRAPHY_TOKENS).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Motion Mood */}
            <div>
              <span className="text-xs text-[#6c5b4b]">Motion Mood</span>
              <div className="mt-1 flex gap-2">
                {MOTION_MOOD_OPTIONS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setTheme((prev) => ({ ...prev, motionMood: m.id }))
                    }
                    className={`rounded-full px-3 py-1 text-xs font-medium border ${
                      theme.motionMood === m.id
                        ? "border-[#29221d] bg-[#29221d] text-[#f7f3eb]"
                        : "border-[#d9ccb8] bg-white text-[#5d4f43]"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Accents */}
            <div>
              <span className="text-xs text-[#6c5b4b]">
                Stamps & Stickers (up to 3)
              </span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {Object.values(ACCENT_TOKENS).map((acc) => {
                  const selected = theme.accents.includes(acc.id);
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => toggleAccent(acc.id)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        selected
                          ? "border-[#29221d] bg-[#29221d] text-[#f7f3eb]"
                          : "border-[#d9ccb8] bg-white text-[#5d4f43]"
                      }`}
                    >
                      {acc.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Content fields */}
          <div className="space-y-3">
            <span className="block text-xs font-semibold uppercase tracking-[0.18em] text-[#6c5b4b]">
              4. Invitation Details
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
                <span className="text-[#6c5b4b]">Date & Time</span>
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

        {/* Right: Live tactile preview */}
        <div className="lg:col-span-7">
          <div
            className="sticky top-8 rounded-2xl border border-[#dfd4c1] p-6 sm:p-10 transition-colors duration-300"
            style={{ backgroundColor: surface.deskBg }}
          >
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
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
                  onClick={() => setIsFlipped((f) => !f)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3.5 py-1.5 text-xs font-medium text-[#29221d] shadow-xs hover:bg-white"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  {isFlipped ? "Show Front" : "Flip to Back"}
                </button>
              )}
            </div>

            {previewView === "card" ? (
              <FlippablePostcard
                isFlipped={isFlipped}
                motionMood={theme.motionMood}
                front={
                  <PostcardFrontFace
                    theme={theme}
                    content={content}
                    photoUrl={photoUrl}
                  />
                }
                back={<PostcardBackFace theme={theme} content={content} />}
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
                    <p className="mt-1 font-serif text-2xl">
                      For {content.recipientName}
                    </p>
                  )}
                </div>
                <div className="flex flex-1 flex-col items-center justify-center py-8">
                  <div
                    className="flex h-16 w-16 items-center justify-center rounded-full font-serif text-[10px] uppercase tracking-[0.18em] shadow-md"
                    style={{
                      backgroundColor: envelope.sealBg,
                      color: envelope.sealText,
                    }}
                  >
                    Open
                  </div>
                  <p className="mt-3 text-xs opacity-65">
                    Recipient taps wax seal to unseal
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
