import type { AmbientEffectConfig, MotionMood } from "./themes";

export const LANDING_EASE = [0.16, 1, 0.3, 1] as const;

export type ThemeOpeningArchetype =
  | "candlelit"
  | "starlit"
  | "cinema"
  | "botanical"
  | "festive"
  | "postal";

export type SealBurstPattern =
  | "embers"
  | "starburst"
  | "streak"
  | "bloom"
  | "confetti"
  | "snap";

export interface ThemeOpeningProfile {
  archetype: ThemeOpeningArchetype;
  burstPattern: SealBurstPattern;
  burstCount: number;
  /** Vertical drift bias in px (negative rises like candlelight embers) */
  burstRiseBias: number;
  /** How long (ms) the opened envelope & liner hold spotlight before handoff */
  linerHoldMs: number;
  /** Initial 3D X-pitch (deg) on the emerging postcard */
  cardEntryRotateX: number;
  /** Whether the sealed envelope carries a slow breathing ambient aura */
  sealedAuraPulse: boolean;
  /** Peak opacity of the sealed desk aura */
  sealedAuraOpacity: number;
  /** Interior pocket light spill style */
  linerSpillStyle: "hearth-up" | "champagne-sweep" | "cinema-gate" | "sunbeam" | "festive-pop" | "paper-glow";
  /** Subtle breathing pulse on the wax seal while awaiting tap */
  sealBreathScale: number;
  /** Accent tint fallback when theme doesn't supply one */
  fallbackGlowColor: string;
}

export interface ThemeOpeningContext {
  themeWorldSlug?: string;
  motionMood: MotionMood;
  isDark?: boolean;
  accentColor?: string;
  ambientEffect?: AmbientEffectConfig | null;
}

export function resolveThemeOpeningProfile(
  ctx: ThemeOpeningContext
): ThemeOpeningProfile {
  const slug = (ctx.themeWorldSlug ?? "").toLowerCase();
  const isDark = Boolean(ctx.isDark);
  const ambientKind = ctx.ambientEffect?.kind ?? "none";

  // 1. Explicit story-world matches first so curated bundles get exact theater
  if (
    slug.includes("late-december") ||
    slug.includes("candle") ||
    slug.includes("hearth") ||
    slug.includes("fireside") ||
    (slug.includes("cozy-christmas") && !slug.includes("cats"))
  ) {
    return {
      archetype: "candlelit",
      burstPattern: "embers",
      burstCount: 10,
      burstRiseBias: -42,
      linerHoldMs: 560,
      cardEntryRotateX: 8,
      sealedAuraPulse: true,
      sealedAuraOpacity: 0.34,
      linerSpillStyle: "hearth-up",
      sealBreathScale: 1.032,
      fallbackGlowColor: "#E8A854",
    };
  }

  if (
    slug.includes("midnight") ||
    slug.includes("champagne") ||
    slug.includes("celestial") ||
    slug.includes("star") ||
    ambientKind === "twinkling-field"
  ) {
    return {
      archetype: "starlit",
      burstPattern: "starburst",
      burstCount: 12,
      burstRiseBias: -14,
      linerHoldMs: 500,
      cardEntryRotateX: 6,
      sealedAuraPulse: true,
      sealedAuraOpacity: 0.28,
      linerSpillStyle: "champagne-sweep",
      sealBreathScale: 1.028,
      fallbackGlowColor: "#E2BE74",
    };
  }

  if (
    slug.includes("hong-kong") ||
    slug.includes("neon") ||
    slug.includes("cinema") ||
    slug.includes("noir") ||
    slug.includes("tokyo")
  ) {
    return {
      archetype: "cinema",
      burstPattern: "streak",
      burstCount: 8,
      burstRiseBias: 0,
      linerHoldMs: 410,
      cardEntryRotateX: 4,
      sealedAuraPulse: true,
      sealedAuraOpacity: 0.3,
      linerSpillStyle: "cinema-gate",
      sealBreathScale: 1.018,
      fallbackGlowColor: "#FF4D8D",
    };
  }

  if (
    slug.includes("stillness") ||
    slug.includes("botanical") ||
    slug.includes("warmth") ||
    slug.includes("sakura") ||
    slug.includes("garden") ||
    slug.includes("linen")
  ) {
    return {
      archetype: "botanical",
      burstPattern: "bloom",
      burstCount: 8,
      burstRiseBias: -22,
      linerHoldMs: 520,
      cardEntryRotateX: 5,
      sealedAuraPulse: true,
      sealedAuraOpacity: 0.22,
      linerSpillStyle: "sunbeam",
      sealBreathScale: 1.022,
      fallbackGlowColor: "#D9A78A",
    };
  }

  if (slug.includes("cats") || ctx.motionMood === "playful") {
    return {
      archetype: "festive",
      burstPattern: "confetti",
      burstCount: 12,
      burstRiseBias: -28,
      linerHoldMs: 430,
      cardEntryRotateX: 6,
      sealedAuraPulse: true,
      sealedAuraOpacity: 0.24,
      linerSpillStyle: "festive-pop",
      sealBreathScale: 1.038,
      fallbackGlowColor: "#E07A5F",
    };
  }

  // 2. Smart fallback for any future catalog bundle based on lighting + mood
  if (isDark && ctx.motionMood === "gentle") {
    return {
      archetype: "candlelit",
      burstPattern: "embers",
      burstCount: 10,
      burstRiseBias: -38,
      linerHoldMs: 540,
      cardEntryRotateX: 8,
      sealedAuraPulse: true,
      sealedAuraOpacity: 0.3,
      linerSpillStyle: "hearth-up",
      sealBreathScale: 1.03,
      fallbackGlowColor: "#E8A854",
    };
  }

  if (isDark && ctx.motionMood === "crisp") {
    return {
      archetype: "cinema",
      burstPattern: "streak",
      burstCount: 8,
      burstRiseBias: 0,
      linerHoldMs: 410,
      cardEntryRotateX: 4,
      sealedAuraPulse: true,
      sealedAuraOpacity: 0.26,
      linerSpillStyle: "cinema-gate",
      sealBreathScale: 1.018,
      fallbackGlowColor: "#D9A95C",
    };
  }

  if (!isDark && ctx.motionMood === "gentle") {
    return {
      archetype: "botanical",
      burstPattern: "bloom",
      burstCount: 8,
      burstRiseBias: -20,
      linerHoldMs: 500,
      cardEntryRotateX: 5,
      sealedAuraPulse: true,
      sealedAuraOpacity: 0.2,
      linerSpillStyle: "sunbeam",
      sealBreathScale: 1.022,
      fallbackGlowColor: "#C89B7B",
    };
  }

  // Classic crisp light postal stationery
  return {
    archetype: "postal",
    burstPattern: "snap",
    burstCount: 8,
    burstRiseBias: -10,
    linerHoldMs: 420,
    cardEntryRotateX: 4,
    sealedAuraPulse: false,
    sealedAuraOpacity: 0.14,
    linerSpillStyle: "paper-glow",
    sealBreathScale: 1.015,
    fallbackGlowColor: "#C8A46E",
  };
}

export const POSTCARD_SPRINGS = {
  paperSettle: { type: "spring", stiffness: 180, damping: 24, mass: 0.9 } as const,
  cardFlip: { type: "spring", stiffness: 220, damping: 26, mass: 0.85 } as const,
  waxPop: { type: "spring", stiffness: 460, damping: 18 } as const,
  stampThud: { type: "spring", stiffness: 420, damping: 19 } as const,
  envelopeFlap: { type: "spring", stiffness: 160, damping: 22 } as const,
};

export interface MoodSprings {
  paperSettle: { type: "spring"; stiffness: number; damping: number; mass: number };
  cardFlip: { type: "spring"; stiffness: number; damping: number; mass: number };
  waxPop: { type: "spring"; stiffness: number; damping: number };
  stampThud: { type: "spring"; stiffness: number; damping: number };
  envelopeFlap: { type: "spring"; stiffness: number; damping: number };
  staggerSeconds: number;
}

export interface EnvelopeChoreography {
  arrivalInitial: { y: number; rotate: number; scale: number; opacity: number };
  hoverTiltMaxDeg: number;
  hoverLiftY: number;
  flapOpenRotateX: number;
  flapDelay: number;
  cardInitial: { y: number; scale: number; rotate: number; opacity: number };
  cardDelay: number;
  envelopeRecede: { opacity: number; y: number; scale: number; rotate: number };
  sealBreak: {
    scale: number[];
    rotate: number[];
    y: number[];
    opacity: number[];
    duration: number;
  };
  sheenDuration: number;
}

export function getEnvelopeChoreography(mood: MotionMood): EnvelopeChoreography {
  if (mood === "gentle") {
    return {
      arrivalInitial: { y: 28, rotate: 0, scale: 0.965, opacity: 0 },
      hoverTiltMaxDeg: 2.5,
      hoverLiftY: -3,
      flapOpenRotateX: -172,
      flapDelay: 0.08,
      cardInitial: { y: 54, scale: 0.96, rotate: 0, opacity: 0 },
      cardDelay: 0.22,
      envelopeRecede: { opacity: 0.22, y: 40, scale: 0.94, rotate: 0 },
      sealBreak: {
        scale: [1, 1.14, 0.68],
        rotate: [0, 2, -3],
        y: [0, -4, -10],
        opacity: [1, 0.95, 0],
        duration: 0.34,
      },
      sheenDuration: 1.1,
    };
  }

  if (mood === "playful") {
    return {
      arrivalInitial: { y: 30, rotate: -3.2, scale: 0.94, opacity: 0 },
      hoverTiltMaxDeg: 4.5,
      hoverLiftY: -4,
      flapOpenRotateX: -180,
      flapDelay: 0.03,
      cardInitial: { y: 52, scale: 0.91, rotate: -1.5, opacity: 0 },
      cardDelay: 0.14,
      envelopeRecede: { opacity: 0.28, y: 36, scale: 0.93, rotate: 1.1 },
      sealBreak: {
        scale: [1, 1.2, 0.35],
        rotate: [0, -10, 16],
        y: [0, -6, 4],
        opacity: [1, 1, 0],
        duration: 0.28,
      },
      sheenDuration: 0.65,
    };
  }

  // crisp (default)
  return {
    arrivalInitial: { y: 18, rotate: -1.1, scale: 0.985, opacity: 0 },
    hoverTiltMaxDeg: 3.5,
    hoverLiftY: -2,
    flapOpenRotateX: -178,
    flapDelay: 0.04,
    cardInitial: { y: 44, scale: 0.95, rotate: 0, opacity: 0 },
    cardDelay: 0.16,
    envelopeRecede: { opacity: 0.26, y: 34, scale: 0.95, rotate: 0 },
    sealBreak: {
      scale: [1, 1.1, 0.45],
      rotate: [0, -4, 6],
      y: [0, -2, 0],
      opacity: [1, 1, 0],
      duration: 0.24,
    },
    sheenDuration: 0.75,
  };
}

export function getMoodSprings(mood: MotionMood): MoodSprings {
  if (mood === "gentle") {
    return {
      paperSettle: {
        ...POSTCARD_SPRINGS.paperSettle,
        stiffness: Math.round(POSTCARD_SPRINGS.paperSettle.stiffness * 0.85),
      },
      cardFlip: {
        ...POSTCARD_SPRINGS.cardFlip,
        stiffness: Math.round(POSTCARD_SPRINGS.cardFlip.stiffness * 0.85),
      },
      waxPop: {
        ...POSTCARD_SPRINGS.waxPop,
        stiffness: Math.round(POSTCARD_SPRINGS.waxPop.stiffness * 0.85),
      },
      stampThud: {
        ...POSTCARD_SPRINGS.stampThud,
        stiffness: Math.round(POSTCARD_SPRINGS.stampThud.stiffness * 0.85),
      },
      envelopeFlap: {
        ...POSTCARD_SPRINGS.envelopeFlap,
        stiffness: Math.round(POSTCARD_SPRINGS.envelopeFlap.stiffness * 0.85),
      },
      staggerSeconds: 0.08,
    };
  }

  if (mood === "playful") {
    return {
      paperSettle: {
        ...POSTCARD_SPRINGS.paperSettle,
        damping: Math.round(POSTCARD_SPRINGS.paperSettle.damping * 0.85),
      },
      cardFlip: {
        ...POSTCARD_SPRINGS.cardFlip,
        damping: Math.round(POSTCARD_SPRINGS.cardFlip.damping * 0.85),
      },
      waxPop: {
        ...POSTCARD_SPRINGS.waxPop,
        damping: Math.round(POSTCARD_SPRINGS.waxPop.damping * 0.85),
      },
      stampThud: {
        ...POSTCARD_SPRINGS.stampThud,
        damping: Math.round(POSTCARD_SPRINGS.stampThud.damping * 0.85),
      },
      envelopeFlap: {
        ...POSTCARD_SPRINGS.envelopeFlap,
        damping: Math.round(POSTCARD_SPRINGS.envelopeFlap.damping * 0.85),
      },
      staggerSeconds: 0.05,
    };
  }

  return {
    paperSettle: { ...POSTCARD_SPRINGS.paperSettle },
    cardFlip: { ...POSTCARD_SPRINGS.cardFlip },
    waxPop: { ...POSTCARD_SPRINGS.waxPop },
    stampThud: { ...POSTCARD_SPRINGS.stampThud },
    envelopeFlap: { ...POSTCARD_SPRINGS.envelopeFlap },
    staggerSeconds: 0.05,
  };
}
