---
theme_slug: late-december-table
theme_name: Late December Table
type: scene
density: rich
style: painterly-gouache-watercolor
palette: candlelit-evening-dark
image_count: 5
---

# Art Direction Outline — Late December Table

## Story & Emotional Core
- **Audience**: A girl being invited to an intimate, belated Christmas dinner.
- **Narrative**: "I missed the chance to ask you during Christmas week, and I truly wish I'd had the initiative sooner. But I still want to give you that quiet, warm dinner we missed—a gentle evening just for us, away from the rush, to breathe, talk, and share a warm meal."
- **Conceptual Thread**: *Two glowing beeswax taper candles on a quiet wooden table by a winter window* — after the holiday rush has passed, a warm unhurried sanctuary just for two.

## Palette & Surface Harmony
- Deep Walnut Desk: `#120E0C`
- Candlelit Card Stock: `#1C1613`
- Warm Umber Border: `#4A3A2E`
- Beeswax Cream Ink (`textPrimary`): `#FAF1E2` (WCAG AA contrast > 15:1 against `#1C1613`)
- Soft Linen Muted (`textMuted`): `#CBBBA6`
- Candlelight Amber-Gold Accent: `#D99B4E`
- Envelope Body (Deep Pine Evening): `#1A241E`
- Envelope Flap (Shadowed Pine): `#121A15`
- Wax Seal (Warm Mulled Terracotta-Burgundy): `#8F3B2E` with `#FAF1E2` seal text

## Visual Slots

1. **01-scene-candlelit-dinner-liner.png** (`envelope.linerImagePath`, 16:9 — Hero Anchor)
   - **Purpose**: The magical surprise revealed inside the envelope flap when unsealed.
   - **Visual Content**: Painterly gouache & watercolor scene of an intimate candlelit dinner table for two beside a frost-trimmed winter night window—two glowing ivory beeswax taper candles in antique brass holders, fresh winter pine and rosemary sprigs, folded warm linen napkins, softly gleaming glassware, and gentle snow twilight beyond the pane.
   - **Output**: `assets/textures/candlelit-dinner-liner.png` (copied to `illustrations/references/01-ref-anchor.png`)

2. **02-scene-walnut-hearth-desk.png** (`surface.deskTexturePath`, 16:9)
   - **Purpose**: Atmospheric tabletop stage that frames the postcard cleanly.
   - **Visual Content**: Overhead painterly gouache deep espresso-walnut wooden dining table surface, calm and uncluttered across the entire center, with subtle wood grain, soft warm amber candlelight falloff near the outer edges, and tiny shadowed winter pine sprigs tucked far into the corners.
   - **Output**: `assets/textures/walnut-hearth-desk.png`

3. **03-scene-candlelit-cotton-paper.png** (`layoutConfig.textureOverlayPath`, 4:3)
   - **Purpose**: Tactile fine paper stock overlaid subtly at `0.11` opacity so handwritten notes feel printed on real stationery.
   - **Visual Content**: Subtle, low-contrast cold-press handmade cotton paper texture with gentle organic watercolor fiber grain in warm dark umber and faint beeswax-gold speckles.
   - **Output**: `assets/textures/candlelit-cotton-paper.png`

4. **04-scene-wax-seal-taper-pine.png** (`envelope.waxSealIconPath`, 1:1 transparent RGBA PNG)
   - **Purpose**: Bespoke ornamental crest stamped onto the terracotta-burgundy wax seal.
   - **Visual Content**: Single centered minimalist cream-gold crest of a slender lit taper candle cradled by two curved winter pine twigs.
   - **Output**: `assets/textures/wax-seal-taper-pine.png`

5. **05-scene-candlelight-ember-sprite.png** (`ambientEffect.spritePath`, 1:1 transparent RGBA PNG)
   - **Purpose**: Soft drifting warm candlelight specks for `falling-particles` ambient atmosphere.
   - **Visual Content**: Single centered painterly warm beeswax-gold candlelight mote with a delicate four-point soft glow halo.
   - **Output**: `assets/textures/candlelight-ember-sprite.png`
