---
name: postcard-motion
description: Tactile stationery and postcard animation patterns for service-postcard using Motion for React (motion/react). Use whenever implementing or tuning envelope unsealing, wax seal breaks, 3D postcard flips, stamp/sticker placement, polaroid photo drops, or recipient reveal choreography.
---

# Postcard Motion Choreography

Domain-specific animation guide for `service-postcard`, built on top of `.agents/skills/animate/SKILL.md` (modern `motion/react` v12/v13 rules) and tactile physical-stationery principles (anticipation, staging, follow-through, solid drawing, appeal).

## Non-Negotiable Rules

1. **Always import from `"motion/react"`** in client components (`"use client"`), or `import * as motion from "motion/react-client"` in Server Components. Never import from `"framer-motion"`.
2. **Wrap the app root in `<MotionConfig reducedMotion="user">`** and provide an opacity crossfade fallback for 3D flips and envelope slides when reduced motion is enabled (`useReducedMotion()`).
3. **Animate GPU-composited properties only**: `transform` (`x`, `y`, `scale`, `rotate`, `rotateX`, `rotateY`), `opacity`, `clipPath`, and `filter`. Never animate `width`, `height`, `top`, or `left` for card choreography (use `layout` / `layoutId` when layout changes).
4. **Never read `MotionValue.get()` during render**; use `useTransform` or callbacks/effects.

## Stationery Physics Presets

Define shared transition presets in a single module (e.g., `src/lib/motion-presets.ts`) so every theme feels physically cohesive:

```ts
export const POSTCARD_SPRINGS = {
  // Card landing softly on a desk surface (Slow In / Slow Out)
  paperSettle: { type: "spring", stiffness: 180, damping: 24, mass: 0.9 } as const,
  // Crisp 3D postcard flip (Solid Drawing)
  cardFlip: { type: "spring", stiffness: 220, damping: 26, mass: 0.85 } as const,
  // Wax seal press & pop (Anticipation + Exaggeration)
  waxPop: { type: "spring", stiffness: 460, damping: 18 } as const,
  // Ink stamp or sticker landing (Squash & Stretch)
  stampThud: { type: "spring", stiffness: 420, damping: 19 } as const,
  // Envelope flap hinge opening (Staging)
  envelopeFlap: { type: "spring", stiffness: 160, damping: 22 } as const,
};
```

## Core Signature Interactions

### 1. Recipient Reveal Sequence (Staging + Follow-Through)
Orchestrate the opening in 3 clear beats — never dump everything on screen at once:
1. **Arrival (`0ms`)**: Sealed envelope settles onto the textured desk (`paperSettle`, slight `y: 24 -> 0`, `rotate: -2 -> 0`, `opacity: 0 -> 1`).
2. **Unseal (user tap on wax seal)**:
   - *Anticipation*: `whileTap={{ scale: 0.92 }}` on the wax seal.
   - *Break*: Seal scales up slightly (`1.12`) and exits (`opacity: 0, scale: 0.4`) inside `<AnimatePresence>`.
   - *Flap Hinge*: Top flap rotates `rotateX: 0 -> -180` with `transformOrigin: "top"` inside a `perspective: 1200px` container.
3. **Card Emergence (*Follow-Through*, `+160ms` delay)**: Postcard slides up out of the envelope pocket (`y: 48 -> 0`, `scale: 0.94 -> 1`) while the envelope softly recedes (`opacity: 0.35`, `y: 40`).

### 2. 3D Postcard Flip (Front Artwork ↔ Back Note & Invite Details)
- Parent wrapper: `style={{ perspective: 1200 }}`.
- Rotating inner card: `style={{ transformStyle: "preserve-3d" }}`, animate `rotateY: isFlipped ? 180 : 0` with `POSTCARD_SPRINGS.cardFlip`.
- Front & back faces: `style={{ backfaceVisibility: "hidden" }}`; back face pre-rotated `rotateY: 180deg`.
- **Reduced motion fallback**: When `useReducedMotion()` is true, skip `rotateY` and swap front/back via `<AnimatePresence mode="wait">` opacity crossfade (`duration: 0.2`).

### 3. Stamp, Washi Tape & Sticker Placement (Appeal + Secondary Action)
- Give decorative accents a subtle organic resting tilt (`-4deg` to `4deg`, deterministic per accent ID so SSR/CSR hydration matches).
- On placement in the studio builder, animate `initial={{ scale: 1.35, opacity: 0, rotate: tilt - 6 }}` → `animate={{ scale: 1, opacity: 1, rotate: tilt }}` with `POSTCARD_SPRINGS.stampThud`.

### 4. Studio Live-Preview Transitions
- Use `layoutId` for active theme/envelope selector pills so switching designs feels tactile and continuous.
- When swapping theme palettes/textures, prefer smooth CSS transitions on background/border color while reserving Motion springs for physical card geometry.

## Theme Choreography Modifiers

Each composable design preset selects one of three motion moods without changing component code — align the mood with the Theme World's visual philosophy (`canvas-design`, `algorithmic-art`, or Baoyu suite) so physical feel matches visual craft:
- **`gentle`** (`canvas-design`: *Analog Meditation*, *Organic Systems*; `algorithmic-art`: *Organic Turbulence*, *Recursive Whispers*, *Field Dynamics*; Baoyu: `watercolor`, `fantasy-animation`, `nature`, `elegant`, `painterly`, `ink-brush`, `shoujo` — botanical, photobook, storybook, candlelight, sumi-e): slightly lower stiffness (`×0.85`), softer settles, slower stagger (`0.08s`).
- **`crisp`** (`canvas-design`: *Geometric Silence*, *Concrete Poetry*, *Chromatic Language*; `algorithmic-art`: *Stochastic Crystallization*, *Quantum Harmonics*; Baoyu: `editorial`, `screen-print`, `vintage`, `minimal`, `flat-vector`, `digital`, `ligne-claire`, `wuxia` — postal, Swiss, architectural, poster, clean-line): default `POSTCARD_SPRINGS`, snappy `0.05s` stagger.
- **`playful`** (Baoyu: `playful`, `flat-doodle`, `retro`, `pixel-art`, `pixel`, `sketch-notes`, `chalk`, `hand-drawn`, `manga`, `four-panel` — scrapbook, festive, pop, comic): slightly lower damping (`×0.85`) for subtle lively overshoot on stamps and stickers.
