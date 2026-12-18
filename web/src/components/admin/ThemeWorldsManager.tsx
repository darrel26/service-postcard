"use client";

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Plus, Trash2, Upload } from "lucide-react";
import {
  ApiError,
  adminCreateTheme,
  adminDeleteTheme,
  adminListFonts,
  adminListStickerPacks,
  adminListThemes,
  adminUpdateTheme,
  adminUploadAudio,
  adminUploadImage,
  type CatalogFont,
  type CatalogStatus,
  type CatalogStickerPack,
  type CatalogThemeWorld,
} from "@/lib/api";
import {
  FALLBACK_SNAPSHOT,
  FRAME_SHAPE_OPTIONS,
  INNER_BORDER_OPTIONS,
  MOTION_MOOD_OPTIONS,
  PHOTO_PLACEMENT_OPTIONS,
  resolveSnapshotFromThemeWorld,
  type AmbientEffectKind,
  type FrameShape,
  type InnerBorderStyle,
  type MotionMood,
  type PhotoPlacement,
  type ThemeAudioKind,
  type ThemeWorldConfig,
} from "@/lib/themes";
import { useAppAuth } from "@/components/AppAuthContext";
import { PostcardFrontFace } from "@/components/stationery/PostcardCardFaces";

const EMPTY_CONFIG: ThemeWorldConfig = {
  surface: { ...FALLBACK_SNAPSHOT.surface },
  envelope: { ...FALLBACK_SNAPSHOT.envelope },
  layoutConfig: { ...FALLBACK_SNAPSHOT.layoutConfig },
  fontSlug: "serif-editorial",
  featuredPackSlugs: [],
  labels: { ...FALLBACK_SNAPSHOT.labels },
  ambientEffect: { kind: "none", color: "#ffffff", intensity: 0.3, count: 18 },
  audio: { kind: "none" },
  motionMood: "crisp",
};

export function ThemeWorldsManager() {
  const { getToken } = useAppAuth();
  const [themes, setThemes] = useState<CatalogThemeWorld[]>([]);
  const [fonts, setFonts] = useState<CatalogFont[]>([]);
  const [packs, setPacks] = useState<CatalogStickerPack[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [tagline, setTagline] = useState("");
  const [status, setStatus] = useState<CatalogStatus>("published");
  const [config, setConfig] = useState<ThemeWorldConfig>(EMPTY_CONFIG);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const tok = await getToken();
      const [tList, fList, pList] = await Promise.all([
        adminListThemes(tok),
        adminListFonts(tok),
        adminListStickerPacks(tok),
      ]);
      setThemes(tList);
      setFonts(fList);
      setPacks(pList);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to load theme worlds."
      );
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function resetForm() {
    setEditingId(null);
    setName("");
    setSlug("");
    setTagline("");
    setStatus("published");
    setConfig(EMPTY_CONFIG);
  }

  function startEdit(tw: CatalogThemeWorld) {
    const raw = (tw.config ?? {}) as Partial<ThemeWorldConfig>;
    setEditingId(tw.id);
    setName(tw.name);
    setSlug(tw.slug);
    setTagline(tw.tagline);
    setStatus(tw.status);
    setConfig({
      surface: { ...EMPTY_CONFIG.surface, ...(raw.surface ?? {}) },
      envelope: { ...EMPTY_CONFIG.envelope, ...(raw.envelope ?? {}) },
      layoutConfig: { ...EMPTY_CONFIG.layoutConfig, ...(raw.layoutConfig ?? {}) },
      fontSlug: raw.fontSlug || fonts[0]?.slug || "serif-editorial",
      featuredPackSlugs: raw.featuredPackSlugs ?? [],
      labels: { ...EMPTY_CONFIG.labels, ...(raw.labels ?? {}) },
      ambientEffect: {
        ...EMPTY_CONFIG.ambientEffect,
        ...(raw.ambientEffect ?? {}),
      },
      audio: { ...EMPTY_CONFIG.audio, ...(raw.audio ?? {}) },
      motionMood: raw.motionMood || "crisp",
    });
  }

  async function handleImageAssetUpload(
    e: ChangeEvent<HTMLInputElement>,
    field: "deskTextureUrl" | "cardTextureUrl" | "linerImageUrl" | "waxSealIconUrl" | "spriteUrl"
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingField(field);
    setError(null);
    try {
      const tok = await getToken();
      const res = await adminUploadImage(file, tok);
      setConfig((prev) => {
        if (field === "deskTextureUrl" || field === "cardTextureUrl") {
          return { ...prev, surface: { ...prev.surface, [field]: res.url } };
        }
        if (field === "linerImageUrl" || field === "waxSealIconUrl") {
          return { ...prev, envelope: { ...prev.envelope, [field]: res.url } };
        }
        return {
          ...prev,
          ambientEffect: { ...prev.ambientEffect, spriteUrl: res.url },
        };
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Asset upload failed.");
    } finally {
      setUploadingField(null);
      e.target.value = "";
    }
  }

  async function handleAudioUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingField("audioUrl");
    setError(null);
    try {
      const tok = await getToken();
      const res = await adminUploadAudio(file, tok);
      setConfig((prev) => ({
        ...prev,
        audio: {
          ...prev.audio,
          kind: "uploaded",
          audioUrl: res.url,
          title: prev.audio.title || file.name.replace(/\.[^.]+$/, ""),
        },
      }));
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Audio upload failed. Only MP3, OGG, or M4A up to 5 MB are allowed."
      );
    } finally {
      setUploadingField(null);
      e.target.value = "";
    }
  }

  function toggleFeaturedPack(packSlug: string) {
    setConfig((prev) => {
      const list = prev.featuredPackSlugs ?? [];
      const exists = list.includes(packSlug);
      return {
        ...prev,
        featuredPackSlugs: exists
          ? list.filter((s) => s !== packSlug)
          : [...list, packSlug],
      };
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const tok = await getToken();
      const payload = {
        slug: slug.trim().toLowerCase(),
        name: name.trim(),
        tagline: tagline.trim(),
        status,
        sortOrder: themes.length + 1,
        config: config as unknown as Record<string, unknown>,
      };
      if (editingId) {
        await adminUpdateTheme(editingId, payload, tok);
      } else {
        await adminCreateTheme(payload, tok);
      }
      resetForm();
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to save theme world."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      const tok = await getToken();
      await adminDeleteTheme(id, tok);
      if (editingId === id) resetForm();
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to delete theme world."
      );
    }
  }

  const previewSnapshot = resolveSnapshotFromThemeWorld(
    {
      id: editingId || "preview",
      slug: slug || "preview",
      name: name || "Theme Preview",
      tagline,
      status,
      sortOrder: 0,
      config: config as unknown as Record<string, unknown>,
    },
    fonts
  );

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      {/* Left: Editor Form */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-6 rounded-2xl border border-[#dfd4c1] bg-[#fcf9f2] p-6 space-y-5"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl">
            {editingId ? `Edit Theme: ${name}` : "Create Theme World"}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs underline text-[#6c5b4b]"
            >
              New Theme
            </button>
          )}
        </div>

        {/* Basic Info */}
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs">
            <span className="text-[#6c5b4b]">Theme Name *</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!editingId) {
                  setSlug(
                    e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, "-")
                      .replace(/^-|-$/g, "")
                  );
                }
              }}
              placeholder="Hong Kong Neon"
              className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs">
            <span className="text-[#6c5b4b]">Slug *</span>
            <input
              type="text"
              required
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="hong-kong-neon"
              className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-sm font-mono"
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <label className="col-span-2 block text-xs">
            <span className="text-[#6c5b4b]">Tagline</span>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Midnight neon rain and nostalgic dim sum"
              className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs">
            <span className="text-[#6c5b4b]">Status</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as CatalogStatus)}
              className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-sm"
            >
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
          </label>
        </div>

        {/* Surface & Envelope Colors */}
        <div className="space-y-3 rounded-xl border border-[#e5dac9] bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6c5b4b]">
            Surface &amp; Envelope Palette
          </p>
          <div className="grid grid-cols-3 gap-2.5 text-xs">
            {(
              [
                ["deskBg", "Desk BG"],
                ["cardBg", "Card BG"],
                ["cardBorder", "Card Border"],
                ["textPrimary", "Primary Text"],
                ["textMuted", "Muted Text"],
                ["accentColor", "Accent"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2">
                <input
                  type="color"
                  value={config.surface[key]}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      surface: { ...prev.surface, [key]: e.target.value },
                    }))
                  }
                  className="h-7 w-7 rounded border border-[#d9ccb8]"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-[#efe7da] text-xs">
            {(
              [
                ["bodyBg", "Env Body"],
                ["flapBg", "Env Flap"],
                ["sealBg", "Wax Seal"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2">
                <input
                  type="color"
                  value={config.envelope[key]}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      envelope: { ...prev.envelope, [key]: e.target.value },
                    }))
                  }
                  className="h-7 w-7 rounded border border-[#d9ccb8]"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          {/* Asset uploads for textures, liner, wax seal emblem */}
          <div className="flex flex-wrap gap-2 pt-2 border-t border-[#efe7da]">
            {(
              [
                ["cardTextureUrl", "Paper Texture"],
                ["deskTextureUrl", "Desk Texture"],
                ["linerImageUrl", "Envelope Liner"],
                ["waxSealIconUrl", "Wax Emblem"],
              ] as const
            ).map(([field, label]) => (
              <label
                key={field}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#d9ccb8] px-3 py-1 text-[11px] hover:bg-[#f7f3eb]"
              >
                <Upload className="h-3 w-3" />
                {uploadingField === field ? "Uploading..." : label}
                <input
                  type="file"
                  accept="image/png,image/webp,image/jpeg"
                  onChange={(e) => handleImageAssetUpload(e, field)}
                  className="hidden"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Layout, Font, Mood & Labels */}
        <div className="grid grid-cols-2 gap-3 text-xs">
          <label className="block">
            <span className="text-[#6c5b4b]">Default Font</span>
            <select
              value={config.fontSlug || ""}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, fontSlug: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5"
            >
              {fonts.map((f) => (
                <option key={f.id} value={f.slug}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[#6c5b4b]">Motion Mood</span>
            <select
              value={config.motionMood}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  motionMood: e.target.value as MotionMood,
                }))
              }
              className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5"
            >
              {MOTION_MOOD_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[#6c5b4b]">Frame Shape</span>
            <select
              value={config.layoutConfig.frameShape}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  layoutConfig: {
                    ...prev.layoutConfig,
                    frameShape: e.target.value as FrameShape,
                  },
                }))
              }
              className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5"
            >
              {FRAME_SHAPE_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[#6c5b4b]">Inner Border</span>
            <select
              value={config.layoutConfig.innerBorder}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  layoutConfig: {
                    ...prev.layoutConfig,
                    innerBorder: e.target.value as InnerBorderStyle,
                  },
                }))
              }
              className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5"
            >
              {INNER_BORDER_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[#6c5b4b]">Photo Placement</span>
            <select
              value={config.layoutConfig.photoPlacement}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  layoutConfig: {
                    ...prev.layoutConfig,
                    photoPlacement: e.target.value as PhotoPlacement,
                  },
                }))
              }
              className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5"
            >
              {PHOTO_PLACEMENT_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[#6c5b4b]">Front Badge Label</span>
            <input
              type="text"
              value={config.labels.frontBadge || ""}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  labels: { ...prev.labels, frontBadge: e.target.value },
                }))
              }
              placeholder="HONG KONG"
              className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5"
            />
          </label>
        </div>

        {/* Custom Copy Labels */}
        <div className="grid grid-cols-3 gap-2.5 text-xs">
          <label className="block">
            <span className="text-[#6c5b4b]">Air Mail Label</span>
            <input
              type="text"
              value={config.labels.airMail}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  labels: { ...prev.labels, airMail: e.target.value },
                }))
              }
              className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5"
            />
          </label>
          <label className="block">
            <span className="text-[#6c5b4b]">Header Label</span>
            <input
              type="text"
              value={config.labels.correspondence}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  labels: { ...prev.labels, correspondence: e.target.value },
                }))
              }
              className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5"
            />
          </label>
          <label className="block">
            <span className="text-[#6c5b4b]">Stamp Box</span>
            <input
              type="text"
              value={config.labels.stampLabel}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  labels: { ...prev.labels, stampLabel: e.target.value },
                }))
              }
              className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5"
            />
          </label>
        </div>

        {/* Featured Sticker Packs */}
        {packs.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-xs text-[#6c5b4b]">Featured Sticker Packs</span>
            <div className="flex flex-wrap gap-1.5">
              {packs.map((p) => {
                const selected = (config.featuredPackSlugs ?? []).includes(p.slug);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleFeaturedPack(p.slug)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] ${
                      selected
                        ? "border-[#29221d] bg-[#29221d] text-[#f7f3eb]"
                        : "border-[#d9ccb8] bg-white"
                    }`}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Ambient Effect & Audio */}
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#e5dac9] bg-white p-4 text-xs">
          <div className="space-y-2">
            <label className="block">
              <span className="font-semibold text-[#6c5b4b]">Ambient Effect</span>
              <select
                value={config.ambientEffect.kind}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    ambientEffect: {
                      ...prev.ambientEffect,
                      kind: e.target.value as AmbientEffectKind,
                    },
                  }))
                }
                className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5"
              >
                <option value="none">None</option>
                <option value="falling-particles">Falling Particles (Snow/Petals)</option>
                <option value="twinkling-field">Twinkling Stars</option>
                <option value="soft-glow">Soft Glow Aura</option>
              </select>
            </label>
            {config.ambientEffect.kind !== "none" && (
              <label className="flex items-center gap-2">
                <input
                  type="color"
                  value={config.ambientEffect.color || "#ffffff"}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      ambientEffect: {
                        ...prev.ambientEffect,
                        color: e.target.value,
                      },
                    }))
                  }
                  className="h-6 w-6 rounded border"
                />
                <span>Effect Color</span>
              </label>
            )}
          </div>

          <div className="space-y-2">
            <label className="block">
              <span className="font-semibold text-[#6c5b4b]">Theme Audio</span>
              <select
                value={config.audio.kind}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    audio: {
                      ...prev.audio,
                      kind: e.target.value as ThemeAudioKind,
                    },
                  }))
                }
                className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5"
              >
                <option value="none">None</option>
                <option value="spotify">Spotify Track (Embedded Player)</option>
                <option value="uploaded">Uploaded R2 Track (Auto-play on Seal)</option>
              </select>
            </label>
            {config.audio.kind === "spotify" && (
              <input
                type="url"
                value={config.audio.spotifyUrl || ""}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    audio: { ...prev.audio, spotifyUrl: e.target.value },
                  }))
                }
                placeholder="https://open.spotify.com/track/..."
                className="w-full rounded-lg border border-[#d9ccb8] px-2.5 py-1.5 font-mono text-[11px]"
              />
            )}
            {config.audio.kind === "uploaded" && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#d9ccb8] px-3 py-1 text-[11px] hover:bg-[#f7f3eb]">
                <Upload className="h-3 w-3" />
                {uploadingField === "audioUrl" ? "Uploading..." : "Upload MP3/OGG/M4A"}
                <input
                  type="file"
                  accept="audio/mpeg,audio/ogg,audio/mp4,.mp3,.ogg,.m4a"
                  onChange={handleAudioUpload}
                  className="hidden"
                />
              </label>
            )}
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs text-red-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={saving || Boolean(uploadingField)}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#29221d] px-5 py-3 text-xs font-medium text-[#f7f3eb] disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          {saving
            ? "Saving..."
            : editingId
              ? "Update Theme World"
              : "Save Theme World"}
        </button>
      </form>

      {/* Right: Live Preview + Existing Theme Worlds List */}
      <div className="lg:col-span-6 space-y-6">
        <div
          className="rounded-2xl border border-[#dfd4c1] p-6"
          style={{ backgroundColor: previewSnapshot.surface.deskBg }}
        >
          <p
            className="mb-3 text-[10px] uppercase tracking-[0.2em]"
            style={{ color: previewSnapshot.surface.textMuted }}
          >
            Live Theme World Preview
          </p>
          <PostcardFrontFace
            theme={previewSnapshot}
            content={{
              title: name || "Midnight Dim Sum",
              message: "Join us for an unforgettable evening.",
              senderName: "Postcard Studio",
              eventDate: "Friday · 8:00 PM",
              location: "Central Harbour",
            }}
          />
        </div>

        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-[#6c5b4b]">
            All Theme Worlds ({themes.length})
          </h3>
          {loading ? (
            <p className="text-xs text-[#6c5b4b]">Loading themes...</p>
          ) : (
            themes.map((tw) => (
              <div
                key={tw.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#dfd4c1] bg-[#fcf9f2] p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm">{tw.name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] uppercase ${
                        tw.status === "published"
                          ? "bg-emerald-100 text-emerald-800"
                          : tw.status === "draft"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-stone-200 text-stone-700"
                      }`}
                    >
                      {tw.status}
                    </span>
                  </div>
                  <p className="text-xs text-[#6c5b4b]">
                    /{tw.slug} · {tw.tagline}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => startEdit(tw)}
                    className="rounded-full border border-[#d9ccb8] bg-white px-3 py-1 text-xs hover:bg-[#f7f3eb]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(tw.id)}
                    aria-label={`Delete ${tw.name}`}
                    className="rounded-full border border-red-200 bg-white p-1.5 text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
