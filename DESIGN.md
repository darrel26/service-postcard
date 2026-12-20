---
name: Postcard Studio
description: Warm, tactile stationery workbench where quiet paper chrome recedes so wax-sealed digital postcards carry the craft.
colors:
  espresso-ink: "#29221d"
  espresso-ink-hover: "#3f342c"
  sealing-wax: "#a8382b"
  brass-ochre: "#8b6b4a"
  brass-ochre-ink: "#73563a"
  parchment-linen: "#f7f3eb"
  cotton-card: "#fcf9f2"
  desk-tint: "#efe7da"
  pure-paper: "#ffffff"
  hairline-sand: "#dfd4c1"
  border-oat: "#d9ccb8"
  muted-umber: "#6c5b4b"
  body-walnut: "#5d4f43"
  rsvp-going: "#047857"
  rsvp-maybe: "#b45309"
  rsvp-declined: "#be123c"
typography:
  display:
    fontFamily: "\"Georgia\", \"Times New Roman\", serif"
    fontSize: "3.75rem"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "\"Georgia\", \"Times New Roman\", serif"
    fontSize: "1.875rem"
    fontWeight: 400
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  title:
    fontFamily: "\"Georgia\", \"Times New Roman\", serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0em"
  label:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.2em"
rounded:
  input: "8px"
  tile: "12px"
  envelope: "14px"
  card: "16px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  2xl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.espresso-ink}"
    textColor: "{colors.parchment-linen}"
    rounded: "{rounded.pill}"
    padding: "10px 20px"
  button-primary-hover:
    backgroundColor: "{colors.espresso-ink-hover}"
  button-secondary:
    backgroundColor: "{colors.cotton-card}"
    textColor: "{colors.espresso-ink}"
    rounded: "{rounded.pill}"
    padding: "8px 16px"
  button-secondary-hover:
    backgroundColor: "{colors.pure-paper}"
  segmented-control:
    backgroundColor: "{colors.desk-tint}"
    textColor: "{colors.body-walnut}"
    rounded: "{rounded.tile}"
    padding: "4px"
  text-input:
    backgroundColor: "{colors.pure-paper}"
    textColor: "{colors.espresso-ink}"
    rounded: "{rounded.input}"
    padding: "8px 12px"
  stationery-card:
    backgroundColor: "{colors.cotton-card}"
    textColor: "{colors.espresso-ink}"
    rounded: "{rounded.card}"
    padding: "20px"
  status-chip:
    backgroundColor: "{colors.desk-tint}"
    textColor: "{colors.muted-umber}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  wax-seal:
    backgroundColor: "{colors.sealing-wax}"
    textColor: "{colors.cotton-card}"
    rounded: "{rounded.pill}"
    size: "80px"
  postmark-stamp:
    textColor: "{colors.sealing-wax}"
    rounded: "{rounded.pill}"
    size: "72px"
---

# Design System: Postcard Studio

## Overview

**Creative North Star: "The Letterpress Desk"**

Postcard Studio is designed as a quiet warm-paper workbench where interface chrome recedes so the physical postcard carries all the theatrical craft. Every authoring, dashboard, and management surface sits on calm parchment and cotton stock anchored by deep espresso ink, creating an unhurried, tactile workspace that feels closer to a wooden writing table than a software tool.

The system operates on a deliberate two-layer boundary: the **Letterpress Desk chrome** remains stable, restrained, and paper-flat across `/`, `/create`, `/dashboard`, `/manage/[slug]`, and `/admin`, while the **Theme World stage** inside the live preview and `/p/[slug]` recipient reveal transforms freely per postcard snapshot—carrying custom paper textures, dynamic Google or `.woff2` typography, embossed wax seals, 3D card flips, adaptive Living Photo video frames, and optional stickers, audio, and ambient effects.

We explicitly reject corporate SaaS chrome, neon or glassmorphic hype, and cluttered event-ticketing dashboards. Nothing in the workspace should compete for attention with the envelope or the message inside it.

**Key Characteristics:**
- Warm archival paper hierarchy (`#f7f3eb` desk, `#fcf9f2` cotton card, `#efe7da` inset tray) paired with dark espresso ink (`#29221d`).
- Classical serif headings paired with clean system-sans UI controls, wide-tracked uppercase eyebrow labels, and tabular numerals (`tabular-nums`) for RSVP counts.
- Two-tier physical depth: tonal flat layering for studio and dashboard chrome; lifted shadows, embossing, and 3D perspective reserved for the envelope, wax seal, and flippable postcard.
- Spring-physics tactile choreography (`paperSettle`, `cardFlip`, `waxPop`, `stampThud`, `envelopeFlap`, `postmarkStamp`) with automatic crossfade fallbacks under `prefers-reduced-motion` and tab-visibility pausing for ambient loops and video playback.

## Colors

The app chrome uses a restrained warm-neutral stationery palette grounded in ink and linen, reserving chromatic saturation for the signature sealing-wax accent and concise RSVP status signals.

### Primary
- **Espresso Ink** (`#29221d`): Primary text, primary pill CTAs, active navigation indicators, and QR code dark modules. Softens to **Espresso Ink Hover** (`#3f342c`) on button hover.
- **Sealing Wax** (`#a8382b`): Default wax seal medallion fill, air-mail stripe red, post-publish sealed milestone postmark, and occasional high-attention recipient links.

### Secondary
- **Brass Ochre Ink** (`#73563a`): WCAG AA small-text ink for uppercase section eyebrows, date stamps, QR download links, and error/404 headers on Cotton Card (`#fcf9f2`) and Parchment Linen (`#f7f3eb`).
- **Brass Ochre** (`#8b6b4a`): Focus rings (`:focus-visible`), input carets (`caret-color`), empty-state icons, and quiet decorative accents.

### Neutral
- **Parchment Linen** (`#f7f3eb`): Full-viewport application canvas, scrollbar track, and primary button inverse label ink.
- **Cotton Card** (`#fcf9f2`): Elevated workspace panels, invitation cards, sticky headers (at 95% opacity), and secondary pill fills.
- **Desk Tint** (`#efe7da`): Segmented-control tracks, mode chips, subtle divider fills, and default fallback desk background.
- **Pure Paper** (`#ffffff`): Text inputs, secondary button hover surfaces, and QR preview backing.
- **Hairline Sand** (`#dfd4c1`) and **Border Oat** (`#d9ccb8`): 1px structural borders separating cards, headers, dashed empty states, and inputs; Hairline Sand also serves as the `::selection` highlight background.
- **Muted Umber** (`#6c5b4b`) and **Body Walnut** (`#5d4f43`): Secondary metadata, helper captions, inactive tabs, and lead copy.

### Semantic Status
- **RSVP Going** (`#047857`): Confirmed attendance counts (`Accepted` in personal mode, `Going` in group mode), copy-success checkmarks, and emerald-tinted summary tiles.
- **RSVP Maybe** (`#b45309`): Tentative attendance counts (group mode only) and amber-tinted host notices.
- **RSVP Declined** (`#be123c`): Declined attendance counts and error/unauthorized alerts.

### Named Rules
**The Two-Layer Canvas Rule.** App chrome always stays in the Parchment Linen and Espresso Ink palette; expressive Theme World colors, dark velvet surfaces, and custom textures belong strictly inside the postcard preview stage and `/p/[slug]` reveal so studio controls never clash with a host's chosen world.

**The Wax Accent Restraint Rule.** Sealing Wax (`#a8382b`) appears on the wax seal, post-publish sealed postmark, and occasional focal links—never as a broad section background or competing primary CTA alongside Espresso Ink (`#29221d`).

## Typography

**Display & Heading Font:** Classical serif (`"Georgia", "Times New Roman", serif` via `--font-serif-display`) gives titles and postcard headers an editorial, printed-stationery poise without requiring a blocking webfont download for app chrome. Headings use balanced wrapping (`text-balance`) and body paragraphs use `text-pretty`.

**Body & UI Font:** Native system sans (`system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` via `--font-sans-clean`) keeps forms, metadata, and dense studio controls crisp and fast across mobile and desktop. Numeric counters (RSVP totals and summaries) use `tabular-nums`.

**Dynamic Postcard Faces:** Inside the postcard stage, `useDynamicFont` injects deduplicated `preconnect` hints for Google Fonts (`Playfair Display`, `Caveat`, `Special Elite`, `Plus Jakarta Sans`) or loads admin-uploaded `.woff2` files via the browser `FontFace` API with `font-display: swap`.

### Hierarchy
- **Display** (Regular 400, 60px desktop / 36px mobile, 1.15 line-height, -0.025em tracking): Hero statement on `/` (`Send invitations that feel like real mail.`).
- **Headline** (Regular 400, 30px, 1.25 line-height, -0.015em tracking): Page titles on `/dashboard` and `/manage/[slug]`, plus RSVP summary figures.
- **Title** (Regular 400, 20px–24px, 1.35 line-height, -0.01em tracking): Invitation card titles, empty-state headers, studio brand mark, and envelope recipient names.
- **Body** (Regular 400, 14px–16px, 1.6 line-height, normal tracking): Helper copy, guest messages, form inputs (`16px` on mobile to prevent iOS Safari auto-zoom, `14px` at `sm:`+), and operational labels.
- **Label / Eyebrow** (Semibold 600 / Medium 500, 10px–12px, 1.2 line-height, uppercase 0.18em–0.28em tracking): Section eyebrows (`Partyholder Dashboard`, `Platform Backoffice`), numbered studio steps, postal cancellation stamps, and card badges (`AIR MAIL`, `POST CARD`).

### Named Rules
**The Postal Eyebrow Rule.** Every major page header and studio control group opens with an uppercase, wide-tracked (`0.18em`–`0.28em`) micro-label in Brass Ochre Ink (`#73563a`) or Muted Umber (`#6c5b4b`) paired directly above a Georgia serif heading, echoing printed stationery stamps.

## Layout

Surfaces use centered, generous single-column or split-workbench containers with responsive horizontal gutters (`16px` mobile / `24px` at `sm:` plus safe-area insets on sticky headers and full-bleed reveals) and a consistent `4px` / `8px` spacing rhythm:
- **Landing Showcase (`max-w-6xl` / 1152px):** `/` pairs a 5-column hero with a 7-column interactive 3-world showcase on `lg:` (`1024px`), collapsing cleanly to a centered single column on mobile (`min-h-dvh`).
- **Recipient Reveal (`max-w-2xl` / 672px):** `/p/[slug]` vertically centers the sealed envelope on `min-h-dvh` (matching `loading.tsx` to eliminate hydration jump and preserve top headroom for the opening 3D V-flap). The envelope maintains a `5:3` horizontal stationery proportion (`min-h-[264px] sm:min-h-[344px]`) with a proportional `60%` V-flap and apex-centered wax seal.
- **Postcard Media Framing:** `PostcardFrontFace` and `LivingPhotoFrame` use aspect-ratio frames (`aspect-[16/10]` full-bleed, `aspect-[4/3]` standard/polaroid/split, `aspect-[4/5]` arch) rather than fixed-height strips. Living Photo videos inspect natural dimensions on `onLoadedMetadata` and automatically adapt to `aspect-[3/4]` (portrait) or `aspect-square` (square) so vertical clips are never cropped.
- **Host Management (`max-w-3xl` / 768px):** `/manage/[slug]` displays a 3-column summary (`Total`, `Accepted`, `Declined`) for `personal` postcards and a 2-to-4-column grid (`grid-cols-2 sm:grid-cols-4`) for `group` postcards.
- **Dashboard (`max-w-4xl` / 896px):** `/dashboard` invitation rows stack vertically on mobile and align horizontally at `sm:` (`640px`).
- **Studio & Admin Workbench (`max-w-7xl` / 1280px):** `/create` uses `lg:grid-cols-12` (5-column form + 7-column sticky preview) with a dedicated mobile `Edit Postcard` / `Live Preview` segmented switcher. `/admin` uses a horizontally scrollable `tablist` (`overflow-x-auto`) in a `md:sticky md:top-[57px]` sub-bar above lazy-loaded catalog panels.
- **Touch Targets & Breakpoints:** Interactive controls maintain `44px` minimum height across mobile and touch tablets (`min-h-11 lg:min-h-0`). Breakpoints: `< 640px` mobile, `sm` (`640px`), `md` (`768px`), `lg` (`1024px`), `xl` (`1280px`).

## Elevation & Depth

Postcard Studio separates **quiet paper chrome** from **tactile physical objects**.

- **Chrome Layering:** Panels and cards rely primarily on tonal contrast (`#f7f3eb` canvas -> `#fcf9f2` cotton card -> `#ffffff` input) and 1px hairline borders (`#dfd4c1`, `#d9ccb8`) rather than heavy drop shadows. Sticky headers add a subtle translucent paper wash (`bg-[#fcf9f2]/95` with `backdrop-blur-xs`).
- **Physical Stationery Depth:** Only real-world stationery objects—the sealed envelope, the embossed wax seal, and the 3D flippable postcard—receive deep ambient drop shadows, inset specular highlights, and `1200px` 3D perspective (`preserve-3d`, `backface-hidden`). Desk mats clip `AmbientLayer` in a dedicated inner backdrop so the outer wrapper stays `overflow-visible` and never clips the opening 3D envelope V-flap.
- **Browser Surfaces:** Scrollbars use thin Parchment Linen tracks with warm sand thumbs (`#c9baa4`), focus rings use Brass Ochre (`#8b6b4a`), links default to `4px` underline offset, and all enabled buttons display `cursor: pointer`.

### Shadow Vocabulary
- **Card Whisper (`0 1px 2px rgba(41, 34, 29, 0.04)` / `shadow-2xs`–`shadow-xs`):** Subtle grounding on dashboard cards, response rows, error/404 sheets, and the studio form panel.
- **Modal / Publish Sheet (`0 10px 25px -5px rgba(41, 34, 29, 0.10)` / `shadow-lg`):** Reserved for post-publish confirmation and elevated focus states.
- **Envelope Lift (`0 22px 44px -14px rgba(41, 34, 29, 0.22), 0 8px 16px -6px rgba(41, 34, 29, 0.12)`):** Luminance-aware physical shadow lifting the sealed envelope above the desk canvas.
- **Wax Seal Emboss (`drop-shadow(0 8px 14px rgba(0,0,0,0.26))` + inset rim bevel):** Creates the organic hand-poured wax lip and pressed `60px` inner disc of the `80px` medallion.

### Named Rules
**The Physical Depth Hierarchy Rule.** App chrome never casts a shadow heavier than a whisper (`shadow-xs`); full ambient elevation (`shadow-xl`) and 3D transforms are reserved exclusively for the envelope, wax seal, and postcard so the keepsake always feels physically tangible above the desk.

## Shapes

- **Full Pills (`9999px` radius):** All primary and secondary action buttons, navigation links, and mode/status badges use full pill geometry for a soft, stamp-like silhouette. Multi-row mobile tablists soften to `16px` (`rounded-2xl sm:rounded-full`) when wrapping.
- **Soft Stationery Panels (`16px` radius):** Outer workspace cards, empty states, authorization notices, and the studio authoring panel.
- **Envelope Body (`14px` radius):** Clipped stationery pocket with SVG diagonal fold wings and hinged V-flap.
- **Nested Tiles (`12px` radius):** RSVP summary stat tiles, guest response rows, and segmented-control tracks.
- **Crisp Controls (`8px` radius):** Text inputs, copy-link fields, tinted guest note insets, and active segmented-control pills.
- **Circular Medallions (`9999px`):** `80px × 80px` organic poured-wax seal button and `72px × 72px` (`56px` compact) double-ring letterpress postmark cancellation stamp.
- **Empty States:** Always use a dashed 1px Border Oat (`#d9ccb8`) frame on Cotton Card (`#fcf9f2`) to suggest an unprinted stationery slot.

## Components

### Primary Button
*High-contrast ink pill for the single decisive action on a surface.*
- **Shape & Padding:** Full pill (`9999px`), `10px 20px` in compact toolbars or `14px 28px` on the landing hero; `min-h-11` on mobile and tablet.
- **Colors:** Espresso Ink (`#29221d`) fill with Parchment Linen (`#f7f3eb`) 12px–14px medium text.
- **States:** Hover lightens to `#3f342c`; active compresses to `scale(0.98)`; focus shows a `2px` Brass Ochre (`#8b6b4a`) offset outline; disabled reduces opacity (`50%`) and removes pointer affordance.

### Secondary Pill Button
*Quiet paper-bordered pill for supporting navigation and utilities (Share Link, View, Backoffice).*
- **Shape & Padding:** Full pill (`9999px`), `8px 16px` with a 1px Border Oat (`#d9ccb8`) border; `min-h-11 lg:min-h-0`.
- **Colors:** Cotton Card (`#fcf9f2`) or Pure Paper (`#ffffff`) fill with Espresso Ink (`#29221d`) 12px medium text.
- **States:** Hover shifts subtly between Cotton Card and Pure Paper; active compresses to `scale(0.98)`; focus retains the `2px` Brass Ochre outline.

### Segmented Mode Switch
*Tactile sliding tray for binary studio choices such as Personal (1:1) vs. Group (RSVP).*
- **Shape & Padding:** `12px` outer tray in Desk Tint (`#efe7da`) with `4px` padding; active `8px` pill in Espresso Ink (`#29221d`) animated via Motion `layoutId` spring (`stiffness: 360, damping: 28`).
- **Colors:** Active text in Parchment Linen (`#f7f3eb`); inactive text in Body Walnut (`#5d4f43`).

### Text Input & Copy Field
*Clean white paper slot for titles, messages, and shareable URLs.*
- **Shape & Padding:** `8px` radius, `8px 12px` padding, 1px Border Oat (`#d9ccb8`) border; `16px` text on mobile (`text-base sm:text-sm`) to prevent iOS Safari zoom.
- **Colors:** Pure Paper (`#ffffff`) background with Espresso Ink (`#29221d`) text (monospace for shareable slugs/URLs).
- **States:** Focus emphasizes outline in Brass Ochre (`#8b6b4a`); error switches border to RSVP Declined (`#be123c`) with inline `role="alert"` message below.

### Stationery Card
*Primary container for sent invitations, studio controls, and guest responses.*
- **Shape & Padding:** `16px` radius (`12px` for compact response rows), `20px`–`24px` padding, 1px Hairline Sand (`#dfd4c1`) border, Card Whisper shadow.
- **Colors:** Cotton Card (`#fcf9f2`) fill with Georgia serif title, Muted Umber (`#6c5b4b`) metadata, and `tabular-nums` counters. Guest notes sit in a subtle full-bordered Parchment Linen inset box (`rounded-lg border-[#e6dccb]`).

### Mode & Status Chip
*Compact postal tag for invitation mode (`personal` / `group`) and RSVP status.*
- **Shape & Padding:** Full pill (`9999px`), `2px 10px` padding.
- **Colors:** Desk Tint (`#efe7da`) background with `10px`–`11px` uppercase tracked Muted Umber (`#6c5b4b`) text; semantic RSVP counts pair decorative icons (`aria-hidden="true"`) with Going (`#047857`), Maybe (`#b45309`, group mode only), and Declined (`#be123c`).

### Signature Component: Wax Seal Medallion
*The tactile focal point of `/p/[slug]` that guests tap to break open the envelope.*
- **Shape & Size:** `80px × 80px` circular hit target housing an organic hand-poured SVG wax contour and a pressed `60px × 60px` inner disc with an engraved hairline ring and specular hover sheen.
- **Colors:** Driven by the Theme World's `envelope.sealBg` and `envelope.sealText` (defaulting to Sealing Wax `#a8382b` and Cotton Card `#fcf9f2`), with luminance-aware focus outline via `getAccessibleInk`.
- **States & Motion:** Hover lifts (`scale: 1.055`, `y: -2`), press compresses (`scale: 0.92`), break follows `getEnvelopeChoreography(motionMood)` with `waxPop` spring. Under `prefers-reduced-motion`, transitions crossfade cleanly (`0.2s` opacity).

### Signature Component: Letterpress Postmark Stamp
*Milestone cancellation stamp marking RSVP receipt on `/p/[slug]` and postcard sealing on `/create`.*
- **Shape & Size:** `72px × 72px` (`56px` compact) circular double-ring stamp paired with 4 wavy postal cancellation lines, displaying uppercase monospace label, status/state sublabel, and short postal date.
- **Colors:** Uses the Theme World's `surface.accentColor` on `/p/[slug]` and Sealing Wax (`#a8382b`) on `/create`.
- **States & Motion:** Decorative (`aria-hidden="true"`); lands with a single tactile stamp-down spring (`scale: 1.32 → 1`, `rotate: -14deg → -6deg`) and crossfades cleanly under `prefers-reduced-motion`.

### Signature Component: Living Photo Frame
*Adaptive photo and animated video frame inside `PostcardFrontFace`.*
- **Shape & Adaptation:** Preserves `16/10` (full-bleed), `4/3` (standard/polaroid/split), or `4/5` (arch) aspect ratios, automatically adapting to `aspect-[3/4]` (portrait) or `aspect-square` (square) when a Living Photo video reports its natural dimensions.
- **Controls & Performance:** Anchors the `Animated with AI` disclosure pill at `top-2 left-2` and a `44×44px` keyboard-accessible Pause/Play button at `bottom-0.5 right-0.5` (never colliding in narrow `split` frames). Automatically pauses video decoding when flipped or when the browser tab is hidden (`visibilitychange`), and starts paused under `prefers-reduced-motion`.

## Do's and Don'ts

### Do:
- **Do** keep all app chrome (`/`, `/create`, `/dashboard`, `/manage/[slug]`, `/admin`) anchored in Parchment Linen (`#f7f3eb`), Cotton Card (`#fcf9f2`), and Espresso Ink (`#29221d`) so the postcard preview remains the visual hero.
- **Do** pair uppercase, wide-tracked (`0.18em`–`0.28em`) Brass Ochre Ink (`#73563a`) or Muted Umber (`#6c5b4b`) eyebrows with Georgia serif headings on page headers and studio sections.
- **Do** reserve heavy shadows (`shadow-xl`), embossing, and 3D transforms (`perspective: 1200px`) for physical stationery objects (`EnvelopeScene`, `WaxSeal`, `FlippablePostcard`).
- **Do** route all tactile springs through `getMoodSprings` (`motion-presets.ts`), honor `prefers-reduced-motion` with opacity crossfades and `<MotionConfig reducedMotion="user">`, and pause ambient/video loops when `document.hidden` is true.
- **Do** maintain WCAG AA contrast on both app chrome and every Theme World surface palette, keep `min-h-11` touch targets across mobile and tablet, and use `text-base sm:text-sm` on form inputs.

### Don't:
- **Don't** introduce cold corporate blues, neon gradients, heavy glassmorphism, or dense event-ticketing chrome into the studio or dashboard shell.
- **Don't** leak Theme World colors or decorative textures outside the postcard preview container into surrounding authoring controls.
- **Don't** use Sealing Wax (`#a8382b`) for routine secondary buttons or large surface fills; keep Espresso Ink (`#29221d`) as the primary action ink.
- **Don't** add unrequested feature chrome beyond the core postcard and its complimentary additions (Customizable Stickers, Audio Attachment, Ambient Effects, Living Photo).
- **Don't** bypass `useDynamicFont` or inject raw unvalidated CSS strings for custom postcard fonts.
