import type { MotionMood } from "./themes";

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
