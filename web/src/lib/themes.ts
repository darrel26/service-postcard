export type SurfaceId =
  | "warm-linen"
  | "kraft-paper"
  | "midnight-velvet"
  | "polaroid-matte"
  | "botanical-cotton"
  | "editorial-ivory";

export type EnvelopeId =
  | "air-mail-stripe"
  | "kraft-clasp"
  | "velvet-gold"
  | "sky-linen"
  | "sage-deckle"
  | "minimal-ivory";

export type LayoutId =
  | "classic-split"
  | "scrapbook-collage"
  | "candlelight-arch"
  | "polaroid-drop"
  | "botanical-border"
  | "editorial-frame";

export type AccentId =
  | "airmail-stamp"
  | "washi-tape"
  | "wax-seal-rose"
  | "wax-seal-gold"
  | "pressed-fern"
  | "postmark-circle"
  | "gold-stars"
  | "vintage-ticket";

export type TypographyId =
  | "serif-editorial"
  | "handwritten-note"
  | "typewriter-postal"
  | "modern-clean";

export type MotionMood = "gentle" | "crisp" | "playful";

export interface ThemeRecipe {
  presetId: string;
  surface: SurfaceId;
  envelope: EnvelopeId;
  layout: LayoutId;
  accents: AccentId[];
  typography: TypographyId;
  motionMood: MotionMood;
}

export interface ThemePreset {
  id: string;
  name: string;
  tagline: string;
  recipe: ThemeRecipe;
}

export interface SurfaceToken {
  id: SurfaceId;
  label: string;
  deskBg: string;
  cardBg: string;
  cardBorder: string;
  textPrimary: string;
  textMuted: string;
  accentColor: string;
  isDark?: boolean;
}

export interface EnvelopeToken {
  id: EnvelopeId;
  label: string;
  bodyBg: string;
  flapBg: string;
  borderColor: string;
  sealBg: string;
  sealText: string;
  stripeBorder?: boolean;
}

export interface TypographyToken {
  id: TypographyId;
  label: string;
  headingClass: string;
  bodyClass: string;
  fontFamily: string;
}

export interface AccentToken {
  id: AccentId;
  label: string;
  badgeText: string;
  tiltDeg: number;
  bgColor: string;
  textColor: string;
  borderColor: string;
}

export const SURFACE_TOKENS: Record<SurfaceId, SurfaceToken> = {
  "warm-linen": {
    id: "warm-linen",
    label: "Warm Linen",
    deskBg: "#efe7da",
    cardBg: "#fcf9f2",
    cardBorder: "#d9ccb8",
    textPrimary: "#2b2119",
    textMuted: "#6c5b4b",
    accentColor: "#a8382b",
  },
  "kraft-paper": {
    id: "kraft-paper",
    label: "Kraft Paper",
    deskBg: "#e8dcc9",
    cardBg: "#f5ead6",
    cardBorder: "#c8b08e",
    textPrimary: "#2f2419",
    textMuted: "#6d5841",
    accentColor: "#b85d38",
  },
  "midnight-velvet": {
    id: "midnight-velvet",
    label: "Midnight Velvet",
    deskBg: "#151722",
    cardBg: "#1f2233",
    cardBorder: "#453d56",
    textPrimary: "#f7efe0",
    textMuted: "#c3b7a6",
    accentColor: "#d9a95c",
    isDark: true,
  },
  "polaroid-matte": {
    id: "polaroid-matte",
    label: "Polaroid Matte",
    deskBg: "#e4ebf0",
    cardBg: "#ffffff",
    cardBorder: "#d4dce2",
    textPrimary: "#1f2933",
    textMuted: "#5c6b78",
    accentColor: "#2f6b8a",
  },
  "botanical-cotton": {
    id: "botanical-cotton",
    label: "Botanical Cotton",
    deskBg: "#e6ece4",
    cardBg: "#fafbf8",
    cardBorder: "#c4d1bf",
    textPrimary: "#223026",
    textMuted: "#566a5c",
    accentColor: "#486b4e",
  },
  "editorial-ivory": {
    id: "editorial-ivory",
    label: "Editorial Ivory",
    deskBg: "#f0eee9",
    cardBg: "#fffdf9",
    cardBorder: "#dad4c8",
    textPrimary: "#1a1917",
    textMuted: "#66625b",
    accentColor: "#1a1917",
  },
};

export const ENVELOPE_TOKENS: Record<EnvelopeId, EnvelopeToken> = {
  "air-mail-stripe": {
    id: "air-mail-stripe",
    label: "Air Mail Stripe",
    bodyBg: "#f8f4ea",
    flapBg: "#efe7d6",
    borderColor: "#c8baa0",
    sealBg: "#a8382b",
    sealText: "#fdf7ef",
    stripeBorder: true,
  },
  "kraft-clasp": {
    id: "kraft-clasp",
    label: "Kraft Clasp",
    bodyBg: "#d6b88d",
    flapBg: "#c9a777",
    borderColor: "#a8875a",
    sealBg: "#8a4227",
    sealText: "#fff5ea",
  },
  "velvet-gold": {
    id: "velvet-gold",
    label: "Velvet & Gold",
    bodyBg: "#25293f",
    flapBg: "#1d2033",
    borderColor: "#5b4f6e",
    sealBg: "#c99643",
    sealText: "#1b1610",
  },
  "sky-linen": {
    id: "sky-linen",
    label: "Sky Linen",
    bodyBg: "#dce7ef",
    flapBg: "#cddbe6",
    borderColor: "#acc2d3",
    sealBg: "#2f6b8a",
    sealText: "#f5fbff",
  },
  "sage-deckle": {
    id: "sage-deckle",
    label: "Sage Deckle",
    bodyBg: "#d5e0d1",
    flapBg: "#c5d3bf",
    borderColor: "#a3b69c",
    sealBg: "#486b4e",
    sealText: "#f7faf6",
  },
  "minimal-ivory": {
    id: "minimal-ivory",
    label: "Minimal Ivory",
    bodyBg: "#f6f3ec",
    flapBg: "#ece7dc",
    borderColor: "#d3ccc0",
    sealBg: "#242220",
    sealText: "#faf8f4",
  },
};

export const TYPOGRAPHY_TOKENS: Record<TypographyId, TypographyToken> = {
  "serif-editorial": {
    id: "serif-editorial",
    label: "Editorial Serif",
    headingClass: "font-serif tracking-tight",
    bodyClass: "font-serif",
    fontFamily: "var(--font-serif-display)",
  },
  "handwritten-note": {
    id: "handwritten-note",
    label: "Handwritten",
    headingClass: "font-serif italic",
    bodyClass: "italic",
    fontFamily: "var(--font-handwriting)",
  },
  "typewriter-postal": {
    id: "typewriter-postal",
    label: "Postal Typewriter",
    headingClass: "font-mono uppercase tracking-wider",
    bodyClass: "font-mono",
    fontFamily: "var(--font-typewriter)",
  },
  "modern-clean": {
    id: "modern-clean",
    label: "Modern Clean",
    headingClass: "font-sans font-semibold tracking-tight",
    bodyClass: "font-sans",
    fontFamily: "var(--font-sans-clean)",
  },
};

export const ACCENT_TOKENS: Record<AccentId, AccentToken> = {
  "airmail-stamp": {
    id: "airmail-stamp",
    label: "Air Mail Stamp",
    badgeText: "PAR AVION",
    tiltDeg: -3,
    bgColor: "#264f73",
    textColor: "#f8f4ea",
    borderColor: "#b84035",
  },
  "washi-tape": {
    id: "washi-tape",
    label: "Washi Tape",
    badgeText: "WASHI",
    tiltDeg: 4,
    bgColor: "#e6b89c",
    textColor: "#4a2c1d",
    borderColor: "#d39e7e",
  },
  "wax-seal-rose": {
    id: "wax-seal-rose",
    label: "Rose Seal",
    badgeText: "SEALED",
    tiltDeg: -2,
    bgColor: "#a8382b",
    textColor: "#fff4eb",
    borderColor: "#80261c",
  },
  "wax-seal-gold": {
    id: "wax-seal-gold",
    label: "Gold Seal",
    badgeText: "RSVP",
    tiltDeg: 2,
    bgColor: "#c99643",
    textColor: "#23190c",
    borderColor: "#9c7029",
  },
  "pressed-fern": {
    id: "pressed-fern",
    label: "Pressed Fern",
    badgeText: "BOTANICAL",
    tiltDeg: -4,
    bgColor: "#d7e4d2",
    textColor: "#2c4631",
    borderColor: "#8fab88",
  },
  "postmark-circle": {
    id: "postmark-circle",
    label: "Postmark",
    badgeText: "POSTMARK",
    tiltDeg: 3,
    bgColor: "transparent",
    textColor: "#6c5b4b",
    borderColor: "#8a7866",
  },
  "gold-stars": {
    id: "gold-stars",
    label: "Gold Stars",
    badgeText: "★ ★ ★",
    tiltDeg: -1,
    bgColor: "#302b46",
    textColor: "#e6be72",
    borderColor: "#8c7442",
  },
  "vintage-ticket": {
    id: "vintage-ticket",
    label: "Boarding Pass",
    badgeText: "ADMIT ONE",
    tiltDeg: 3,
    bgColor: "#f1dfba",
    textColor: "#4c3921",
    borderColor: "#c2a56c",
  },
};

export const LAYOUT_OPTIONS: { id: LayoutId; label: string }[] = [
  { id: "classic-split", label: "Classic Split" },
  { id: "scrapbook-collage", label: "Scrapbook" },
  { id: "candlelight-arch", label: "Arch Frame" },
  { id: "polaroid-drop", label: "Polaroid" },
  { id: "botanical-border", label: "Botanical" },
  { id: "editorial-frame", label: "Editorial" },
];

export const MOTION_MOOD_OPTIONS: { id: MotionMood; label: string }[] = [
  { id: "crisp", label: "Crisp" },
  { id: "gentle", label: "Gentle" },
  { id: "playful", label: "Playful" },
];

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: "vintage-air-mail",
    name: "Vintage Air Mail",
    tagline: "Striped postal edges, typewriter notes, and crisp stamps",
    recipe: {
      presetId: "vintage-air-mail",
      surface: "warm-linen",
      envelope: "air-mail-stripe",
      layout: "classic-split",
      accents: ["airmail-stamp", "postmark-circle"],
      typography: "typewriter-postal",
      motionMood: "crisp",
    },
  },
  {
    id: "scrapbook-washi",
    name: "Scrapbook Washi",
    tagline: "Warm kraft stationery taped together with playful keepsakes",
    recipe: {
      presetId: "scrapbook-washi",
      surface: "kraft-paper",
      envelope: "kraft-clasp",
      layout: "scrapbook-collage",
      accents: ["washi-tape", "vintage-ticket"],
      typography: "handwritten-note",
      motionMood: "playful",
    },
  },
  {
    id: "midnight-candlelight",
    name: "Midnight Candlelight",
    tagline: "Deep velvet evening stock with gilded wax and gentle motion",
    recipe: {
      presetId: "midnight-candlelight",
      surface: "midnight-velvet",
      envelope: "velvet-gold",
      layout: "candlelight-arch",
      accents: ["wax-seal-gold", "gold-stars"],
      typography: "serif-editorial",
      motionMood: "gentle",
    },
  },
  {
    id: "window-seat-polaroid",
    name: "Window Seat Polaroid",
    tagline: "Snapshot matte framing with sky linen and bouncy stickers",
    recipe: {
      presetId: "window-seat-polaroid",
      surface: "polaroid-matte",
      envelope: "sky-linen",
      layout: "polaroid-drop",
      accents: ["vintage-ticket", "washi-tape"],
      typography: "handwritten-note",
      motionMood: "playful",
    },
  },
  {
    id: "botanical-pressed",
    name: "Botanical Pressed",
    tagline: "Cotton rag paper, sage deckle envelope, and pressed foliage",
    recipe: {
      presetId: "botanical-pressed",
      surface: "botanical-cotton",
      envelope: "sage-deckle",
      layout: "botanical-border",
      accents: ["pressed-fern", "wax-seal-rose"],
      typography: "serif-editorial",
      motionMood: "gentle",
    },
  },
  {
    id: "minimalist-editorial",
    name: "Minimalist Editorial",
    tagline: "Gallery ivory stock with crisp typography and clean geometry",
    recipe: {
      presetId: "minimalist-editorial",
      surface: "editorial-ivory",
      envelope: "minimal-ivory",
      layout: "editorial-frame",
      accents: ["postmark-circle"],
      typography: "modern-clean",
      motionMood: "crisp",
    },
  },
];

export const DEFAULT_THEME_RECIPE: ThemeRecipe = THEME_PRESETS[0].recipe;

export function getPresetById(id: string): ThemePreset | undefined {
  return THEME_PRESETS.find((p) => p.id === id);
}

export function normalizeThemeRecipe(
  input: Partial<ThemeRecipe> | null | undefined
): ThemeRecipe {
  const base =
    (input?.presetId ? getPresetById(input.presetId)?.recipe : undefined) ??
    DEFAULT_THEME_RECIPE;

  const surface: SurfaceId =
    input?.surface && input.surface in SURFACE_TOKENS
      ? input.surface
      : base.surface;

  const envelope: EnvelopeId =
    input?.envelope && input.envelope in ENVELOPE_TOKENS
      ? input.envelope
      : base.envelope;

  const validLayouts = new Set(LAYOUT_OPTIONS.map((l) => l.id));
  const layout: LayoutId =
    input?.layout && validLayouts.has(input.layout)
      ? input.layout
      : base.layout;

  const typography: TypographyId =
    input?.typography && input.typography in TYPOGRAPHY_TOKENS
      ? input.typography
      : base.typography;

  const validMoods = new Set<MotionMood>(["gentle", "crisp", "playful"]);
  const motionMood: MotionMood =
    input?.motionMood && validMoods.has(input.motionMood)
      ? input.motionMood
      : base.motionMood;

  const accents: AccentId[] = Array.isArray(input?.accents)
    ? input.accents.filter((a): a is AccentId => a in ACCENT_TOKENS)
    : base.accents;

  return {
    presetId: input?.presetId ?? base.presetId,
    surface,
    envelope,
    layout,
    accents,
    typography,
    motionMood,
  };
}
