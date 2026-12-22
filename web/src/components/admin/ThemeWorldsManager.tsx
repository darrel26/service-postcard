"use client";

import {
  useCallback,
  useEffect,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import { ChevronDown, Plus, RotateCcw, Trash2, Upload, X } from "lucide-react";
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
  DEFAULT_REVEAL_BEATS_MS,
  FALLBACK_SNAPSHOT,
  FRAME_SHAPE_OPTIONS,
  INNER_BORDER_OPTIONS,
  MOTION_MOOD_OPTIONS,
  PHOTO_PLACEMENT_OPTIONS,
  REVEAL_BREAK_EFFECT_OPTIONS,
  REVEAL_CAMERA_MOVE_OPTIONS,
  REVEAL_SIGNATURE_MOMENT_OPTIONS,
  getAccessibleInk,
  normalizeRevealScene,
  resolveSnapshotFromThemeWorld,
  type AmbientEffectKind,
  type FrameShape,
  type InnerBorderStyle,
  type MotionMood,
  type PhotoPlacement,
  type RevealBreakEffect,
  type RevealCameraMove,
  type RevealLayerEnterFrom,
  type RevealSceneConfig,
  type RevealSignatureMoment,
  type ThemeAudioKind,
  type ThemeWorldConfig,
} from "@/lib/themes";
import { useAppAuth } from "@/components/AppAuthContext";
import { AmbientLayer } from "@/components/stationery/AmbientLayer";
import { EnvelopeScene } from "@/components/stationery/EnvelopeScene";
import {
  TheatricalRevealScene,
  type TheatricalBeat,
} from "@/components/stationery/TheatricalRevealScene";
import {
  PostcardBackFace,
  PostcardFrontFace,
} from "@/components/stationery/PostcardCardFaces";
import { ThemeAudioPlayer } from "@/components/stationery/ThemeAudioPlayer";

type FormSectionId = "identity" | "colors" | "typography" | "ambient" | "reveal";
type PreviewFace = "front" | "back" | "envelope" | "theatrical";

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

interface AccordionSectionProps {
  id: FormSectionId;
  title: string;
  summary: string;
  isOpen: boolean;
  onToggle: (id: FormSectionId) => void;
  children: ReactNode;
}

function AccordionSection({
  id,
  title,
  summary,
  isOpen,
  onToggle,
  children,
}: AccordionSectionProps) {
  const panelId = `theme-section-panel-${id}`;
  return (
    <div className="rounded-xl border border-[#e5dac9] bg-white overflow-hidden">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => onToggle(id)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#fcf9f2] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#8b6b4a]"
      >
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#29221d]">
            {title}
          </p>
          <p className="mt-0.5 text-[11px] text-[#6c5b4b] truncate">{summary}</p>
        </div>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-[#6c5b4b] transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>
      {isOpen && (
        <div
          id={panelId}
          className="border-t border-[#efe7da] px-4 py-4 space-y-4"
        >
          {children}
        </div>
      )}
    </div>
  );
}

export function ThemeWorldsManager() {
  const { getToken } = useAppAuth();
  const [themes, setThemes] = useState<CatalogThemeWorld[]>([]);
  const [fonts, setFonts] = useState<CatalogFont[]>([]);
  const [packs, setPacks] = useState<CatalogStickerPack[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [tagline, setTagline] = useState("");
  const [status, setStatus] = useState<CatalogStatus>("published");
  const [config, setConfig] = useState<ThemeWorldConfig>(EMPTY_CONFIG);

  const [openSections, setOpenSections] = useState<Record<FormSectionId, boolean>>({
    identity: true,
    colors: false,
    typography: false,
    ambient: false,
    reveal: false,
  });

  const [previewFace, setPreviewFace] = useState<PreviewFace>("front");
  const [previewUnsealed, setPreviewUnsealed] = useState(false);
  const [previewBeat, setPreviewBeat] = useState<TheatricalBeat>("sealed");
  const [previewReducedMotion, setPreviewReducedMotion] = useState(false);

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

  function toggleSection(id: FormSectionId) {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  }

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
      revealScene: normalizeRevealScene(raw.revealScene) ?? undefined,
    });
  }

  async function handleImageAssetUpload(
    e: ChangeEvent<HTMLInputElement>,
    field:
      | "deskTextureUrl"
      | "cardTextureUrl"
      | "linerImageUrl"
      | "waxSealIconUrl"
      | "spriteUrl"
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

  function handleRemoveImageAsset(
    field: "deskTextureUrl" | "cardTextureUrl" | "linerImageUrl" | "waxSealIconUrl"
  ) {
    setConfig((prev) => {
      if (field === "deskTextureUrl" || field === "cardTextureUrl") {
        return { ...prev, surface: { ...prev.surface, [field]: "" } };
      }
      return { ...prev, envelope: { ...prev.envelope, [field]: "" } };
    });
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

  function handleRemoveAudio() {
    setConfig((prev) => ({
      ...prev,
      audio: {
        ...prev.audio,
        audioUrl: "",
      },
    }));
  }

  function enableRevealScene() {
    setConfig((prev) => ({
      ...prev,
      revealScene: prev.revealScene ?? {
        version: 1,
        direction: "",
        durationMs: 4000,
        breakEffect: "paper-part",
        cameraMove: "push-through",
        signatureMoment: "parallax-glide",
        layers: [{ id: "layer-1", imageUrl: "", depth: 0, enterFrom: "center", opacity: 1 }],
        beatDurationsMs: { ...DEFAULT_REVEAL_BEATS_MS },
      },
    }));
  }

  function disableRevealScene() {
    setConfig((prev) => {
      const next = { ...prev };
      delete next.revealScene;
      return next;
    });
  }

  function updateRevealScene(updater: (rs: RevealSceneConfig) => RevealSceneConfig) {
    setConfig((prev) => {
      if (!prev.revealScene) return prev;
      return { ...prev, revealScene: updater(prev.revealScene) };
    });
  }

  async function handleRevealLayerUpload(
    layerIdx: number,
    e: ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fieldKey = `revealLayer-${layerIdx}`;
    setUploadingField(fieldKey);
    setError(null);
    try {
      const tok = await getToken();
      const res = await adminUploadImage(file, tok);
      updateRevealScene((rs) => ({
        ...rs,
        layers: rs.layers.map((l, idx) =>
          idx === layerIdx ? { ...l, imageUrl: res.url } : l
        ),
      }));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Scene layer image upload failed."
      );
    } finally {
      setUploadingField(null);
      e.target.value = "";
    }
  }

  async function handleRevealSfxUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingField("revealSfxUrl");
    setError(null);
    try {
      const tok = await getToken();
      const res = await adminUploadAudio(file, tok);
      updateRevealScene((rs) => ({
        ...rs,
        sfxAudioUrl: res.url,
        sfxTitle: rs.sfxTitle || file.name.replace(/\.[^.]+$/, ""),
      }));
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Reveal SFX upload failed. Only MP3, OGG, or M4A up to 5 MB are allowed."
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
    if (!name.trim() || !slug.trim()) {
      setOpenSections((prev) => ({ ...prev, identity: true }));
      setError("Theme name and slug are required.");
      return;
    }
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
    setDeletingId(id);
    setError(null);
    try {
      const tok = await getToken();
      await adminDeleteTheme(id, tok);
      if (editingId === id) resetForm();
      setConfirmDeleteId(null);
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to delete theme world."
      );
    } finally {
      setDeletingId(null);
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

  const previewContent = {
    title: name || "Midnight Dim Sum",
    message: "Join us for an unforgettable evening under lantern light.",
    senderName: "Postcard Studio",
    recipientName: "Dear Friend",
    eventDate: "Friday · 8:00 PM",
    location: "Central Harbour",
  };

  const previewDeskInk = getAccessibleInk(
    config.surface.deskBg,
    "#fcf9f2",
    "#29221d"
  );

  const imageAssets = [
    {
      field: "cardTextureUrl" as const,
      label: "Paper Texture",
      value: config.surface.cardTextureUrl,
    },
    {
      field: "deskTextureUrl" as const,
      label: "Desk Texture",
      value: config.surface.deskTextureUrl,
    },
    {
      field: "linerImageUrl" as const,
      label: "Envelope Liner",
      value: config.envelope.linerImageUrl,
    },
    {
      field: "waxSealIconUrl" as const,
      label: "Wax Emblem",
      value: config.envelope.waxSealIconUrl,
    },
  ];

  const uploadedAssetCount = imageAssets.filter((a) => Boolean(a.value)).length;

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      {/* Left: Editor Form */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-6 rounded-2xl border border-[#dfd4c1] bg-[#fcf9f2] p-6 space-y-4 h-fit"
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

        {/* Section 1: Identity */}
        <AccordionSection
          id="identity"
          title="1. Identity"
          summary={
            name
              ? `${name} · /${slug || "slug"} · ${status}`
              : "Name, slug, tagline, and publish status"
          }
          isOpen={openSections.identity}
          onToggle={toggleSection}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="sm:col-span-2 block text-xs">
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
        </AccordionSection>

        {/* Section 2: Colors & Textures */}
        <AccordionSection
          id="colors"
          title="2. Colors & Textures"
          summary={`Surface & envelope palette · ${uploadedAssetCount} texture/emblem asset${
            uploadedAssetCount === 1 ? "" : "s"
          }`}
          isOpen={openSections.colors}
          onToggle={toggleSection}
        >
          <div className="space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6c5b4b]">
              Surface Palette
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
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

            <label className="inline-flex items-center gap-2 text-xs text-[#29221d] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(config.surface.isDark)}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    surface: { ...prev.surface, isDark: e.target.checked },
                  }))
                }
                className="h-4 w-4 rounded border-[#d9ccb8] accent-[#29221d]"
              />
              <span>Dark theme surface</span>
            </label>
          </div>

          <div className="space-y-3 border-t border-[#efe7da] pt-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6c5b4b]">
              Envelope &amp; Wax Seal
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              {(
                [
                  ["bodyBg", "Env Body"],
                  ["flapBg", "Env Flap"],
                  ["borderColor", "Env Border"],
                  ["sealBg", "Wax Seal"],
                  ["sealText", "Seal Text"],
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

            <label className="inline-flex items-center gap-2 text-xs text-[#29221d] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(config.envelope.stripeBorder)}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    envelope: {
                      ...prev.envelope,
                      stripeBorder: e.target.checked,
                    },
                  }))
                }
                className="h-4 w-4 rounded border-[#d9ccb8] accent-[#29221d]"
              />
              <span>Air-mail stripe border</span>
            </label>
          </div>

          {/* Asset uploads for textures, liner, wax seal emblem */}
          <div className="space-y-2.5 border-t border-[#efe7da] pt-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6c5b4b]">
              Textures, Liner &amp; Emblem
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {imageAssets.map(({ field, label, value }) => (
                <div
                  key={field}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#efe7da] bg-[#fcf9f2] px-2.5 py-2"
                >
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#d9ccb8] bg-white px-2.5 py-1 text-[11px] font-medium hover:bg-[#f7f3eb] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#8b6b4a]">
                    <Upload className="h-3 w-3" />
                    {uploadingField === field ? "Uploading..." : label}
                    <input
                      type="file"
                      accept="image/png,image/webp,image/jpeg"
                      onChange={(e) => handleImageAssetUpload(e, field)}
                      disabled={uploadingField === field}
                      className="sr-only"
                    />
                  </label>

                  {value && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-800">
                      Uploaded
                      <button
                        type="button"
                        onClick={() => handleRemoveImageAsset(field)}
                        aria-label={`Remove ${label}`}
                        className="ml-0.5 inline-flex items-center gap-0.5 rounded-full px-1 py-0.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                        Remove
                      </button>
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </AccordionSection>

        {/* Section 3: Typography, Layout & Labels */}
        <AccordionSection
          id="typography"
          title="3. Typography, Layout & Labels"
          summary={`${config.layoutConfig.frameShape} · ${config.motionMood} motion · ${
            config.featuredPackSlugs?.length ?? 0
          } sticker packs`}
          isOpen={openSections.typography}
          onToggle={toggleSection}
        >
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs border-t border-[#efe7da] pt-3">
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

          {packs.length > 0 && (
            <div className="space-y-1.5 border-t border-[#efe7da] pt-3">
              <span className="text-xs text-[#6c5b4b]">
                Featured Sticker Packs
              </span>
              <div className="flex flex-wrap gap-1.5">
                {packs.map((p) => {
                  const selected = (config.featuredPackSlugs ?? []).includes(
                    p.slug
                  );
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleFeaturedPack(p.slug)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] cursor-pointer ${
                        selected
                          ? "border-[#29221d] bg-[#29221d] text-[#f7f3eb]"
                          : "border-[#d9ccb8] bg-white hover:bg-[#f7f3eb]"
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </AccordionSection>

        {/* Section 4: Ambient & Audio */}
        <AccordionSection
          id="ambient"
          title="4. Ambient & Audio"
          summary={`Ambient: ${config.ambientEffect.kind} · Audio: ${config.audio.kind}`}
          isOpen={openSections.ambient}
          onToggle={toggleSection}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
            <div className="space-y-2.5">
              <label className="block">
                <span className="font-semibold text-[#6c5b4b]">
                  Ambient Effect
                </span>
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
                  <option value="falling-particles">
                    Falling Particles (Snow/Petals)
                  </option>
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
                    className="h-6 w-6 rounded border border-[#d9ccb8]"
                  />
                  <span>Effect Color</span>
                </label>
              )}
            </div>

            <div className="space-y-2.5">
              <label className="block">
                <span className="font-semibold text-[#6c5b4b]">
                  Theme Audio
                </span>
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
                  <option value="uploaded">
                    Uploaded R2 Track (Auto-play on Seal)
                  </option>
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
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#d9ccb8] bg-white px-3 py-1 text-[11px] font-medium hover:bg-[#f7f3eb] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#8b6b4a]">
                    <Upload className="h-3 w-3" />
                    {uploadingField === "audioUrl"
                      ? "Uploading..."
                      : "Upload MP3/OGG/M4A"}
                    <input
                      type="file"
                      accept="audio/mpeg,audio/ogg,audio/mp4,.mp3,.ogg,.m4a"
                      onChange={handleAudioUpload}
                      disabled={uploadingField === "audioUrl"}
                      className="sr-only"
                    />
                  </label>
                  {config.audio.audioUrl && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-800">
                      Uploaded
                      <button
                        type="button"
                        onClick={handleRemoveAudio}
                        aria-label="Remove uploaded audio"
                        className="ml-0.5 inline-flex items-center gap-0.5 rounded-full px-1 py-0.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                        Remove
                      </button>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </AccordionSection>

        {/* Section 5: Theatrical Reveal Scene (Optional) */}
        <AccordionSection
          id="reveal"
          title="5. Theatrical Reveal Scene"
          summary={
            config.revealScene
              ? `${config.revealScene.cameraMove} · ${config.revealScene.layers.length} layer(s)`
              : "Standard envelope reveal (no custom scene)"
          }
          isOpen={openSections.reveal}
          onToggle={toggleSection}
        >
          {!config.revealScene ? (
            <div className="space-y-2.5 text-xs">
              <p className="text-[#6c5b4b]">
                Configure an optional ~4-second directed reveal scene (up to 4
                parallax art layers and optional SFX) so published postcards in
                this Theme World pick up the theatrical opening automatically.
              </p>
              <button
                type="button"
                onClick={enableRevealScene}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#d9ccb8] bg-[#fcf9f2] px-3.5 py-1.5 text-xs font-medium hover:bg-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Enable Theatrical Reveal Scene
              </button>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6c5b4b]">
                  5-Beat Directed Scene
                </span>
                <button
                  type="button"
                  onClick={disableRevealScene}
                  className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  Remove Scene
                </button>
              </div>

              <label className="block">
                <span className="text-[#6c5b4b]">
                  Scene Direction (1 sentence)
                </span>
                <input
                  type="text"
                  maxLength={240}
                  value={config.revealScene.direction}
                  onChange={(e) =>
                    updateRevealScene((rs) => ({
                      ...rs,
                      direction: e.target.value,
                    }))
                  }
                  placeholder="e.g. Frost spreads, then a window opens onto a firelit room."
                  className="mt-1 w-full rounded-lg border border-[#d9ccb8] px-2.5 py-1.5"
                />
              </label>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <label className="block">
                  <span className="text-[#6c5b4b]">Break Effect</span>
                  <select
                    value={config.revealScene.breakEffect}
                    onChange={(e) =>
                      updateRevealScene((rs) => ({
                        ...rs,
                        breakEffect: e.target.value as RevealBreakEffect,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2 py-1.5"
                  >
                    {REVEAL_BREAK_EFFECT_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[#6c5b4b]">Camera Move</span>
                  <select
                    value={config.revealScene.cameraMove}
                    onChange={(e) =>
                      updateRevealScene((rs) => ({
                        ...rs,
                        cameraMove: e.target.value as RevealCameraMove,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2 py-1.5"
                  >
                    {REVEAL_CAMERA_MOVE_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[#6c5b4b]">Signature Moment</span>
                  <select
                    value={config.revealScene.signatureMoment}
                    onChange={(e) =>
                      updateRevealScene((rs) => ({
                        ...rs,
                        signatureMoment: e.target
                          .value as RevealSignatureMoment,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-2 py-1.5"
                  >
                    {REVEAL_SIGNATURE_MOMENT_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-2 border-t border-[#efe7da] pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6c5b4b]">
                    Parallax Art Layers ({config.revealScene.layers.length}/4)
                  </span>
                  {config.revealScene.layers.length < 4 && (
                    <button
                      type="button"
                      onClick={() =>
                        updateRevealScene((rs) => ({
                          ...rs,
                          layers: [
                            ...rs.layers,
                            {
                              id: `layer-${rs.layers.length + 1}`,
                              imageUrl: "",
                              depth: Math.min(3, rs.layers.length),
                              enterFrom: "center",
                              opacity: 1,
                            },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-1 rounded-full border border-[#d9ccb8] bg-[#fcf9f2] px-2.5 py-1 text-[11px] font-medium hover:bg-white cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      Add Layer
                    </button>
                  )}
                </div>

                {config.revealScene.layers.map((layer, idx) => (
                  <div
                    key={`${layer.id}-${idx}`}
                    className="rounded-lg border border-[#efe7da] bg-[#fcf9f2] p-2.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={layer.id}
                        aria-label={`Layer ${idx + 1} ID`}
                        onChange={(e) =>
                          updateRevealScene((rs) => ({
                            ...rs,
                            layers: rs.layers.map((l, i) =>
                              i === idx ? { ...l, id: e.target.value } : l
                            ),
                          }))
                        }
                        placeholder="layer-id"
                        className="w-28 rounded border border-[#d9ccb8] bg-white px-2 py-1 font-mono text-[11px]"
                      />
                      <select
                        value={layer.depth}
                        aria-label={`Layer ${idx + 1} depth`}
                        onChange={(e) =>
                          updateRevealScene((rs) => ({
                            ...rs,
                            layers: rs.layers.map((l, i) =>
                              i === idx
                                ? { ...l, depth: Number(e.target.value) }
                                : l
                            ),
                          }))
                        }
                        className="rounded border border-[#d9ccb8] bg-white px-2 py-1 text-[11px]"
                      >
                        <option value={0}>Depth 0 (Far)</option>
                        <option value={1}>Depth 1</option>
                        <option value={2}>Depth 2</option>
                        <option value={3}>Depth 3 (Front)</option>
                      </select>
                      <select
                        value={layer.enterFrom || "center"}
                        aria-label={`Layer ${idx + 1} enter direction`}
                        onChange={(e) =>
                          updateRevealScene((rs) => ({
                            ...rs,
                            layers: rs.layers.map((l, i) =>
                              i === idx
                                ? {
                                    ...l,
                                    enterFrom: e.target
                                      .value as RevealLayerEnterFrom,
                                  }
                                : l
                            ),
                          }))
                        }
                        className="rounded border border-[#d9ccb8] bg-white px-2 py-1 text-[11px]"
                      >
                        <option value="center">Center</option>
                        <option value="left">From Left</option>
                        <option value="right">From Right</option>
                        <option value="top">From Top</option>
                        <option value="bottom">From Bottom</option>
                      </select>
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#d9ccb8] bg-white px-2.5 py-1 text-[11px] font-medium hover:bg-[#f7f3eb]">
                        <Upload className="h-3 w-3" />
                        {uploadingField === `revealLayer-${idx}`
                          ? "Uploading..."
                          : layer.imageUrl
                            ? "Replace Art"
                            : "Upload PNG/WebP"}
                        <input
                          type="file"
                          accept="image/png,image/webp,image/jpeg"
                          onChange={(e) => handleRevealLayerUpload(idx, e)}
                          disabled={uploadingField === `revealLayer-${idx}`}
                          className="sr-only"
                        />
                      </label>
                      {config.revealScene &&
                        config.revealScene.layers.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateRevealScene((rs) => ({
                                ...rs,
                                layers: rs.layers.filter((_, i) => i !== idx),
                              }))
                            }
                            aria-label={`Remove layer ${idx + 1}`}
                            className="ml-auto inline-flex items-center rounded-full p-1 text-rose-700 hover:bg-rose-100 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                    </div>
                    {layer.imageUrl && (
                      <p className="truncate font-mono text-[10px] text-emerald-800">
                        {layer.imageUrl}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-[#efe7da] pt-3">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#d9ccb8] bg-white px-3 py-1 text-[11px] font-medium hover:bg-[#f7f3eb]">
                  <Upload className="h-3 w-3" />
                  {uploadingField === "revealSfxUrl"
                    ? "Uploading SFX..."
                    : "Upload Optional Reveal SFX"}
                  <input
                    type="file"
                    accept="audio/mpeg,audio/ogg,audio/mp4,.mp3,.ogg,.m4a"
                    onChange={handleRevealSfxUpload}
                    disabled={uploadingField === "revealSfxUrl"}
                    className="sr-only"
                  />
                </label>
                {config.revealScene.sfxAudioUrl && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-800">
                    SFX Uploaded
                    <button
                      type="button"
                      onClick={() =>
                        updateRevealScene((rs) => ({
                          ...rs,
                          sfxAudioUrl: undefined,
                          sfxTitle: undefined,
                        }))
                      }
                      aria-label="Remove reveal SFX"
                      className="ml-0.5 inline-flex items-center gap-0.5 rounded-full px-1 py-0.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" />
                      Remove
                    </button>
                  </span>
                )}
              </div>
            </div>
          )}
        </AccordionSection>

        {error && (
          <p role="alert" className="text-xs text-red-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={saving || Boolean(uploadingField)}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#29221d] px-5 py-3 text-xs font-medium text-[#f7f3eb] hover:bg-[#3f342c] disabled:opacity-50 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          {saving
            ? "Saving..."
            : editingId
              ? "Update Theme World"
              : "Save Theme World"}
        </button>
      </form>

      {/* Right: Full Live Preview + Existing Theme Worlds List */}
      <div className="lg:col-span-6 space-y-6">
        <div
          className="relative overflow-visible rounded-2xl border border-[#dfd4c1] p-5 sm:p-6 transition-colors duration-300 lg:sticky lg:top-32"
          style={{ backgroundColor: previewSnapshot.surface.deskBg }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"
          >
            {previewSnapshot.surface.deskTextureUrl && (
              <div
                className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-20"
                style={{
                  backgroundImage: `url("${previewSnapshot.surface.deskTextureUrl}")`,
                }}
              />
            )}

            <AmbientLayer
              effect={config.ambientEffect}
              contained
              boosted={previewFace !== "envelope" || previewUnsealed}
            />
          </div>

          <div className="relative z-10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p
                className="text-[11px] font-semibold uppercase tracking-[0.2em]"
                style={{ color: previewDeskInk }}
              >
                Live Theme World Preview
              </p>

              <div className="flex flex-wrap items-center gap-2">
                {(previewFace === "envelope" || previewFace === "theatrical") &&
                  previewUnsealed && (
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewUnsealed(false);
                        setPreviewBeat("sealed");
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-[#d9ccb8] bg-[#fcf9f2]/95 px-2.5 py-1 text-[11px] font-medium text-[#29221d] hover:bg-white cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Replay
                    </button>
                  )}

                {previewFace === "theatrical" && (
                  <button
                    type="button"
                    aria-pressed={previewReducedMotion}
                    onClick={() => {
                      setPreviewReducedMotion((prev) => !prev);
                      setPreviewUnsealed(false);
                      setPreviewBeat("sealed");
                    }}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      previewReducedMotion
                        ? "border-[#29221d] bg-[#29221d] text-[#f7f3eb]"
                        : "border-[#d9ccb8] bg-[#fcf9f2]/95 text-[#29221d] hover:bg-white"
                    }`}
                  >
                    Reduced motion
                  </button>
                )}

                <div
                  role="group"
                  aria-label="Preview view"
                  className="inline-flex rounded-full border border-[#d9ccb8] bg-[#fcf9f2]/95 p-0.5"
                >
                  {(
                    [
                      { id: "front", label: "Front" },
                      { id: "back", label: "Back" },
                      { id: "envelope", label: "Envelope" },
                      { id: "theatrical", label: "Theatrical" },
                    ] as const
                  ).map((item) => {
                    const active = previewFace === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setPreviewFace(item.id);
                          if (
                            item.id === "envelope" ||
                            item.id === "theatrical"
                          ) {
                            setPreviewUnsealed(false);
                            setPreviewBeat("sealed");
                          }
                        }}
                        className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? "bg-[#29221d] text-[#f7f3eb]"
                            : "text-[#5d4f43] hover:text-[#29221d]"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {previewFace === "theatrical" && themes.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {themes.map((tw) => {
                  const isCurrent = editingId === tw.id;
                  return (
                    <button
                      key={tw.id}
                      type="button"
                      aria-pressed={isCurrent}
                      onClick={() => {
                        startEdit(tw);
                        setPreviewUnsealed(false);
                        setPreviewBeat("sealed");
                      }}
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                        isCurrent
                          ? "border-[#29221d] bg-[#29221d] text-[#f7f3eb]"
                          : "border-[#d9ccb8] bg-[#fcf9f2]/90 text-[#29221d] hover:bg-white"
                      }`}
                    >
                      {tw.name}
                    </button>
                  );
                })}
              </div>
            )}

            {previewFace === "front" && (
              <PostcardFrontFace
                theme={previewSnapshot}
                content={previewContent}
                isPreview
              />
            )}

            {previewFace === "back" && (
              <PostcardBackFace
                theme={previewSnapshot}
                content={previewContent}
                isPreview
              />
            )}

            {previewFace === "envelope" && (
              <EnvelopeScene
                envelope={previewSnapshot.envelope}
                motionMood={previewSnapshot.motionMood}
                themeWorldSlug={previewSnapshot.themeWorldSlug}
                accentColor={previewSnapshot.surface.accentColor}
                cardBg={previewSnapshot.surface.cardBg}
                ambientEffect={previewSnapshot.ambientEffect}
                isDark={previewSnapshot.surface.isDark}
                recipientLabel={previewContent.recipientName}
                senderLabel={previewContent.senderName}
                isUnsealed={previewUnsealed}
                onUnseal={() => setPreviewUnsealed(true)}
              >
                <PostcardFrontFace
                  theme={previewSnapshot}
                  content={previewContent}
                  isPreview
                />
              </EnvelopeScene>
            )}

            {previewFace === "theatrical" && (
              <div className="space-y-2">
                <TheatricalRevealScene
                  key={`${editingId ?? "new"}-${previewReducedMotion ? "reduced" : "full"}`}
                  revealScene={normalizeRevealScene(config.revealScene)}
                  envelope={previewSnapshot.envelope}
                  motionMood={previewSnapshot.motionMood}
                  themeWorldSlug={previewSnapshot.themeWorldSlug}
                  accentColor={previewSnapshot.surface.accentColor}
                  cardBg={previewSnapshot.surface.cardBg}
                  ambientEffect={previewSnapshot.ambientEffect}
                  isDark={previewSnapshot.surface.isDark}
                  recipientLabel={previewContent.recipientName}
                  senderLabel={previewContent.senderName}
                  isUnsealed={previewUnsealed}
                  contained
                  forceReducedMotion={previewReducedMotion}
                  onBeatChange={setPreviewBeat}
                  onRevealComplete={() => setPreviewUnsealed(true)}
                >
                  <PostcardFrontFace
                    theme={previewSnapshot}
                    content={previewContent}
                    isPreview
                  />
                </TheatricalRevealScene>
                <p
                  className="text-center text-[11px] opacity-85"
                  style={{ color: previewDeskInk }}
                  aria-live="polite"
                >
                  Beat: <strong className="capitalize">{previewBeat}</strong>
                  {config.revealScene?.direction
                    ? ` · ${config.revealScene.direction}`
                    : " · No revealScene configured (using Envelope fallback)"}
                </p>
              </div>
            )}

            <ThemeAudioPlayer
              audio={config.audio}
              accentColor={config.surface.accentColor}
            />
          </div>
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
                <div className="flex flex-wrap items-center gap-2">
                  {confirmDeleteId === tw.id ? (
                    <div
                      role="group"
                      aria-label={`Confirm deleting ${tw.name}`}
                      className="flex items-center gap-1.5"
                    >
                      <button
                        type="button"
                        disabled={deletingId === tw.id}
                        onClick={() => handleDelete(tw.id)}
                        className="rounded-full bg-[#be123c] px-3 py-1 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                      >
                        {deletingId === tw.id
                          ? "Deleting..."
                          : tw.status === "published"
                            ? "Delete live world"
                            : "Confirm delete"}
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === tw.id}
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-full border border-[#d9ccb8] bg-white px-3 py-1 text-xs hover:bg-[#f7f3eb]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => startEdit(tw)}
                        className="rounded-full border border-[#d9ccb8] bg-white px-3 py-1 text-xs hover:bg-[#f7f3eb]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(tw.id)}
                        aria-label={`Delete ${tw.name}`}
                        className="rounded-full border border-rose-200 bg-white p-1.5 text-[#be123c] hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
