import type { CatalogFont, CatalogThemeWorld, FontSource } from "./api";

export type MotionMood = "gentle" | "crisp" | "playful";
export type FrameShape = "rect" | "arch" | "polaroid" | "editorial";
export type InnerBorderStyle = "none" | "dashed" | "double" | "botanical";
export type PhotoPlacement = "center" | "split" | "full-bleed";
export type AmbientEffectKind =
  | "none"
  | "falling-particles"
  | "twinkling-field"
  | "soft-glow";
export type ThemeAudioKind = "none" | "spotify" | "uploaded";
export type RevealBreakEffect =
  | "frost-spread"
  | "paw-swat"
  | "paper-part"
  | "neon-ignite"
  | "wax-soften";
export type RevealCameraMove =
  | "push-through"
  | "push-then-pan"
  | "pan-horizontal"
  | "forward-glide"
  | "still-drift";
export type RevealSignatureMoment =
  | "window-open"
  | "wipe-across"
  | "parallax-glide"
  | "staggered-glow"
  | "single-drift";
export type RevealLayerEnterFrom =
  | "center"
  | "left"
  | "right"
  | "top"
  | "bottom";
export type RevealLayerFit = "cover" | "contain";

export interface RevealSceneLayer {
  id: string;
  imageUrl: string;
  depth: number;
  enterFrom?: RevealLayerEnterFrom;
  opacity?: number;
  staggerOrder?: number;
  entryScale?: number;
  entryRotateDeg?: number;
  entrySkewXDeg?: number;
  fit?: RevealLayerFit;
  xPct?: number;
  yPct?: number;
  widthPct?: number;
}

export interface RevealSceneBeatDurations {
  closeUp: number;
  break: number;
  crossing: number;
  establishing: number;
  landing: number;
}

export interface RevealSceneConfig {
  version: 1;
  direction: string;
  durationMs: number;
  breakEffect: RevealBreakEffect;
  cameraMove: RevealCameraMove;
  signatureMoment: RevealSignatureMoment;
  portalZoomScale?: number;
  backdropColor?: string;
  leakColor?: string;
  layers: RevealSceneLayer[];
  sfxAudioUrl?: string;
  sfxTitle?: string;
  beatDurationsMs: RevealSceneBeatDurations;
}

export interface SurfaceConfig {
  deskBg: string;
  cardBg: string;
  cardBorder: string;
  textPrimary: string;
  textMuted: string;
  accentColor: string;
  isDark?: boolean;
  deskTextureUrl?: string;
  cardTextureUrl?: string;
}

export interface EnvelopeConfig {
  bodyBg: string;
  flapBg: string;
  borderColor: string;
  sealBg: string;
  sealText: string;
  stripeBorder?: boolean;
  linerImageUrl?: string;
  waxSealIconUrl?: string;
}

export interface LayoutConfig {
  frameShape: FrameShape;
  innerBorder: InnerBorderStyle;
  photoPlacement: PhotoPlacement;
  textureOverlayUrl?: string;
  textureOpacity?: number;
}

export interface FontConfig {
  slug: string;
  name: string;
  source: FontSource;
  cssFamily: string;
  googleWeights?: number[];
  fileUrl?: string;
}

export interface ThemeLabels {
  airMail: string;
  correspondence: string;
  stampLabel: string;
  frontBadge?: string;
}

export interface AmbientEffectConfig {
  kind: AmbientEffectKind;
  color?: string;
  spriteUrl?: string;
  intensity?: number;
  count?: number;
}

export interface ThemeAudioConfig {
  kind: ThemeAudioKind;
  spotifyUrl?: string;
  audioUrl?: string;
  title?: string;
}

export interface PlacedSticker {
  id: string;
  stickerId: string;
  imageUrl: string;
  label: string;
  face: "front" | "back";
  xPct: number;
  yPct: number;
  scale: number;
  rotationDeg: number;
  zIndex: number;
}

export interface ThemeWorldConfig {
  surface: SurfaceConfig;
  envelope: EnvelopeConfig;
  layoutConfig: LayoutConfig;
  fontSlug?: string;
  featuredPackSlugs?: string[];
  labels: ThemeLabels;
  ambientEffect: AmbientEffectConfig;
  audio: ThemeAudioConfig;
  motionMood: MotionMood;
  revealScene?: RevealSceneConfig;
}

export interface PostcardThemeSnapshot {
  version: 2;
  themeWorldSlug?: string;
  themeWorldName?: string;
  surface: SurfaceConfig;
  envelope: EnvelopeConfig;
  layoutConfig: LayoutConfig;
  font: FontConfig;
  labels: ThemeLabels;
  ambientEffect: AmbientEffectConfig;
  audio: ThemeAudioConfig;
  motionMood: MotionMood;
  placedStickers: PlacedSticker[];
}

export const MAX_PLACED_STICKERS = 12;

export const MOTION_MOOD_OPTIONS: { id: MotionMood; label: string }[] = [
  { id: "crisp", label: "Crisp" },
  { id: "gentle", label: "Gentle" },
  { id: "playful", label: "Playful" },
];

export const FRAME_SHAPE_OPTIONS: { id: FrameShape; label: string }[] = [
  { id: "rect", label: "Classic Rect" },
  { id: "arch", label: "Arch Frame" },
  { id: "polaroid", label: "Polaroid" },
  { id: "editorial", label: "Editorial" },
];

export const INNER_BORDER_OPTIONS: { id: InnerBorderStyle; label: string }[] = [
  { id: "none", label: "None" },
  { id: "dashed", label: "Dashed" },
  { id: "double", label: "Double" },
  { id: "botanical", label: "Botanical" },
];

export const PHOTO_PLACEMENT_OPTIONS: { id: PhotoPlacement; label: string }[] = [
  { id: "center", label: "Centered" },
  { id: "split", label: "Split" },
  { id: "full-bleed", label: "Full Bleed" },
];

export const REVEAL_BREAK_EFFECT_OPTIONS: {
  id: RevealBreakEffect;
  label: string;
}[] = [
  { id: "frost-spread", label: "Frost Spread" },
  { id: "paw-swat", label: "Paw Swat" },
  { id: "paper-part", label: "Paper Part" },
  { id: "neon-ignite", label: "Neon Ignite" },
  { id: "wax-soften", label: "Wax Soften" },
];

export const REVEAL_CAMERA_MOVE_OPTIONS: {
  id: RevealCameraMove;
  label: string;
}[] = [
  { id: "push-through", label: "Push Through" },
  { id: "push-then-pan", label: "Push Then Pan" },
  { id: "pan-horizontal", label: "Pan Horizontal" },
  { id: "forward-glide", label: "Forward Glide" },
  { id: "still-drift", label: "Still Drift" },
];

export const REVEAL_SIGNATURE_MOMENT_OPTIONS: {
  id: RevealSignatureMoment;
  label: string;
}[] = [
  { id: "window-open", label: "Window Open" },
  { id: "wipe-across", label: "Wipe Across" },
  { id: "parallax-glide", label: "Parallax Glide" },
  { id: "staggered-glow", label: "Staggered Glow" },
  { id: "single-drift", label: "Single Drift" },
];

export const DEFAULT_REVEAL_BEATS_MS: RevealSceneBeatDurations = {
  closeUp: 600,
  break: 600,
  crossing: 800,
  establishing: 1200,
  landing: 800,
};

export const DEFAULT_FONTS: FontConfig[] = [
  {
    slug: "serif-editorial",
    name: "Editorial Serif",
    source: "google",
    cssFamily: "Playfair Display",
    googleWeights: [400, 600, 700],
  },
  {
    slug: "handwritten-note",
    name: "Handwritten Note",
    source: "google",
    cssFamily: "Caveat",
    googleWeights: [400, 600, 700],
  },
  {
    slug: "typewriter-postal",
    name: "Postal Typewriter",
    source: "google",
    cssFamily: "Special Elite",
    googleWeights: [400],
  },
  {
    slug: "modern-clean",
    name: "Modern Clean",
    source: "google",
    cssFamily: "Plus Jakarta Sans",
    googleWeights: [400, 500, 600, 700],
  },
];

export const FALLBACK_SNAPSHOT: PostcardThemeSnapshot = {
  version: 2,
  themeWorldSlug: "vintage-air-mail",
  themeWorldName: "Vintage Air Mail",
  surface: {
    deskBg: "#efe7da",
    cardBg: "#fcf9f2",
    cardBorder: "#d9ccb8",
    textPrimary: "#2b2119",
    textMuted: "#6c5b4b",
    accentColor: "#a8382b",
    isDark: false,
  },
  envelope: {
    bodyBg: "#f8f4ea",
    flapBg: "#efe7d6",
    borderColor: "#c8baa0",
    sealBg: "#a8382b",
    sealText: "#fdf7ef",
    stripeBorder: true,
  },
  layoutConfig: {
    frameShape: "rect",
    innerBorder: "dashed",
    photoPlacement: "center",
    textureOpacity: 0.12,
  },
  font: DEFAULT_FONTS[2],
  labels: {
    airMail: "PAR AVION",
    correspondence: "POST CARD",
    stampLabel: "STAMP",
    frontBadge: "AIR MAIL",
  },
  ambientEffect: { kind: "none" },
  audio: { kind: "none" },
  motionMood: "crisp",
  placedStickers: [],
};

// Legacy lookup tables for backward compatibility with MVP postcards stored before v2 snapshots.
const LEGACY_SURFACES: Record<string, SurfaceConfig> = {
  "warm-linen": FALLBACK_SNAPSHOT.surface,
  "kraft-paper": {
    deskBg: "#e8dcc9",
    cardBg: "#f5ead6",
    cardBorder: "#c8b08e",
    textPrimary: "#2f2419",
    textMuted: "#6d5841",
    accentColor: "#b85d38",
  },
  "midnight-velvet": {
    deskBg: "#151722",
    cardBg: "#1f2233",
    cardBorder: "#453d56",
    textPrimary: "#f7efe0",
    textMuted: "#c3b7a6",
    accentColor: "#d9a95c",
    isDark: true,
  },
  "polaroid-matte": {
    deskBg: "#e4ebf0",
    cardBg: "#ffffff",
    cardBorder: "#d4dce2",
    textPrimary: "#1f2933",
    textMuted: "#5c6b78",
    accentColor: "#2f6b8a",
  },
  "botanical-cotton": {
    deskBg: "#e6ece4",
    cardBg: "#fafbf8",
    cardBorder: "#c4d1bf",
    textPrimary: "#223026",
    textMuted: "#566a5c",
    accentColor: "#486b4e",
  },
  "editorial-ivory": {
    deskBg: "#f0eee9",
    cardBg: "#fffdf9",
    cardBorder: "#dad4c8",
    textPrimary: "#1a1917",
    textMuted: "#66625b",
    accentColor: "#1a1917",
  },
};

const LEGACY_ENVELOPES: Record<string, EnvelopeConfig> = {
  "air-mail-stripe": FALLBACK_SNAPSHOT.envelope,
  "kraft-clasp": {
    bodyBg: "#d6b88d",
    flapBg: "#c9a777",
    borderColor: "#a8875a",
    sealBg: "#8a4227",
    sealText: "#fff5ea",
  },
  "velvet-gold": {
    bodyBg: "#25293f",
    flapBg: "#1d2033",
    borderColor: "#5b4f6e",
    sealBg: "#c99643",
    sealText: "#1b1610",
  },
  "sky-linen": {
    bodyBg: "#dce7ef",
    flapBg: "#cddbe6",
    borderColor: "#acc2d3",
    sealBg: "#2f6b8a",
    sealText: "#f5fbff",
  },
  "sage-deckle": {
    bodyBg: "#d5e0d1",
    flapBg: "#c5d3bf",
    borderColor: "#a3b69c",
    sealBg: "#486b4e",
    sealText: "#f7faf6",
  },
  "minimal-ivory": {
    bodyBg: "#f6f3ec",
    flapBg: "#ece7dc",
    borderColor: "#d3ccc0",
    sealBg: "#242220",
    sealText: "#faf8f4",
  },
};

const LEGACY_LAYOUTS: Record<string, LayoutConfig> = {
  "classic-split": {
    frameShape: "rect",
    innerBorder: "dashed",
    photoPlacement: "center",
  },
  "scrapbook-collage": {
    frameShape: "rect",
    innerBorder: "dashed",
    photoPlacement: "split",
  },
  "candlelight-arch": {
    frameShape: "arch",
    innerBorder: "double",
    photoPlacement: "center",
  },
  "polaroid-drop": {
    frameShape: "polaroid",
    innerBorder: "none",
    photoPlacement: "center",
  },
  "botanical-border": {
    frameShape: "rect",
    innerBorder: "botanical",
    photoPlacement: "center",
  },
  "editorial-frame": {
    frameShape: "editorial",
    innerBorder: "none",
    photoPlacement: "split",
  },
};

export function fontFromCatalog(font: CatalogFont): FontConfig {
  return {
    slug: font.slug,
    name: font.name,
    source: font.source,
    cssFamily: font.cssFamily,
    googleWeights: font.googleWeights,
    fileUrl: font.fileUrl,
  };
}

export function resolveSnapshotFromThemeWorld(
  world: CatalogThemeWorld,
  fonts: CatalogFont[],
  existingStickers: PlacedSticker[] = []
): PostcardThemeSnapshot {
  const cfg = (world.config ?? {}) as Partial<ThemeWorldConfig>;
  const matchedFont =
    fonts.find((f) => f.slug === cfg.fontSlug) ?? fonts[0] ?? null;

  const font: FontConfig = matchedFont
    ? fontFromCatalog(matchedFont)
    : DEFAULT_FONTS.find((f) => f.slug === cfg.fontSlug) ?? DEFAULT_FONTS[0];

  return {
    version: 2,
    themeWorldSlug: world.slug,
    themeWorldName: world.name,
    surface: {
      ...FALLBACK_SNAPSHOT.surface,
      ...(cfg.surface ?? {}),
    },
    envelope: {
      ...FALLBACK_SNAPSHOT.envelope,
      ...(cfg.envelope ?? {}),
    },
    layoutConfig: {
      ...FALLBACK_SNAPSHOT.layoutConfig,
      ...(cfg.layoutConfig ?? {}),
    },
    font,
    labels: {
      ...FALLBACK_SNAPSHOT.labels,
      ...(cfg.labels ?? {}),
    },
    ambientEffect: cfg.ambientEffect ?? { kind: "none" },
    audio: cfg.audio ?? { kind: "none" },
    motionMood: isValidMotionMood(cfg.motionMood) ? cfg.motionMood : "crisp",
    placedStickers: existingStickers,
  };
}

function isValidMotionMood(v: unknown): v is MotionMood {
  return v === "gentle" || v === "crisp" || v === "playful";
}

function sanitizeHttpUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return undefined;
    }
    const href = parsed.toString();
    if (/[\x00-\x1f\x7f"'()\\]/.test(href)) {
      return undefined;
    }
    return href;
  } catch {
    return undefined;
  }
}

function sanitizePlacedStickers(raw: unknown): PlacedSticker[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, MAX_PLACED_STICKERS)
    .filter(
      (item): item is PlacedSticker =>
        Boolean(item) &&
        typeof item === "object" &&
        Boolean(sanitizeHttpUrl((item as PlacedSticker).imageUrl)) &&
        ((item as PlacedSticker).face === "front" ||
          (item as PlacedSticker).face === "back")
    )
    .map((item, idx) => ({
      id: typeof item.id === "string" && item.id ? item.id : `stk-${idx}`,
      stickerId: typeof item.stickerId === "string" ? item.stickerId : "",
      imageUrl: sanitizeHttpUrl(item.imageUrl) as string,
      label: typeof item.label === "string" ? item.label : "Sticker",
      face: item.face,
      xPct: clamp(Number(item.xPct) || 50, 0, 100),
      yPct: clamp(Number(item.yPct) || 50, 0, 100),
      scale: clamp(Number(item.scale) || 1, 0.4, 2.2),
      rotationDeg: clamp(Number(item.rotationDeg) || 0, -180, 180),
      zIndex: Number.isFinite(Number(item.zIndex)) ? Number(item.zIndex) : idx + 1,
    }));
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/**
 * Normalizes either a v2 PostcardThemeSnapshot or a legacy MVP ThemeRecipe
 * into a complete PostcardThemeSnapshot so older postcards continue rendering cleanly.
 */
export function normalizeThemeSnapshot(
  input: Record<string, unknown> | null | undefined
): PostcardThemeSnapshot {
  if (!input || typeof input !== "object") {
    return FALLBACK_SNAPSHOT;
  }

  // v2 snapshot path (has object surface & envelope)
  if (
    typeof input.surface === "object" &&
    input.surface !== null &&
    typeof input.envelope === "object" &&
    input.envelope !== null
  ) {
    const snap = input as Partial<PostcardThemeSnapshot>;
    return {
      version: 2,
      themeWorldSlug:
        typeof snap.themeWorldSlug === "string"
          ? snap.themeWorldSlug
          : undefined,
      themeWorldName:
        typeof snap.themeWorldName === "string"
          ? snap.themeWorldName
          : undefined,
      surface: {
        ...FALLBACK_SNAPSHOT.surface,
        ...(snap.surface ?? {}),
        deskTextureUrl: sanitizeHttpUrl(snap.surface?.deskTextureUrl),
        cardTextureUrl: sanitizeHttpUrl(snap.surface?.cardTextureUrl),
      },
      envelope: {
        ...FALLBACK_SNAPSHOT.envelope,
        ...(snap.envelope ?? {}),
        linerImageUrl: sanitizeHttpUrl(snap.envelope?.linerImageUrl),
        waxSealIconUrl: sanitizeHttpUrl(snap.envelope?.waxSealIconUrl),
      },
      layoutConfig: {
        ...FALLBACK_SNAPSHOT.layoutConfig,
        ...(snap.layoutConfig ?? {}),
        textureOverlayUrl: sanitizeHttpUrl(snap.layoutConfig?.textureOverlayUrl),
      },
      font:
        snap.font && typeof snap.font === "object" && snap.font.cssFamily
          ? {
              slug: snap.font.slug || "custom",
              name: snap.font.name || snap.font.cssFamily,
              source: snap.font.source === "woff2" ? "woff2" : "google",
              cssFamily: snap.font.cssFamily,
              googleWeights: Array.isArray(snap.font.googleWeights)
                ? snap.font.googleWeights
                : [400, 700],
              fileUrl: sanitizeHttpUrl(snap.font.fileUrl),
            }
          : FALLBACK_SNAPSHOT.font,
      labels: {
        ...FALLBACK_SNAPSHOT.labels,
        ...(snap.labels ?? {}),
      },
      ambientEffect: snap.ambientEffect
        ? {
            ...snap.ambientEffect,
            spriteUrl: sanitizeHttpUrl(snap.ambientEffect.spriteUrl),
          }
        : { kind: "none" },
      audio: snap.audio
        ? {
            ...snap.audio,
            audioUrl: sanitizeHttpUrl(snap.audio.audioUrl),
          }
        : { kind: "none" },
      motionMood: isValidMotionMood(snap.motionMood) ? snap.motionMood : "crisp",
      placedStickers: sanitizePlacedStickers(snap.placedStickers),
    };
  }

  // Legacy MVP ThemeRecipe path ({ surface: "warm-linen", envelope: "air-mail-stripe", layout: "...", typography: "..." })
  const legacySurfaceId =
    typeof input.surface === "string" ? input.surface : "warm-linen";
  const legacyEnvelopeId =
    typeof input.envelope === "string" ? input.envelope : "air-mail-stripe";
  const legacyLayoutId =
    typeof input.layout === "string" ? input.layout : "classic-split";
  const legacyTypoId =
    typeof input.typography === "string"
      ? input.typography
      : "typewriter-postal";

  return {
    version: 2,
    themeWorldSlug:
      typeof input.presetId === "string" ? input.presetId : "vintage-air-mail",
    surface: LEGACY_SURFACES[legacySurfaceId] ?? FALLBACK_SNAPSHOT.surface,
    envelope: LEGACY_ENVELOPES[legacyEnvelopeId] ?? FALLBACK_SNAPSHOT.envelope,
    layoutConfig: LEGACY_LAYOUTS[legacyLayoutId] ?? FALLBACK_SNAPSHOT.layoutConfig,
    font:
      DEFAULT_FONTS.find((f) => f.slug === legacyTypoId) ??
      FALLBACK_SNAPSHOT.font,
    labels: FALLBACK_SNAPSHOT.labels,
    ambientEffect: { kind: "none" },
    audio: { kind: "none" },
    motionMood: isValidMotionMood(input.motionMood) ? input.motionMood : "crisp",
    placedStickers: sanitizePlacedStickers(input.placedStickers),
  };
}

const SPOTIFY_URL_REGEX =
  /^https:\/\/open\.spotify\.com\/(track|album|playlist)\/([A-Za-z0-9]+)(\?.*)?$/;

/**
 * Validates a Spotify URL and returns its canonical official embed URL, or null if invalid.
 */
export function parseSpotifyEmbedUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const match = SPOTIFY_URL_REGEX.exec(rawUrl.trim());
  if (!match) return null;
  const [, kind, id] = match;
  return `https://open.spotify.com/embed/${kind}/${id}?utm_source=generator&theme=0`;
}

function parseHexRgb(color: string): [number, number, number] | null {
  const cleaned = color.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return [
      parseInt(cleaned[0] + cleaned[0], 16),
      parseInt(cleaned[1] + cleaned[1], 16),
      parseInt(cleaned[2] + cleaned[2], 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return [
      parseInt(cleaned.slice(0, 2), 16),
      parseInt(cleaned.slice(2, 4), 16),
      parseInt(cleaned.slice(4, 6), 16),
    ];
  }
  return null;
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const linearize = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return (
    0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b)
  );
}

function contrastRatio(lumA: number, lumB: number): number {
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Picks whichever candidate ink (lightInk or darkInk) achieves higher WCAG 2.1
 * contrast against a hex background color.
 */
export function getAccessibleInk(
  backgroundHex: string,
  lightInk = "#ffffff",
  darkInk = "#29221d"
): string {
  const bgRgb = parseHexRgb(backgroundHex);
  const lightRgb = parseHexRgb(lightInk);
  const darkRgb = parseHexRgb(darkInk);
  if (!bgRgb || !lightRgb || !darkRgb) return lightInk;

  const bgLum = relativeLuminance(bgRgb);
  const lightRatio = contrastRatio(bgLum, relativeLuminance(lightRgb));
  const darkRatio = contrastRatio(bgLum, relativeLuminance(darkRgb));
  return darkRatio >= lightRatio ? darkInk : lightInk;
}

const VALID_BREAK_EFFECTS = new Set<RevealBreakEffect>([
  "frost-spread",
  "paw-swat",
  "paper-part",
  "neon-ignite",
  "wax-soften",
]);
const VALID_CAMERA_MOVES = new Set<RevealCameraMove>([
  "push-through",
  "push-then-pan",
  "pan-horizontal",
  "forward-glide",
  "still-drift",
]);
const VALID_SIGNATURE_MOMENTS = new Set<RevealSignatureMoment>([
  "window-open",
  "wipe-across",
  "parallax-glide",
  "staggered-glow",
  "single-drift",
]);
const VALID_ENTER_FROM = new Set<RevealLayerEnterFrom>([
  "center",
  "left",
  "right",
  "top",
  "bottom",
]);

function isSafeHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

/**
 * Defensively normalizes an optional Theme World `revealScene` payload.
 * Returns null if missing, malformed, or lacking valid layers so callers
 * cleanly fall back to the standard envelope reveal.
 */
export function normalizeRevealScene(raw: unknown): RevealSceneConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  if (obj.version !== undefined && obj.version !== 1) return null;
  const direction = typeof obj.direction === "string" ? obj.direction.trim() : "";
  if (!direction) return null;

  const breakEffect = obj.breakEffect as RevealBreakEffect;
  const cameraMove = obj.cameraMove as RevealCameraMove;
  const signatureMoment = obj.signatureMoment as RevealSignatureMoment;
  if (
    !VALID_BREAK_EFFECTS.has(breakEffect) ||
    !VALID_CAMERA_MOVES.has(cameraMove) ||
    !VALID_SIGNATURE_MOMENTS.has(signatureMoment)
  ) {
    return null;
  }

  if (!Array.isArray(obj.layers) || obj.layers.length < 1 || obj.layers.length > 4) {
    return null;
  }

  const layers: RevealSceneLayer[] = [];
  for (const item of obj.layers) {
    if (!item || typeof item !== "object") return null;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === "string" ? rec.id.trim() : "";
    if (!id || !isSafeHttpUrl(rec.imageUrl)) return null;
    const depth = Math.round(clampNumber(rec.depth, 0, 0, 3));
    const enterFrom = VALID_ENTER_FROM.has(rec.enterFrom as RevealLayerEnterFrom)
      ? (rec.enterFrom as RevealLayerEnterFrom)
      : "center";
    const opacity = clampNumber(rec.opacity, 1, 0, 1);
    const staggerOrder =
      typeof rec.staggerOrder === "number" && Number.isFinite(rec.staggerOrder)
        ? Math.round(clampNumber(rec.staggerOrder, 0, 0, 10))
        : undefined;
    const entryScale =
      typeof rec.entryScale === "number" && Number.isFinite(rec.entryScale)
        ? clampNumber(rec.entryScale, 1, 0.2, 3)
        : undefined;
    const entryRotateDeg =
      typeof rec.entryRotateDeg === "number" &&
      Number.isFinite(rec.entryRotateDeg)
        ? clampNumber(rec.entryRotateDeg, 0, -360, 360)
        : undefined;
    const entrySkewXDeg =
      typeof rec.entrySkewXDeg === "number" &&
      Number.isFinite(rec.entrySkewXDeg)
        ? clampNumber(rec.entrySkewXDeg, 0, -45, 45)
        : undefined;
    const fit: RevealLayerFit | undefined =
      rec.fit === "contain" || rec.fit === "cover" ? rec.fit : undefined;
    const xPct =
      typeof rec.xPct === "number" && Number.isFinite(rec.xPct)
        ? clampNumber(rec.xPct, 50, -50, 150)
        : undefined;
    const yPct =
      typeof rec.yPct === "number" && Number.isFinite(rec.yPct)
        ? clampNumber(rec.yPct, 50, -50, 150)
        : undefined;
    const widthPct =
      typeof rec.widthPct === "number" && Number.isFinite(rec.widthPct)
        ? clampNumber(rec.widthPct, 100, 5, 120)
        : undefined;
    layers.push({
      id,
      imageUrl: rec.imageUrl.trim(),
      depth,
      enterFrom,
      opacity,
      ...(staggerOrder !== undefined ? { staggerOrder } : {}),
      ...(entryScale !== undefined ? { entryScale } : {}),
      ...(entryRotateDeg !== undefined ? { entryRotateDeg } : {}),
      ...(entrySkewXDeg !== undefined ? { entrySkewXDeg } : {}),
      ...(fit ? { fit } : {}),
      ...(xPct !== undefined ? { xPct } : {}),
      ...(yPct !== undefined ? { yPct } : {}),
      ...(widthPct !== undefined ? { widthPct } : {}),
    });
  }

  const rawBeats =
    obj.beatDurationsMs && typeof obj.beatDurationsMs === "object"
      ? (obj.beatDurationsMs as Record<string, unknown>)
      : {};
  const beatDurationsMs: RevealSceneBeatDurations = {
    closeUp: Math.round(
      clampNumber(rawBeats.closeUp, DEFAULT_REVEAL_BEATS_MS.closeUp, 200, 3000)
    ),
    break: Math.round(
      clampNumber(rawBeats.break, DEFAULT_REVEAL_BEATS_MS.break, 200, 3000)
    ),
    crossing: Math.round(
      clampNumber(rawBeats.crossing, DEFAULT_REVEAL_BEATS_MS.crossing, 300, 3000)
    ),
    establishing: Math.round(
      clampNumber(
        rawBeats.establishing,
        DEFAULT_REVEAL_BEATS_MS.establishing,
        800,
        3000
      )
    ),
    landing: Math.round(
      clampNumber(rawBeats.landing, DEFAULT_REVEAL_BEATS_MS.landing, 300, 3000)
    ),
  };

  const sumBeats =
    beatDurationsMs.closeUp +
    beatDurationsMs.break +
    beatDurationsMs.crossing +
    beatDurationsMs.establishing +
    beatDurationsMs.landing;

  const durationMs = Math.round(
    clampNumber(obj.durationMs, sumBeats, 2400, 4800)
  );

  const sfxAudioUrl = isSafeHttpUrl(obj.sfxAudioUrl)
    ? obj.sfxAudioUrl.trim()
    : undefined;
  const sfxTitle =
    typeof obj.sfxTitle === "string" && obj.sfxTitle.trim()
      ? obj.sfxTitle.trim()
      : undefined;
  const backdropColor =
    typeof obj.backdropColor === "string" && obj.backdropColor.trim()
      ? obj.backdropColor.trim()
      : undefined;
  const leakColor =
    typeof obj.leakColor === "string" && obj.leakColor.trim()
      ? obj.leakColor.trim()
      : undefined;

  const portalZoomScale =
    typeof obj.portalZoomScale === "number" &&
    Number.isFinite(obj.portalZoomScale)
      ? clampNumber(obj.portalZoomScale, 5, 1.05, 8)
      : undefined;

  return {
    version: 1,
    direction,
    durationMs,
    breakEffect,
    cameraMove,
    signatureMoment,
    ...(portalZoomScale !== undefined ? { portalZoomScale } : {}),
    backdropColor,
    leakColor,
    layers,
    sfxAudioUrl,
    sfxTitle,
    beatDurationsMs,
  };
}
