#!/usr/bin/env bun
/**
 * Portable catalog bundle validator & idempotent Admin API pusher for service-postcard.
 *
 * Usage:
 *   bun catalog/scripts/push-bundle.ts <bundle-dir> --validate
 *   bun catalog/scripts/push-bundle.ts <bundle-dir> --dry-run
 *   POSTCARD_ADMIN_TOKEN=<jwt> bun catalog/scripts/push-bundle.ts <bundle-dir> \
 *     [--api-url http://localhost:8080] [--status draft|published|archived] [--prune-stickers]
 */

import { existsSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";

export type CatalogStatus = "draft" | "published" | "archived";
export type FontSource = "google" | "woff2";
export type FrameShape = "rect" | "arch" | "polaroid" | "editorial";
export type InnerBorderStyle = "none" | "dashed" | "double" | "botanical";
export type PhotoPlacement = "center" | "split" | "full-bleed";
export type AmbientEffectKind =
  | "none"
  | "falling-particles"
  | "twinkling-field"
  | "soft-glow";
export type ThemeAudioKind = "none" | "spotify" | "uploaded";
export type MotionMood = "gentle" | "crisp" | "playful";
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

export interface BundleRevealSceneLayer {
  id: string;
  imagePath?: string;
  imageUrl?: string;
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

export interface BundleRevealSceneConfig {
  version?: 1;
  direction: string;
  durationMs?: number;
  breakEffect: RevealBreakEffect;
  cameraMove: RevealCameraMove;
  signatureMoment: RevealSignatureMoment;
  portalZoomScale?: number;
  backdropColor?: string;
  leakColor?: string;
  layers: BundleRevealSceneLayer[];
  sfxAudioPath?: string;
  sfxAudioUrl?: string;
  sfxTitle?: string;
  beatDurationsMs?: {
    closeUp?: number;
    break?: number;
    crossing?: number;
    establishing?: number;
    landing?: number;
  };
}

export interface BundleFont {
  slug: string;
  name: string;
  source: FontSource;
  cssFamily: string;
  googleWeights?: number[];
  filePath?: string;
  fileUrl?: string;
  status?: CatalogStatus;
  sortOrder?: number;
}

export interface BundleSticker {
  label: string;
  imagePath?: string;
  imageUrl?: string;
  width?: number;
  height?: number;
  defaultScale?: number;
  defaultTiltDeg?: number;
  sortOrder?: number;
}

export interface BundleStickerPack {
  slug: string;
  name: string;
  description?: string;
  coverPath?: string;
  coverUrl?: string;
  status?: CatalogStatus;
  sortOrder?: number;
  stickers: BundleSticker[];
}

export interface BundleSurfaceConfig {
  deskBg: string;
  cardBg: string;
  cardBorder: string;
  textPrimary: string;
  textMuted: string;
  accentColor: string;
  isDark?: boolean;
  deskTexturePath?: string;
  deskTextureUrl?: string;
  cardTexturePath?: string;
  cardTextureUrl?: string;
}

export interface BundleEnvelopeConfig {
  bodyBg: string;
  flapBg: string;
  borderColor: string;
  sealBg: string;
  sealText: string;
  stripeBorder?: boolean;
  linerImagePath?: string;
  linerImageUrl?: string;
  waxSealIconPath?: string;
  waxSealIconUrl?: string;
}

export interface BundleLayoutConfig {
  frameShape: FrameShape;
  innerBorder: InnerBorderStyle;
  photoPlacement: PhotoPlacement;
  textureOverlayPath?: string;
  textureOverlayUrl?: string;
  textureOpacity?: number;
}

export interface BundleThemeLabels {
  airMail: string;
  correspondence: string;
  stampLabel: string;
  frontBadge?: string;
}

export interface BundleAmbientEffectConfig {
  kind: AmbientEffectKind;
  color?: string;
  spritePath?: string;
  spriteUrl?: string;
  intensity?: number;
  count?: number;
}

export interface BundleThemeAudioConfig {
  kind: ThemeAudioKind;
  spotifyUrl?: string;
  audioPath?: string;
  audioUrl?: string;
  title?: string;
}

export interface BundleThemeConfig {
  surface: BundleSurfaceConfig;
  envelope: BundleEnvelopeConfig;
  layoutConfig: BundleLayoutConfig;
  fontSlug?: string;
  featuredPackSlugs?: string[];
  labels: BundleThemeLabels;
  ambientEffect: BundleAmbientEffectConfig;
  audio: BundleThemeAudioConfig;
  motionMood: MotionMood;
  revealScene?: BundleRevealSceneConfig;
}

export interface BundleThemeWorld {
  slug: string;
  name: string;
  tagline: string;
  status?: CatalogStatus;
  sortOrder?: number;
  config: BundleThemeConfig;
}

export interface BundleManifest {
  schemaVersion: 1;
  fonts?: BundleFont[];
  stickerPacks?: BundleStickerPack[];
  themes?: BundleThemeWorld[];
}

export interface ValidationIssue {
  level: "error" | "warning";
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  manifest?: BundleManifest;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

export interface PushOptions {
  apiUrl: string;
  token?: string;
  validateOnly?: boolean;
  dryRun?: boolean;
  statusOverride?: CatalogStatus;
  pruneStickers?: boolean;
}

export interface PushSummary {
  validated: boolean;
  dryRun: boolean;
  uploads: number;
  fontsCreated: number;
  fontsUpdated: number;
  packsCreated: number;
  packsUpdated: number;
  stickersCreated: number;
  stickersUpdated: number;
  stickersPruned: number;
  themesCreated: number;
  themesUpdated: number;
}

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]?$/;
const SPOTIFY_RE =
  /^https:\/\/open\.spotify\.com\/(track|album|playlist)\/[A-Za-z0-9]+(\?.*)?$/;
const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

const VALID_STATUSES = new Set<CatalogStatus>(["draft", "published", "archived"]);
const VALID_FRAME_SHAPES = new Set<FrameShape>([
  "rect",
  "arch",
  "polaroid",
  "editorial",
]);
const VALID_INNER_BORDERS = new Set<InnerBorderStyle>([
  "none",
  "dashed",
  "double",
  "botanical",
]);
const VALID_PHOTO_PLACEMENTS = new Set<PhotoPlacement>([
  "center",
  "split",
  "full-bleed",
]);
const VALID_AMBIENT_KINDS = new Set<AmbientEffectKind>([
  "none",
  "falling-particles",
  "twinkling-field",
  "soft-glow",
]);
const VALID_AUDIO_KINDS = new Set<ThemeAudioKind>([
  "none",
  "spotify",
  "uploaded",
]);
const VALID_MOTION_MOODS = new Set<MotionMood>(["gentle", "crisp", "playful"]);

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_FONT_BYTES = 2 * 1024 * 1024;
const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

const DEFAULT_FONT_SLUGS = new Set([
  "serif-editorial",
  "handwritten-note",
  "typewriter-postal",
  "modern-clean",
]);

export function parseHexColor(hex: string): [number, number, number] | null {
  const trimmed = hex.trim();
  if (!HEX_COLOR_RE.test(trimmed)) return null;
  const raw = trimmed.slice(1);
  if (raw.length === 3) {
    return [
      parseInt(raw[0] + raw[0], 16),
      parseInt(raw[1] + raw[1], 16),
      parseInt(raw[2] + raw[2], 16),
    ];
  }
  return [
    parseInt(raw.slice(0, 2), 16),
    parseInt(raw.slice(2, 4), 16),
    parseInt(raw.slice(4, 6), 16),
  ];
}

export function relativeLuminance(hex: string): number | null {
  const rgb = parseHexColor(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA: string, hexB: string): number | null {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  if (lumA === null || lumB === null) return null;
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      parsed.host.length > 0
    );
  } catch {
    return false;
  }
}

export function resolveSafeAssetPath(
  bundleDir: string,
  relPath: string
): { ok: true; fullPath: string } | { ok: false; error: string } {
  const trimmed = relPath.trim();
  if (!trimmed) {
    return { ok: false, error: "asset path must not be empty" };
  }
  if (isAbsolute(trimmed)) {
    return {
      ok: false,
      error: `absolute asset paths are forbidden (${trimmed}); use a relative path inside the bundle (e.g. ./assets/...)`,
    };
  }
  const root = resolve(bundleDir);
  const full = resolve(root, trimmed);
  const rel = relative(root, full);
  if (rel.startsWith("..") || isAbsolute(rel)) {
    return {
      ok: false,
      error: `asset path escapes bundle directory (${trimmed})`,
    };
  }
  return { ok: true, fullPath: full };
}

export function inspectImageBytes(
  raw: Uint8Array
): { ok: true; mime: string } | { ok: false; error: string } {
  if (raw.byteLength === 0) {
    return { ok: false, error: "image file is empty" };
  }
  if (raw.byteLength > MAX_IMAGE_BYTES) {
    return { ok: false, error: "image file exceeds 5 MB limit" };
  }
  // Reject SVG explicitly
  const headText = new TextDecoder()
    .decode(raw.subarray(0, 256))
    .trimStart()
    .toLowerCase();
  if (headText.startsWith("<svg") || headText.startsWith("<?xml")) {
    return {
      ok: false,
      error: "SVG images are not allowed; rasterize to transparent PNG or WebP",
    };
  }
  // JPEG: FF D8 FF
  if (raw.byteLength >= 3 && raw[0] === 0xff && raw[1] === 0xd8 && raw[2] === 0xff) {
    return { ok: true, mime: "image/jpeg" };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    raw.byteLength >= 8 &&
    raw[0] === 0x89 &&
    raw[1] === 0x50 &&
    raw[2] === 0x4e &&
    raw[3] === 0x47 &&
    raw[4] === 0x0d &&
    raw[5] === 0x0a &&
    raw[6] === 0x1a &&
    raw[7] === 0x0a
  ) {
    return { ok: true, mime: "image/png" };
  }
  // WebP: RIFF....WEBP
  if (
    raw.byteLength >= 12 &&
    raw[0] === 0x52 &&
    raw[1] === 0x49 &&
    raw[2] === 0x46 &&
    raw[3] === 0x46 &&
    raw[8] === 0x57 &&
    raw[9] === 0x45 &&
    raw[10] === 0x42 &&
    raw[11] === 0x50
  ) {
    return { ok: true, mime: "image/webp" };
  }
  return {
    ok: false,
    error: "unsupported image format: only JPEG, PNG, and WebP are allowed",
  };
}

export function inspectFontBytes(
  raw: Uint8Array
): { ok: true; mime: string } | { ok: false; error: string } {
  if (raw.byteLength === 0) {
    return { ok: false, error: "font file is empty" };
  }
  if (raw.byteLength > MAX_FONT_BYTES) {
    return { ok: false, error: "font file exceeds 2 MB limit" };
  }
  // WOFF2 header: >= 48 bytes, starts with "wOF2" (0x77 0x4F 0x46 0x32)
  if (
    raw.byteLength < 48 ||
    raw[0] !== 0x77 ||
    raw[1] !== 0x4f ||
    raw[2] !== 0x46 ||
    raw[3] !== 0x32
  ) {
    return {
      ok: false,
      error: "unsupported font format: only valid WOFF2 ('wOF2') files are allowed",
    };
  }
  return { ok: true, mime: "font/woff2" };
}

export function inspectAudioBytes(
  raw: Uint8Array
): { ok: true; mime: string } | { ok: false; error: string } {
  if (raw.byteLength < 4) {
    return { ok: false, error: "audio file is empty or truncated" };
  }
  if (raw.byteLength > MAX_AUDIO_BYTES) {
    return { ok: false, error: "audio file exceeds 5 MB limit" };
  }
  // MP3: "ID3" or frame sync FF FB / FF F3 / FF F2
  if (
    (raw[0] === 0x49 && raw[1] === 0x44 && raw[2] === 0x33) ||
    (raw[0] === 0xff && (raw[1] === 0xfb || raw[1] === 0xf3 || raw[1] === 0xf2))
  ) {
    return { ok: true, mime: "audio/mpeg" };
  }
  // OGG: "OggS"
  if (raw[0] === 0x4f && raw[1] === 0x67 && raw[2] === 0x67 && raw[3] === 0x53) {
    return { ok: true, mime: "audio/ogg" };
  }
  // M4A: ISO-BMFF "ftyp" at offset 4
  if (
    raw.byteLength >= 12 &&
    raw[4] === 0x66 &&
    raw[5] === 0x74 &&
    raw[6] === 0x79 &&
    raw[7] === 0x70
  ) {
    const brand = new TextDecoder().decode(raw.subarray(8, 12));
    if (["M4A ", "M4B ", "mp42", "isom", "iso2"].includes(brand)) {
      return { ok: true, mime: "audio/mp4" };
    }
  }
  return {
    ok: false,
    error: "unsupported audio format: only MP3, OGG, and M4A are allowed",
  };
}

async function validateLocalAsset(
  bundleDir: string,
  relPath: string,
  kind: "image" | "font" | "audio",
  fieldPath: string,
  errors: ValidationIssue[]
): Promise<void> {
  const resolved = resolveSafeAssetPath(bundleDir, relPath);
  if (!resolved.ok) {
    errors.push({ level: "error", path: fieldPath, message: resolved.error });
    return;
  }
  if (!existsSync(resolved.fullPath)) {
    errors.push({
      level: "error",
      path: fieldPath,
      message: `referenced local file does not exist: ${relPath}`,
    });
    return;
  }
  const st = statSync(resolved.fullPath);
  if (!st.isFile()) {
    errors.push({
      level: "error",
      path: fieldPath,
      message: `referenced local path is not a file: ${relPath}`,
    });
    return;
  }
  const bytes = new Uint8Array(await Bun.file(resolved.fullPath).arrayBuffer());
  const check =
    kind === "image"
      ? inspectImageBytes(bytes)
      : kind === "font"
        ? inspectFontBytes(bytes)
        : inspectAudioBytes(bytes);
  if (!check.ok) {
    errors.push({ level: "error", path: fieldPath, message: check.error });
  }
}

export async function validateBundle(bundleDir: string): Promise<ValidationResult> {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  const manifestPath = resolve(bundleDir, "bundle.json");
  if (!existsSync(manifestPath)) {
    errors.push({
      level: "error",
      path: "bundle.json",
      message: `bundle.json not found in ${bundleDir}`,
    });
    return { valid: false, errors, warnings };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(await Bun.file(manifestPath).text());
  } catch (err) {
    errors.push({
      level: "error",
      path: "bundle.json",
      message: `invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
    });
    return { valid: false, errors, warnings };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    errors.push({
      level: "error",
      path: "bundle.json",
      message: "manifest root must be a JSON object",
    });
    return { valid: false, errors, warnings };
  }

  const manifest = parsed as BundleManifest;
  if (manifest.schemaVersion !== 1) {
    errors.push({
      level: "error",
      path: "schemaVersion",
      message: "schemaVersion must be 1",
    });
  }

  const fonts = Array.isArray(manifest.fonts) ? manifest.fonts : [];
  const stickerPacks = Array.isArray(manifest.stickerPacks)
    ? manifest.stickerPacks
    : [];
  const themes = Array.isArray(manifest.themes) ? manifest.themes : [];

  if (manifest.fonts !== undefined && !Array.isArray(manifest.fonts)) {
    errors.push({ level: "error", path: "fonts", message: "fonts must be an array" });
  }
  if (
    manifest.stickerPacks !== undefined &&
    !Array.isArray(manifest.stickerPacks)
  ) {
    errors.push({
      level: "error",
      path: "stickerPacks",
      message: "stickerPacks must be an array",
    });
  }
  if (manifest.themes !== undefined && !Array.isArray(manifest.themes)) {
    errors.push({
      level: "error",
      path: "themes",
      message: "themes must be an array",
    });
  }

  if (fonts.length === 0 && stickerPacks.length === 0 && themes.length === 0) {
    errors.push({
      level: "error",
      path: "bundle.json",
      message: "manifest must declare at least one font, stickerPack, or theme",
    });
  }

  const bundleFontSlugs = new Set<string>();
  const bundlePackSlugs = new Set<string>();
  const bundleThemeSlugs = new Set<string>();

  // Validate Fonts
  for (let i = 0; i < fonts.length; i++) {
    const f = fonts[i];
    const base = `fonts[${i}]`;
    const slug = (f.slug ?? "").trim().toLowerCase();
    if (!SLUG_RE.test(slug)) {
      errors.push({
        level: "error",
        path: `${base}.slug`,
        message: "slug must match ^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]?$",
      });
    } else if (bundleFontSlugs.has(slug)) {
      errors.push({
        level: "error",
        path: `${base}.slug`,
        message: `duplicate font slug '${slug}' in bundle`,
      });
    } else {
      bundleFontSlugs.add(slug);
    }

    if (!f.name || f.name.trim().length === 0 || f.name.trim().length > 100) {
      errors.push({
        level: "error",
        path: `${base}.name`,
        message: "name is required (max 100 chars)",
      });
    }
    if (!f.cssFamily || f.cssFamily.trim().length === 0) {
      errors.push({
        level: "error",
        path: `${base}.cssFamily`,
        message: "cssFamily is required",
      });
    }
    if (f.status && !VALID_STATUSES.has(f.status)) {
      errors.push({
        level: "error",
        path: `${base}.status`,
        message: "status must be 'draft', 'published', or 'archived'",
      });
    }

    if (f.source === "google") {
      if (
        !Array.isArray(f.googleWeights) ||
        f.googleWeights.length === 0 ||
        !f.googleWeights.every(
          (w) => Number.isInteger(w) && w >= 100 && w <= 900 && w % 100 === 0
        )
      ) {
        errors.push({
          level: "error",
          path: `${base}.googleWeights`,
          message:
            "google fonts must specify non-empty googleWeights (multiples of 100 from 100 to 900)",
        });
      }
    } else if (f.source === "woff2") {
      if (!f.filePath && !f.fileUrl) {
        errors.push({
          level: "error",
          path: `${base}.filePath`,
          message: "woff2 font requires filePath or fileUrl",
        });
      }
      if (f.filePath) {
        await validateLocalAsset(
          bundleDir,
          f.filePath,
          "font",
          `${base}.filePath`,
          errors
        );
      } else if (f.fileUrl && !isValidHttpUrl(f.fileUrl)) {
        errors.push({
          level: "error",
          path: `${base}.fileUrl`,
          message: "fileUrl must be a valid http(s) URL",
        });
      }
    } else {
      errors.push({
        level: "error",
        path: `${base}.source`,
        message: "source must be 'google' or 'woff2'",
      });
    }
  }

  // Validate Sticker Packs
  for (let i = 0; i < stickerPacks.length; i++) {
    const p = stickerPacks[i];
    const base = `stickerPacks[${i}]`;
    const slug = (p.slug ?? "").trim().toLowerCase();
    if (!SLUG_RE.test(slug)) {
      errors.push({
        level: "error",
        path: `${base}.slug`,
        message: "slug must match ^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]?$",
      });
    } else if (bundlePackSlugs.has(slug)) {
      errors.push({
        level: "error",
        path: `${base}.slug`,
        message: `duplicate sticker pack slug '${slug}' in bundle`,
      });
    } else {
      bundlePackSlugs.add(slug);
    }

    if (!p.name || p.name.trim().length === 0 || p.name.trim().length > 100) {
      errors.push({
        level: "error",
        path: `${base}.name`,
        message: "name is required (max 100 chars)",
      });
    }
    if (p.status && !VALID_STATUSES.has(p.status)) {
      errors.push({
        level: "error",
        path: `${base}.status`,
        message: "status must be 'draft', 'published', or 'archived'",
      });
    }
    if (p.coverPath) {
      await validateLocalAsset(
        bundleDir,
        p.coverPath,
        "image",
        `${base}.coverPath`,
        errors
      );
    } else if (p.coverUrl && !isValidHttpUrl(p.coverUrl)) {
      errors.push({
        level: "error",
        path: `${base}.coverUrl`,
        message: "coverUrl must be a valid http(s) URL",
      });
    }

    if (!Array.isArray(p.stickers) || p.stickers.length === 0) {
      errors.push({
        level: "error",
        path: `${base}.stickers`,
        message: "sticker pack must include at least one sticker",
      });
      continue;
    }

    const seenLabels = new Set<string>();
    for (let j = 0; j < p.stickers.length; j++) {
      const st = p.stickers[j];
      const sBase = `${base}.stickers[${j}]`;
      const normLabel = (st.label ?? "").trim().toLowerCase();
      if (!normLabel || st.label.trim().length > 80) {
        errors.push({
          level: "error",
          path: `${sBase}.label`,
          message: "sticker label is required (max 80 chars)",
        });
      } else if (seenLabels.has(normLabel)) {
        errors.push({
          level: "error",
          path: `${sBase}.label`,
          message: `duplicate sticker label '${st.label}' within pack '${slug}'`,
        });
      } else {
        seenLabels.add(normLabel);
      }

      if (!st.imagePath && !st.imageUrl) {
        errors.push({
          level: "error",
          path: `${sBase}.imagePath`,
          message: "sticker requires imagePath or imageUrl",
        });
      }
      if (st.imagePath) {
        await validateLocalAsset(
          bundleDir,
          st.imagePath,
          "image",
          `${sBase}.imagePath`,
          errors
        );
      } else if (st.imageUrl && !isValidHttpUrl(st.imageUrl)) {
        errors.push({
          level: "error",
          path: `${sBase}.imageUrl`,
          message: "imageUrl must be a valid http(s) URL",
        });
      }

      if (
        st.defaultScale !== undefined &&
        (st.defaultScale < 0.4 || st.defaultScale > 2.2)
      ) {
        errors.push({
          level: "error",
          path: `${sBase}.defaultScale`,
          message: "defaultScale must be between 0.4 and 2.2",
        });
      }
      if (
        st.defaultTiltDeg !== undefined &&
        (st.defaultTiltDeg < -180 || st.defaultTiltDeg > 180)
      ) {
        errors.push({
          level: "error",
          path: `${sBase}.defaultTiltDeg`,
          message: "defaultTiltDeg must be between -180 and 180",
        });
      }
    }
  }

  // Validate Theme Worlds
  for (let i = 0; i < themes.length; i++) {
    const t = themes[i];
    const base = `themes[${i}]`;
    const slug = (t.slug ?? "").trim().toLowerCase();
    if (!SLUG_RE.test(slug)) {
      errors.push({
        level: "error",
        path: `${base}.slug`,
        message: "slug must match ^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]?$",
      });
    } else if (bundleThemeSlugs.has(slug)) {
      errors.push({
        level: "error",
        path: `${base}.slug`,
        message: `duplicate theme slug '${slug}' in bundle`,
      });
    } else {
      bundleThemeSlugs.add(slug);
    }

    if (!t.name || t.name.trim().length === 0 || t.name.trim().length > 100) {
      errors.push({
        level: "error",
        path: `${base}.name`,
        message: "name is required (max 100 chars)",
      });
    }
    if (!t.tagline || t.tagline.trim().length === 0) {
      errors.push({
        level: "error",
        path: `${base}.tagline`,
        message: "tagline is required",
      });
    }
    if (t.status && !VALID_STATUSES.has(t.status)) {
      errors.push({
        level: "error",
        path: `${base}.status`,
        message: "status must be 'draft', 'published', or 'archived'",
      });
    }

    const cfg = t.config;
    if (!cfg || typeof cfg !== "object") {
      errors.push({
        level: "error",
        path: `${base}.config`,
        message: "config object is required",
      });
      continue;
    }

    // Surface
    const surf = cfg.surface;
    if (!surf) {
      errors.push({
        level: "error",
        path: `${base}.config.surface`,
        message: "surface config is required",
      });
    } else {
      for (const key of [
        "deskBg",
        "cardBg",
        "cardBorder",
        "textPrimary",
        "textMuted",
        "accentColor",
      ] as const) {
        if (!surf[key] || !parseHexColor(surf[key])) {
          errors.push({
            level: "error",
            path: `${base}.config.surface.${key}`,
            message: `${key} must be a valid hex color (#RGB or #RRGGBB)`,
          });
        }
      }

      const ratio =
        surf.textPrimary && surf.cardBg
          ? contrastRatio(surf.textPrimary, surf.cardBg)
          : null;
      if (ratio !== null && ratio < 4.5) {
        errors.push({
          level: "error",
          path: `${base}.config.surface`,
          message: `WCAG AA contrast failed: textPrimary (${surf.textPrimary}) on cardBg (${surf.cardBg}) has ratio ${ratio.toFixed(2)}:1 (minimum 4.5:1)`,
        });
      }

      const cardLum = surf.cardBg ? relativeLuminance(surf.cardBg) : null;
      if (cardLum !== null) {
        const expectedDark = cardLum < 0.35;
        if (Boolean(surf.isDark) !== expectedDark) {
          errors.push({
            level: "error",
            path: `${base}.config.surface.isDark`,
            message: `isDark (${Boolean(surf.isDark)}) contradicts cardBg (${surf.cardBg}) luminance (${cardLum.toFixed(3)}; expected isDark=${expectedDark})`,
          });
        }
      }

      if (surf.deskTexturePath) {
        await validateLocalAsset(
          bundleDir,
          surf.deskTexturePath,
          "image",
          `${base}.config.surface.deskTexturePath`,
          errors
        );
      }
      if (surf.cardTexturePath) {
        await validateLocalAsset(
          bundleDir,
          surf.cardTexturePath,
          "image",
          `${base}.config.surface.cardTexturePath`,
          errors
        );
      }
    }

    // Envelope
    const env = cfg.envelope;
    if (!env) {
      errors.push({
        level: "error",
        path: `${base}.config.envelope`,
        message: "envelope config is required",
      });
    } else {
      for (const key of [
        "bodyBg",
        "flapBg",
        "borderColor",
        "sealBg",
        "sealText",
      ] as const) {
        if (!env[key] || !parseHexColor(env[key])) {
          errors.push({
            level: "error",
            path: `${base}.config.envelope.${key}`,
            message: `${key} must be a valid hex color (#RGB or #RRGGBB)`,
          });
        }
      }
      if (env.linerImagePath) {
        await validateLocalAsset(
          bundleDir,
          env.linerImagePath,
          "image",
          `${base}.config.envelope.linerImagePath`,
          errors
        );
      }
      if (env.waxSealIconPath) {
        await validateLocalAsset(
          bundleDir,
          env.waxSealIconPath,
          "image",
          `${base}.config.envelope.waxSealIconPath`,
          errors
        );
      }
    }

    // Layout
    const layout = cfg.layoutConfig;
    if (!layout) {
      errors.push({
        level: "error",
        path: `${base}.config.layoutConfig`,
        message: "layoutConfig is required",
      });
    } else {
      if (!VALID_FRAME_SHAPES.has(layout.frameShape)) {
        errors.push({
          level: "error",
          path: `${base}.config.layoutConfig.frameShape`,
          message: "frameShape must be 'rect', 'arch', 'polaroid', or 'editorial'",
        });
      }
      if (!VALID_INNER_BORDERS.has(layout.innerBorder)) {
        errors.push({
          level: "error",
          path: `${base}.config.layoutConfig.innerBorder`,
          message:
            "innerBorder must be 'none', 'dashed', 'double', or 'botanical'",
        });
      }
      if (!VALID_PHOTO_PLACEMENTS.has(layout.photoPlacement)) {
        errors.push({
          level: "error",
          path: `${base}.config.layoutConfig.photoPlacement`,
          message: "photoPlacement must be 'center', 'split', or 'full-bleed'",
        });
      }
      if (layout.textureOverlayPath) {
        await validateLocalAsset(
          bundleDir,
          layout.textureOverlayPath,
          "image",
          `${base}.config.layoutConfig.textureOverlayPath`,
          errors
        );
      }
    }

    // Labels
    if (
      !cfg.labels ||
      !cfg.labels.airMail?.trim() ||
      !cfg.labels.correspondence?.trim() ||
      !cfg.labels.stampLabel?.trim()
    ) {
      errors.push({
        level: "error",
        path: `${base}.config.labels`,
        message: "labels.airMail, labels.correspondence, and labels.stampLabel are required",
      });
    }

    // Ambient effect
    if (!cfg.ambientEffect || !VALID_AMBIENT_KINDS.has(cfg.ambientEffect.kind)) {
      errors.push({
        level: "error",
        path: `${base}.config.ambientEffect.kind`,
        message:
          "ambientEffect.kind must be 'none', 'falling-particles', 'twinkling-field', or 'soft-glow'",
      });
    } else if (cfg.ambientEffect.spritePath) {
      await validateLocalAsset(
        bundleDir,
        cfg.ambientEffect.spritePath,
        "image",
        `${base}.config.ambientEffect.spritePath`,
        errors
      );
    }

    // Audio
    if (!cfg.audio || !VALID_AUDIO_KINDS.has(cfg.audio.kind)) {
      errors.push({
        level: "error",
        path: `${base}.config.audio.kind`,
        message: "audio.kind must be 'none', 'spotify', or 'uploaded'",
      });
    } else if (cfg.audio.kind === "spotify") {
      if (!cfg.audio.spotifyUrl || !SPOTIFY_RE.test(cfg.audio.spotifyUrl.trim())) {
        errors.push({
          level: "error",
          path: `${base}.config.audio.spotifyUrl`,
          message:
            "spotifyUrl must match https://open.spotify.com/(track|album|playlist)/<id>",
        });
      }
    } else if (cfg.audio.kind === "uploaded") {
      if (!cfg.audio.audioPath && !cfg.audio.audioUrl) {
        errors.push({
          level: "error",
          path: `${base}.config.audio.audioPath`,
          message: "uploaded audio requires audioPath or audioUrl",
        });
      }
      if (cfg.audio.audioPath) {
        await validateLocalAsset(
          bundleDir,
          cfg.audio.audioPath,
          "audio",
          `${base}.config.audio.audioPath`,
          errors
        );
      } else if (cfg.audio.audioUrl && !isValidHttpUrl(cfg.audio.audioUrl)) {
        errors.push({
          level: "error",
          path: `${base}.config.audio.audioUrl`,
          message: "audioUrl must be a valid http(s) URL",
        });
      }
    }

    // Motion mood
    if (!VALID_MOTION_MOODS.has(cfg.motionMood)) {
      errors.push({
        level: "error",
        path: `${base}.config.motionMood`,
        message: "motionMood must be 'gentle', 'crisp', or 'playful'",
      });
    }

    // Optional theatrical revealScene
    if (cfg.revealScene !== undefined) {
      const rs = cfg.revealScene;
      const rsBase = `${base}.config.revealScene`;
      const validBreaks = new Set([
        "frost-spread",
        "paw-swat",
        "paper-part",
        "neon-ignite",
        "wax-soften",
      ]);
      const validCameras = new Set([
        "push-through",
        "push-then-pan",
        "pan-horizontal",
        "forward-glide",
        "still-drift",
      ]);
      const validMoments = new Set([
        "window-open",
        "wipe-across",
        "parallax-glide",
        "staggered-glow",
        "single-drift",
      ]);
      const validEnter = new Set(["center", "left", "right", "top", "bottom"]);

      if (!rs || typeof rs !== "object") {
        errors.push({
          level: "error",
          path: rsBase,
          message: "revealScene must be an object",
        });
      } else {
        if (rs.version !== undefined && rs.version !== 1) {
          errors.push({
            level: "error",
            path: `${rsBase}.version`,
            message: "revealScene.version must be 1",
          });
        }
        if (
          !rs.direction ||
          typeof rs.direction !== "string" ||
          rs.direction.trim().length === 0 ||
          rs.direction.trim().length > 240
        ) {
          errors.push({
            level: "error",
            path: `${rsBase}.direction`,
            message: "revealScene.direction is required (max 240 chars)",
          });
        }
        if (!validBreaks.has(rs.breakEffect)) {
          errors.push({
            level: "error",
            path: `${rsBase}.breakEffect`,
            message:
              "breakEffect must be one of frost-spread, paw-swat, paper-part, neon-ignite, wax-soften",
          });
        }
        if (!validCameras.has(rs.cameraMove)) {
          errors.push({
            level: "error",
            path: `${rsBase}.cameraMove`,
            message:
              "cameraMove must be one of push-through, push-then-pan, pan-horizontal, forward-glide, still-drift",
          });
        }
        if (!validMoments.has(rs.signatureMoment)) {
          errors.push({
            level: "error",
            path: `${rsBase}.signatureMoment`,
            message:
              "signatureMoment must be one of window-open, wipe-across, parallax-glide, staggered-glow, single-drift",
          });
        }
        if (
          rs.durationMs !== undefined &&
          (typeof rs.durationMs !== "number" ||
            rs.durationMs < 2400 ||
            rs.durationMs > 4800)
        ) {
          errors.push({
            level: "error",
            path: `${rsBase}.durationMs`,
            message: "revealScene.durationMs must be between 2400 and 4800",
          });
        }
        if (
          rs.portalZoomScale !== undefined &&
          (typeof rs.portalZoomScale !== "number" ||
            rs.portalZoomScale < 1.05 ||
            rs.portalZoomScale > 8)
        ) {
          errors.push({
            level: "error",
            path: `${rsBase}.portalZoomScale`,
            message: "revealScene.portalZoomScale must be between 1.05 and 8.0",
          });
        }
        if (rs.beatDurationsMs) {
          const b = rs.beatDurationsMs;
          if (
            (b.closeUp !== undefined && (b.closeUp < 200 || b.closeUp > 3000)) ||
            (b.break !== undefined && (b.break < 200 || b.break > 3000)) ||
            (b.crossing !== undefined && (b.crossing < 300 || b.crossing > 3000)) ||
            (b.establishing !== undefined &&
              (b.establishing < 800 || b.establishing > 3000)) ||
            (b.landing !== undefined && (b.landing < 300 || b.landing > 3000))
          ) {
            errors.push({
              level: "error",
              path: `${rsBase}.beatDurationsMs`,
              message:
                "beatDurationsMs values are out of safe pacing bounds (establishing >= 800ms)",
            });
          }
        }
        if (!Array.isArray(rs.layers) || rs.layers.length < 1 || rs.layers.length > 4) {
          errors.push({
            level: "error",
            path: `${rsBase}.layers`,
            message: "revealScene.layers must contain between 1 and 4 layers",
          });
        } else {
          for (let li = 0; li < rs.layers.length; li++) {
            const layer = rs.layers[li];
            const lBase = `${rsBase}.layers[${li}]`;
            if (!layer.id || !layer.id.trim() || layer.id.trim().length > 64) {
              errors.push({
                level: "error",
                path: `${lBase}.id`,
                message: "layer id is required (max 64 chars)",
              });
            }
            if (typeof layer.depth !== "number" || layer.depth < 0 || layer.depth > 3) {
              errors.push({
                level: "error",
                path: `${lBase}.depth`,
                message: "layer depth must be between 0 and 3",
              });
            }
            if (layer.enterFrom && !validEnter.has(layer.enterFrom)) {
              errors.push({
                level: "error",
                path: `${lBase}.enterFrom`,
                message: "layer enterFrom must be center, left, right, top, or bottom",
              });
            }
            if (
              layer.opacity !== undefined &&
              (typeof layer.opacity !== "number" || layer.opacity < 0 || layer.opacity > 1)
            ) {
              errors.push({
                level: "error",
                path: `${lBase}.opacity`,
                message: "layer opacity must be between 0 and 1",
              });
            }
            if (
              layer.entryScale !== undefined &&
              (typeof layer.entryScale !== "number" ||
                layer.entryScale < 0.2 ||
                layer.entryScale > 3)
            ) {
              errors.push({
                level: "error",
                path: `${lBase}.entryScale`,
                message: "layer entryScale must be between 0.2 and 3.0",
              });
            }
            if (
              layer.entryRotateDeg !== undefined &&
              (typeof layer.entryRotateDeg !== "number" ||
                layer.entryRotateDeg < -360 ||
                layer.entryRotateDeg > 360)
            ) {
              errors.push({
                level: "error",
                path: `${lBase}.entryRotateDeg`,
                message: "layer entryRotateDeg must be between -360 and 360",
              });
            }
            if (
              layer.entrySkewXDeg !== undefined &&
              (typeof layer.entrySkewXDeg !== "number" ||
                layer.entrySkewXDeg < -45 ||
                layer.entrySkewXDeg > 45)
            ) {
              errors.push({
                level: "error",
                path: `${lBase}.entrySkewXDeg`,
                message: "layer entrySkewXDeg must be between -45 and 45",
              });
            }
            if (
              layer.fit !== undefined &&
              layer.fit !== "cover" &&
              layer.fit !== "contain"
            ) {
              errors.push({
                level: "error",
                path: `${lBase}.fit`,
                message: "layer fit must be 'cover' or 'contain'",
              });
            }
            if (
              layer.xPct !== undefined &&
              (typeof layer.xPct !== "number" || layer.xPct < -50 || layer.xPct > 150)
            ) {
              errors.push({
                level: "error",
                path: `${lBase}.xPct`,
                message: "layer xPct must be between -50 and 150",
              });
            }
            if (
              layer.yPct !== undefined &&
              (typeof layer.yPct !== "number" || layer.yPct < -50 || layer.yPct > 150)
            ) {
              errors.push({
                level: "error",
                path: `${lBase}.yPct`,
                message: "layer yPct must be between -50 and 150",
              });
            }
            if (
              layer.widthPct !== undefined &&
              (typeof layer.widthPct !== "number" ||
                layer.widthPct < 5 ||
                layer.widthPct > 120)
            ) {
              errors.push({
                level: "error",
                path: `${lBase}.widthPct`,
                message: "layer widthPct must be between 5 and 120",
              });
            }
            if (!layer.imagePath && !layer.imageUrl) {
              errors.push({
                level: "error",
                path: `${lBase}.imagePath`,
                message: "layer requires imagePath or imageUrl",
              });
            } else if (layer.imagePath) {
              await validateLocalAsset(
                bundleDir,
                layer.imagePath,
                "image",
                `${lBase}.imagePath`,
                errors
              );
            } else if (layer.imageUrl && !isValidHttpUrl(layer.imageUrl)) {
              errors.push({
                level: "error",
                path: `${lBase}.imageUrl`,
                message: "layer imageUrl must be a valid http(s) URL",
              });
            }
          }
        }
        if (rs.sfxAudioPath) {
          await validateLocalAsset(
            bundleDir,
            rs.sfxAudioPath,
            "audio",
            `${rsBase}.sfxAudioPath`,
            errors
          );
        } else if (rs.sfxAudioUrl && !isValidHttpUrl(rs.sfxAudioUrl)) {
          errors.push({
            level: "error",
            path: `${rsBase}.sfxAudioUrl`,
            message: "sfxAudioUrl must be a valid http(s) URL",
          });
        }
      }
    }

    // Cross-reference advisory warnings
    if (
      cfg.fontSlug &&
      !bundleFontSlugs.has(cfg.fontSlug) &&
      !DEFAULT_FONT_SLUGS.has(cfg.fontSlug)
    ) {
      warnings.push({
        level: "warning",
        path: `${base}.config.fontSlug`,
        message: `fontSlug '${cfg.fontSlug}' is not defined in this bundle or default fonts (ensure it exists in the target catalog)`,
      });
    }
    if (Array.isArray(cfg.featuredPackSlugs)) {
      for (const ps of cfg.featuredPackSlugs) {
        if (!bundlePackSlugs.has(ps)) {
          warnings.push({
            level: "warning",
            path: `${base}.config.featuredPackSlugs`,
            message: `featuredPackSlug '${ps}' is not defined in this bundle (ensure it exists in the target catalog)`,
          });
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    manifest,
    errors,
    warnings,
  };
}

interface RemoteFont {
  id: string;
  slug: string;
}

interface RemoteSticker {
  id: string;
  label: string;
}

interface RemoteStickerPack {
  id: string;
  slug: string;
  stickers?: RemoteSticker[];
}

interface RemoteTheme {
  id: string;
  slug: string;
}

interface UploadedImageResult {
  url: string;
  width: number;
  height: number;
}

async function apiRequest<T>(
  fetchImpl: typeof fetch,
  url: string,
  token: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  const res = await fetchImpl(url, { ...init, headers });
  if (res.status === 204) {
    return undefined as T;
  }
  const text = await res.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  if (!res.ok) {
    const obj =
      body && typeof body === "object"
        ? (body as Record<string, unknown>)
        : null;
    const msg =
      obj && typeof obj.message === "string" && obj.message.length > 0
        ? obj.message
        : obj && typeof obj.error === "string" && obj.error.length > 0
          ? obj.error
          : `HTTP ${res.status}`;
    const traceId =
      obj && typeof obj.trace_id === "string" && obj.trace_id.length > 0
        ? obj.trace_id
        : res.headers.get("X-Trace-Id") || "";
    const traceSuffix = traceId ? ` [trace_id=${traceId}]` : "";
    throw new Error(`${init.method ?? "GET"} ${url} failed (${res.status}): ${msg}${traceSuffix}`);
  }
  if (
    body &&
    typeof body === "object" &&
    "trace_id" in body &&
    "message" in body
  ) {
    return (body as { data?: T }).data as T;
  }
  return body as T;
}

async function uploadLocalAsset(
  fetchImpl: typeof fetch,
  apiBase: string,
  token: string,
  bundleDir: string,
  relPath: string,
  kind: "image" | "font" | "audio"
): Promise<UploadedImageResult | { url: string }> {
  const resolved = resolveSafeAssetPath(bundleDir, relPath);
  if (!resolved.ok) {
    throw new Error(resolved.error);
  }
  const file = Bun.file(resolved.fullPath);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check =
    kind === "image"
      ? inspectImageBytes(bytes)
      : kind === "font"
        ? inspectFontBytes(bytes)
        : inspectAudioBytes(bytes);
  if (!check.ok) {
    throw new Error(`${relPath}: ${check.error}`);
  }

  const form = new FormData();
  const filename = relPath.split("/").pop() || `asset.${kind}`;
  form.append("file", new Blob([bytes], { type: check.mime }), filename);

  return apiRequest<UploadedImageResult>(
    fetchImpl,
    `${apiBase}/api/v1/admin/uploads/${kind}`,
    token,
    {
      method: "POST",
      body: form,
    }
  );
}

export async function pushBundle(
  bundleDir: string,
  options: PushOptions,
  fetchImpl: typeof fetch = fetch
): Promise<PushSummary> {
  const validation = await validateBundle(bundleDir);
  if (!validation.valid || !validation.manifest) {
    const details = validation.errors
      .map((e) => `  - ${e.path}: ${e.message}`)
      .join("\n");
    throw new Error(`Bundle validation failed:\n${details}`);
  }

  const summary: PushSummary = {
    validated: true,
    dryRun: Boolean(options.validateOnly || options.dryRun),
    uploads: 0,
    fontsCreated: 0,
    fontsUpdated: 0,
    packsCreated: 0,
    packsUpdated: 0,
    stickersCreated: 0,
    stickersUpdated: 0,
    stickersPruned: 0,
    themesCreated: 0,
    themesUpdated: 0,
  };

  if (options.validateOnly || options.dryRun) {
    return summary;
  }

  const token = options.token?.trim();
  if (!token) {
    throw new Error(
      "Missing POSTCARD_ADMIN_TOKEN. Export a valid Clerk admin Bearer JWT in POSTCARD_ADMIN_TOKEN before pushing."
    );
  }

  const apiBase = options.apiUrl.replace(/\/+$/, "");
  const manifest = validation.manifest;
  const resolveStatus = (s?: CatalogStatus): CatalogStatus =>
    options.statusOverride ?? s ?? "published";

  // 1. Upsert Fonts
  const fonts = manifest.fonts ?? [];
  if (fonts.length > 0) {
    const existing = await apiRequest<{ fonts: RemoteFont[] }>(
      fetchImpl,
      `${apiBase}/api/v1/admin/fonts`,
      token
    );
    const bySlug = new Map(existing.fonts.map((f) => [f.slug, f.id]));

    for (let i = 0; i < fonts.length; i++) {
      const f = fonts[i];
      let fileUrl = f.fileUrl ?? "";
      if (f.source === "woff2" && f.filePath) {
        const up = await uploadLocalAsset(
          fetchImpl,
          apiBase,
          token,
          bundleDir,
          f.filePath,
          "font"
        );
        fileUrl = up.url;
        summary.uploads++;
      }

      const payload = {
        slug: f.slug.trim().toLowerCase(),
        name: f.name.trim(),
        source: f.source,
        cssFamily: f.cssFamily.trim(),
        googleWeights: f.source === "google" ? (f.googleWeights ?? [400]) : [],
        fileUrl: f.source === "woff2" ? fileUrl : "",
        status: resolveStatus(f.status),
        sortOrder: f.sortOrder ?? i + 1,
      };

      const existingId = bySlug.get(payload.slug);
      if (existingId) {
        await apiRequest(
          fetchImpl,
          `${apiBase}/api/v1/admin/fonts/${encodeURIComponent(existingId)}`,
          token,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }
        );
        summary.fontsUpdated++;
      } else {
        await apiRequest(fetchImpl, `${apiBase}/api/v1/admin/fonts`, token, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        summary.fontsCreated++;
      }
    }
  }

  // 2. Upsert Sticker Packs + Stickers
  const packs = manifest.stickerPacks ?? [];
  if (packs.length > 0) {
    const existing = await apiRequest<{ stickerPacks: RemoteStickerPack[] }>(
      fetchImpl,
      `${apiBase}/api/v1/admin/sticker-packs`,
      token
    );
    const bySlug = new Map(existing.stickerPacks.map((p) => [p.slug, p]));

    for (let i = 0; i < packs.length; i++) {
      const p = packs[i];
      let coverUrl = p.coverUrl ?? "";
      if (p.coverPath) {
        const up = await uploadLocalAsset(
          fetchImpl,
          apiBase,
          token,
          bundleDir,
          p.coverPath,
          "image"
        );
        coverUrl = up.url;
        summary.uploads++;
      }

      const packPayload = {
        slug: p.slug.trim().toLowerCase(),
        name: p.name.trim(),
        description: p.description?.trim() ?? "",
        coverUrl,
        status: resolveStatus(p.status),
        sortOrder: p.sortOrder ?? i + 1,
      };

      const existingPack = bySlug.get(packPayload.slug);
      let packId: string;
      if (existingPack) {
        await apiRequest(
          fetchImpl,
          `${apiBase}/api/v1/admin/sticker-packs/${encodeURIComponent(existingPack.id)}`,
          token,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(packPayload),
          }
        );
        packId = existingPack.id;
        summary.packsUpdated++;
      } else {
        const created = await apiRequest<RemoteStickerPack>(
          fetchImpl,
          `${apiBase}/api/v1/admin/sticker-packs`,
          token,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(packPayload),
          }
        );
        packId = created.id;
        summary.packsCreated++;
      }

      const existingStickersByLabel = new Map(
        (existingPack?.stickers ?? []).map((st) => [
          st.label.trim().toLowerCase(),
          st.id,
        ])
      );
      const seenLabels = new Set<string>();

      for (let j = 0; j < p.stickers.length; j++) {
        const st = p.stickers[j];
        let imageUrl = st.imageUrl ?? "";
        let width = st.width ?? 0;
        let height = st.height ?? 0;
        if (st.imagePath) {
          const up = (await uploadLocalAsset(
            fetchImpl,
            apiBase,
            token,
            bundleDir,
            st.imagePath,
            "image"
          )) as UploadedImageResult;
          imageUrl = up.url;
          width = up.width ?? width;
          height = up.height ?? height;
          summary.uploads++;
        }

        const stickerPayload = {
          label: st.label.trim(),
          imageUrl,
          width,
          height,
          defaultScale: st.defaultScale ?? 1,
          defaultTiltDeg: st.defaultTiltDeg ?? 0,
          sortOrder: st.sortOrder ?? j + 1,
        };

        const normLabel = stickerPayload.label.toLowerCase();
        seenLabels.add(normLabel);
        const existingStickerId = existingStickersByLabel.get(normLabel);
        if (existingStickerId) {
          await apiRequest(
            fetchImpl,
            `${apiBase}/api/v1/admin/stickers/${encodeURIComponent(existingStickerId)}`,
            token,
            {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(stickerPayload),
            }
          );
          summary.stickersUpdated++;
        } else {
          await apiRequest(
            fetchImpl,
            `${apiBase}/api/v1/admin/sticker-packs/${encodeURIComponent(packId)}/stickers`,
            token,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(stickerPayload),
            }
          );
          summary.stickersCreated++;
        }
      }

      if (options.pruneStickers && existingPack?.stickers) {
        for (const oldSticker of existingPack.stickers) {
          if (!seenLabels.has(oldSticker.label.trim().toLowerCase())) {
            await apiRequest(
              fetchImpl,
              `${apiBase}/api/v1/admin/stickers/${encodeURIComponent(oldSticker.id)}`,
              token,
              { method: "DELETE" }
            );
            summary.stickersPruned++;
          }
        }
      }
    }
  }

  // 3. Upsert Theme Worlds
  const themes = manifest.themes ?? [];
  if (themes.length > 0) {
    const existing = await apiRequest<{ themes: RemoteTheme[] }>(
      fetchImpl,
      `${apiBase}/api/v1/admin/themes`,
      token
    );
    const bySlug = new Map(existing.themes.map((t) => [t.slug, t.id]));

    for (let i = 0; i < themes.length; i++) {
      const t = themes[i];
      const cfg = t.config;

      const surface: Record<string, unknown> = {
        deskBg: cfg.surface.deskBg,
        cardBg: cfg.surface.cardBg,
        cardBorder: cfg.surface.cardBorder,
        textPrimary: cfg.surface.textPrimary,
        textMuted: cfg.surface.textMuted,
        accentColor: cfg.surface.accentColor,
        isDark: Boolean(cfg.surface.isDark),
      };
      if (cfg.surface.deskTexturePath) {
        const up = await uploadLocalAsset(
          fetchImpl,
          apiBase,
          token,
          bundleDir,
          cfg.surface.deskTexturePath,
          "image"
        );
        surface.deskTextureUrl = up.url;
        summary.uploads++;
      } else if (cfg.surface.deskTextureUrl) {
        surface.deskTextureUrl = cfg.surface.deskTextureUrl;
      }
      if (cfg.surface.cardTexturePath) {
        const up = await uploadLocalAsset(
          fetchImpl,
          apiBase,
          token,
          bundleDir,
          cfg.surface.cardTexturePath,
          "image"
        );
        surface.cardTextureUrl = up.url;
        summary.uploads++;
      } else if (cfg.surface.cardTextureUrl) {
        surface.cardTextureUrl = cfg.surface.cardTextureUrl;
      }

      const envelope: Record<string, unknown> = {
        bodyBg: cfg.envelope.bodyBg,
        flapBg: cfg.envelope.flapBg,
        borderColor: cfg.envelope.borderColor,
        sealBg: cfg.envelope.sealBg,
        sealText: cfg.envelope.sealText,
        stripeBorder: Boolean(cfg.envelope.stripeBorder),
      };
      if (cfg.envelope.linerImagePath) {
        const up = await uploadLocalAsset(
          fetchImpl,
          apiBase,
          token,
          bundleDir,
          cfg.envelope.linerImagePath,
          "image"
        );
        envelope.linerImageUrl = up.url;
        summary.uploads++;
      } else if (cfg.envelope.linerImageUrl) {
        envelope.linerImageUrl = cfg.envelope.linerImageUrl;
      }
      if (cfg.envelope.waxSealIconPath) {
        const up = await uploadLocalAsset(
          fetchImpl,
          apiBase,
          token,
          bundleDir,
          cfg.envelope.waxSealIconPath,
          "image"
        );
        envelope.waxSealIconUrl = up.url;
        summary.uploads++;
      } else if (cfg.envelope.waxSealIconUrl) {
        envelope.waxSealIconUrl = cfg.envelope.waxSealIconUrl;
      }

      const layoutConfig: Record<string, unknown> = {
        frameShape: cfg.layoutConfig.frameShape,
        innerBorder: cfg.layoutConfig.innerBorder,
        photoPlacement: cfg.layoutConfig.photoPlacement,
        ...(cfg.layoutConfig.textureOpacity !== undefined
          ? { textureOpacity: cfg.layoutConfig.textureOpacity }
          : {}),
      };
      if (cfg.layoutConfig.textureOverlayPath) {
        const up = await uploadLocalAsset(
          fetchImpl,
          apiBase,
          token,
          bundleDir,
          cfg.layoutConfig.textureOverlayPath,
          "image"
        );
        layoutConfig.textureOverlayUrl = up.url;
        summary.uploads++;
      } else if (cfg.layoutConfig.textureOverlayUrl) {
        layoutConfig.textureOverlayUrl = cfg.layoutConfig.textureOverlayUrl;
      }

      const ambientEffect: Record<string, unknown> = {
        kind: cfg.ambientEffect.kind,
        ...(cfg.ambientEffect.color ? { color: cfg.ambientEffect.color } : {}),
        ...(cfg.ambientEffect.intensity !== undefined
          ? { intensity: cfg.ambientEffect.intensity }
          : {}),
        ...(cfg.ambientEffect.count !== undefined
          ? { count: cfg.ambientEffect.count }
          : {}),
      };
      if (cfg.ambientEffect.spritePath) {
        const up = await uploadLocalAsset(
          fetchImpl,
          apiBase,
          token,
          bundleDir,
          cfg.ambientEffect.spritePath,
          "image"
        );
        ambientEffect.spriteUrl = up.url;
        summary.uploads++;
      } else if (cfg.ambientEffect.spriteUrl) {
        ambientEffect.spriteUrl = cfg.ambientEffect.spriteUrl;
      }

      const audio: Record<string, unknown> = {
        kind: cfg.audio.kind,
        ...(cfg.audio.title ? { title: cfg.audio.title } : {}),
      };
      if (cfg.audio.kind === "spotify" && cfg.audio.spotifyUrl) {
        audio.spotifyUrl = cfg.audio.spotifyUrl.trim();
      } else if (cfg.audio.kind === "uploaded") {
        if (cfg.audio.audioPath) {
          const up = await uploadLocalAsset(
            fetchImpl,
            apiBase,
            token,
            bundleDir,
            cfg.audio.audioPath,
            "audio"
          );
          audio.audioUrl = up.url;
          summary.uploads++;
        } else if (cfg.audio.audioUrl) {
          audio.audioUrl = cfg.audio.audioUrl;
        }
      }

      let revealScene: Record<string, unknown> | undefined;
      if (cfg.revealScene) {
        const rs = cfg.revealScene;
        const uploadedLayers: Record<string, unknown>[] = [];
        for (const layer of rs.layers) {
          let imageUrl = layer.imageUrl ?? "";
          if (layer.imagePath) {
            const up = await uploadLocalAsset(
              fetchImpl,
              apiBase,
              token,
              bundleDir,
              layer.imagePath,
              "image"
            );
            imageUrl = up.url;
            summary.uploads++;
          }
          uploadedLayers.push({
            id: layer.id.trim(),
            imageUrl,
            depth: layer.depth,
            ...(layer.enterFrom ? { enterFrom: layer.enterFrom } : {}),
            ...(layer.opacity !== undefined ? { opacity: layer.opacity } : {}),
            ...(layer.staggerOrder !== undefined
              ? { staggerOrder: layer.staggerOrder }
              : {}),
            ...(layer.entryScale !== undefined
              ? { entryScale: layer.entryScale }
              : {}),
            ...(layer.entryRotateDeg !== undefined
              ? { entryRotateDeg: layer.entryRotateDeg }
              : {}),
            ...(layer.entrySkewXDeg !== undefined
              ? { entrySkewXDeg: layer.entrySkewXDeg }
              : {}),
            ...(layer.fit ? { fit: layer.fit } : {}),
            ...(layer.xPct !== undefined ? { xPct: layer.xPct } : {}),
            ...(layer.yPct !== undefined ? { yPct: layer.yPct } : {}),
            ...(layer.widthPct !== undefined
              ? { widthPct: layer.widthPct }
              : {}),
          });
        }

        let sfxAudioUrl = rs.sfxAudioUrl;
        if (rs.sfxAudioPath) {
          const up = await uploadLocalAsset(
            fetchImpl,
            apiBase,
            token,
            bundleDir,
            rs.sfxAudioPath,
            "audio"
          );
          sfxAudioUrl = up.url;
          summary.uploads++;
        }

        revealScene = {
          version: 1,
          direction: rs.direction.trim(),
          ...(rs.durationMs !== undefined ? { durationMs: rs.durationMs } : {}),
          breakEffect: rs.breakEffect,
          cameraMove: rs.cameraMove,
          signatureMoment: rs.signatureMoment,
          ...(rs.portalZoomScale !== undefined
            ? { portalZoomScale: rs.portalZoomScale }
            : {}),
          ...(rs.backdropColor ? { backdropColor: rs.backdropColor } : {}),
          ...(rs.leakColor ? { leakColor: rs.leakColor } : {}),
          layers: uploadedLayers,
          ...(sfxAudioUrl ? { sfxAudioUrl } : {}),
          ...(rs.sfxTitle ? { sfxTitle: rs.sfxTitle } : {}),
          ...(rs.beatDurationsMs ? { beatDurationsMs: rs.beatDurationsMs } : {}),
        };
      }

      const themePayload = {
        slug: t.slug.trim().toLowerCase(),
        name: t.name.trim(),
        tagline: t.tagline.trim(),
        status: resolveStatus(t.status),
        sortOrder: t.sortOrder ?? i + 1,
        config: {
          surface,
          envelope,
          layoutConfig,
          ...(cfg.fontSlug ? { fontSlug: cfg.fontSlug } : {}),
          featuredPackSlugs: cfg.featuredPackSlugs ?? [],
          labels: cfg.labels,
          ambientEffect,
          audio,
          motionMood: cfg.motionMood,
          ...(revealScene ? { revealScene } : {}),
        },
      };

      const existingId = bySlug.get(themePayload.slug);
      if (existingId) {
        await apiRequest(
          fetchImpl,
          `${apiBase}/api/v1/admin/themes/${encodeURIComponent(existingId)}`,
          token,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(themePayload),
          }
        );
        summary.themesUpdated++;
      } else {
        await apiRequest(fetchImpl, `${apiBase}/api/v1/admin/themes`, token, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(themePayload),
        });
        summary.themesCreated++;
      }
    }
  }

  return summary;
}

export function parseCliArgs(argv: string[]): {
  bundleDir: string;
  options: PushOptions;
} {
  let bundleDir = "";
  let apiUrl = process.env.POSTCARD_API_URL || "http://localhost:8080";
  let validateOnly = false;
  let dryRun = false;
  let statusOverride: CatalogStatus | undefined;
  let pruneStickers = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--validate") {
      validateOnly = true;
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--prune-stickers") {
      pruneStickers = true;
    } else if (arg === "--api-url") {
      const val = argv[++i];
      if (!val) throw new Error("--api-url requires a value");
      apiUrl = val;
    } else if (arg === "--status") {
      const val = argv[++i] as CatalogStatus;
      if (!val || !VALID_STATUSES.has(val)) {
        throw new Error("--status must be 'draft', 'published', or 'archived'");
      }
      statusOverride = val;
    } else if (arg === "-h" || arg === "--help") {
      console.log(
        `Usage: bun catalog/scripts/push-bundle.ts <bundle-dir> [options]\n\n` +
          `Options:\n` +
          `  --validate                 Validate bundle.json and local assets offline\n` +
          `  --dry-run                  Alias for offline validation without pushing\n` +
          `  --api-url <url>            Target API base URL (default: http://localhost:8080)\n` +
          `  --status <draft|published|archived>  Override status for all pushed items\n` +
          `  --prune-stickers           Delete remote stickers not present in the bundle\n\n` +
          `Environment:\n` +
          `  POSTCARD_ADMIN_TOKEN       Clerk admin Bearer JWT (required when pushing)\n` +
          `  POSTCARD_API_URL           Default API base URL\n`
      );
      process.exit(0);
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!bundleDir) {
      bundleDir = arg;
    } else {
      throw new Error(`Unexpected positional argument: ${arg}`);
    }
  }

  if (!bundleDir) {
    throw new Error("Missing <bundle-dir> argument. Run with --help for usage.");
  }

  return {
    bundleDir,
    options: {
      apiUrl,
      token: process.env.POSTCARD_ADMIN_TOKEN,
      validateOnly,
      dryRun,
      statusOverride,
      pruneStickers,
    },
  };
}

if (import.meta.main) {
  try {
    const { bundleDir, options } = parseCliArgs(Bun.argv.slice(2));
    const validation = await validateBundle(bundleDir);
    for (const w of validation.warnings) {
      console.warn(`WARN  ${w.path}: ${w.message}`);
    }
    if (!validation.valid) {
      for (const e of validation.errors) {
        console.error(`ERROR ${e.path}: ${e.message}`);
      }
      process.exit(1);
    }

    if (options.validateOnly || options.dryRun) {
      const m = validation.manifest!;
      console.log(
        `OK    Bundle '${bundleDir}' is valid ` +
          `(fonts=${m.fonts?.length ?? 0}, stickerPacks=${m.stickerPacks?.length ?? 0}, themes=${m.themes?.length ?? 0}).`
      );
      process.exit(0);
    }

    const summary = await pushBundle(bundleDir, options);
    console.log(
      `OK    Pushed '${bundleDir}' -> ${options.apiUrl}\n` +
        `      uploads=${summary.uploads}, ` +
        `fonts(+${summary.fontsCreated}/~${summary.fontsUpdated}), ` +
        `packs(+${summary.packsCreated}/~${summary.packsUpdated}), ` +
        `stickers(+${summary.stickersCreated}/~${summary.stickersUpdated}/-${summary.stickersPruned}), ` +
        `themes(+${summary.themesCreated}/~${summary.themesUpdated})`
    );
  } catch (err) {
    console.error(`FAIL  ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
