---
name: Postcard Studio
description: Warm, tactile stationery workbench where quiet paper chrome recedes so wax-sealed digital postcards carry the craft.
colors:
  espresso-ink: "#29221d"
  espresso-ink-hover: "#3f342c"
  sealing-wax: "#a8382b"
  brass-ochre: "#8b6b4a"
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
---

# Design System: Postcard Studio

## Overview

**Creative North Star: "The Letterpress Desk"**

Postcard Studio is designed as a quiet warm-paper workbench where interface chrome recedes so the physical postcard carries all the theatrical craft. Every authoring, dashboard, and management surface sits on calm parchment and cotton stock anchored by deep espresso ink, creating an unhurried, tactile workspace that feels closer to a wooden writing table than a software tool.

The system operates on a deliberate two-layer boundary: the **Letterpress Desk chrome** remains stable, restrained, and paper-flat across `/`, `/create`, `/dashboard`, `/manage/[slug]`, and `/admin`, while the **Theme World stage** inside the live preview and `/p/[slug]` recipient reveal transforms freely per postcard snapshot—carrying custom paper textures, dynamic Google or `.woff2` typography, embossed wax seals, 3D card flips, and optional stickers, audio, and ambient effects.

We explicitly reject corporate SaaS chrome, neon or glassmorphic hype, and cluttered event-ticketing dashboards. Nothing in the workspace should compete for attention with the envelope or the message inside it.

**Key Characteristics:**
- Warm archival paper hierarchy (`#f7f3eb` desk, `#fcf9f2` cotton card, `#efe7da` inset tray) paired with dark espresso ink (`#29221d`).
- Classical serif headings paired with clean system-sans UI controls and wide-tracked uppercase eyebrow labels.
- Two-tier physical depth: tonal flat layering for studio and dashboard chrome; lifted shadows, embossing, and 3D perspective reserved for the envelope, wax seal, and flippable postcard.
- Spring-physics tactile choreography (`paperSettle`, `cardFlip`, `waxPop`, `stampThud`, `envelopeFlap`) with automatic crossfade fallbacks under `prefers-reduced-motion`.

## Colors

The app chrome uses a restrained warm-neutral stationery palette grounded in ink and linen, reserving chromatic saturation for the signature sealing-wax accent and concise RSVP status signals.

### Primary
- **Espresso Ink** (`#29221d`): Primary text, primary pill CTAs, active navigation indicators, and QR code dark modules. Softens to **Espresso Ink Hover** (`#3f342c`) on button hover.
- **Sealing Wax** (`#a8382b`): Default wax seal medallion fill, air-mail stripe red, and high-attention recipient links.

### Secondary
- **Brass Ochre** (`#8b6b4a`): Uppercase section eyebrows, date stamps, QR download links, and quiet editorial accents.

### Neutral
- **Parchment Linen** (`#f7f3eb`): Full-viewport application canvas and primary button inverse label ink.
- **Cotton Card** (`#fcf9f2`): Elevated workspace panels, invitation cards, sticky headers (at 90%–95% opacity), and secondary pill fills.
- **Desk Tint** (`#efe7da`): Segmented-control tracks, mode chips, subtle divider fills, and default fallback desk background.
- **Pure Paper** (`#ffffff`): Text inputs, secondary button hover surfaces, and QR preview backing.
- **Hairline Sand** (`#dfd4c1`) and **Border Oat** (`#d9ccb8`): 1px structural borders separating cards, headers, dashed empty states, and inputs.
- **Muted Umber** (`#6c5b4b`) and **Body Walnut** (`#5d4f43`): Secondary metadata, helper captions, inactive tabs, and lead copy.

### Semantic Status
- **RSVP Going** (`#047857`): Confirmed attendance counts, copy-success checkmarks, and emerald-tinted summary tiles.
- **RSVP Maybe** (`#b45309`): Tentative attendance counts and amber-tinted host notices.
- **RSVP Declined** (`#be123c`): Declined attendance counts and error/unauthorized alerts.

### Named Rules
**The Two-Layer Canvas Rule.** App chrome always stays in the Parchment Linen and Espresso Ink palette; expressive Theme World colors, dark velvet surfaces, and custom textures belong strictly inside the postcard preview stage and `/p/[slug]` reveal so studio controls never clash with a host's chosen world.

**The Wax Accent Restraint Rule.** Sealing Wax (`#a8382b`) appears on the wax seal and occasional focal links—never as a broad section background or competing primary CTA alongside Espresso Ink (`#29221d`).

## Typography

**Display & Heading Font:** Classical serif (`"Georgia", "Times New Roman", serif` via `--font-serif-display`) gives titles and postcard headers an editorial, printed-stationery poise without requiring a blocking webfont download for app chrome.

**Body & UI Font:** Native system sans (`system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` via `--font-sans-clean`) keeps forms, metadata, and dense studio controls crisp and fast across mobile and desktop.

**Dynamic Postcard Faces:** Inside the postcard stage, `useDynamicFont` loads per-world Google Fonts (`Playfair Display`, `Caveat`, `Special Elite`, `Plus Jakarta Sans`) or admin-uploaded `.woff2` files via the browser `FontFace` API, deduplicated by slug.

### Hierarchy
- **Display** (Regular 400, 60px desktop / 36px mobile, 1.15 line-height, -0.025em tracking): Hero statement on `/` (`Send invitations that feel like real mail.`).
- **Headline** (Regular 400, 30px, 1.25 line-height, -0.015em tracking): Page titles on `/dashboard` and `/manage/[slug]`, plus RSVP summary figures.
- **Title** (Regular 400, 20px–24px, 1.35 line-height, -0.01em tracking): Invitation card titles, empty-state headers, studio brand mark, and envelope recipient names.
- **Body** (Regular 400, 14px–16px, 1.6 line-height, normal tracking): Helper copy, guest messages, form inputs, and operational labels.
- **Label / Eyebrow** (Semibold 600 / Medium 500, 10px–12px, 1.2 line-height, uppercase 0.18em–0.28em tracking): Section eyebrows (`Tactile Digital Stationery`, `Partyholder Dashboard`), numbered studio steps, and postal badges (`PAR AVION`, `POST CARD`).

### Named Rules
**The Postal Eyebrow Rule.** Every major page header and studio control group opens with an uppercase, wide-tracked (`0.18em`–`0.28em`) micro-label in Brass Ochre (`#8b6b4a`) or Muted Umber (`#6c5b4b`) paired directly above a Georgia serif heading, echoing printed stationery stamps.

## Layout

Surfaces use centered, generous single-column or split-workbench containers with `24px` (`px-6`) horizontal page gutters and a consistent `4px` / `8px` spacing rhythm:
- **Focused Reading & Confirmation (`max-w-2xl` / 672px):** Landing hero (`/`), envelope reveal container, and post-publish QR sharing sheet.
- **Host Management (`max-w-3xl` / 768px):** `/manage/[slug]` RSVP summary (2-column grid on mobile expanding to 4 columns at `640px`) and guest response list.
- **Dashboard (`max-w-4xl` / 896px):** `/dashboard` invitation feed with responsive rows that stack vertically on mobile and align horizontally at `640px`.
- **Studio & Admin Workbench (`max-w-7xl` / 1280px):** `/create` uses a 12-column responsive grid (`lg:grid-cols-12` at `1024px`) pairing a 5-column authoring form with a 7-column live stationery stage; `/admin` uses a sticky header with horizontal underlined tabs above a full-width catalog workspace.
- **Breakpoints:** Mobile-first base (`< 640px`), `sm` (`640px`) for multi-column summaries and card action alignment, and `lg` (`1024px`) for side-by-side studio authoring and live preview.

## Elevation & Depth

Postcard Studio separates **quiet paper chrome** from **tactile physical objects**.

- **Chrome Layering:** Panels and cards rely primarily on tonal contrast (`#f7f3eb` canvas -> `#fcf9f2` cotton card -> `#ffffff` input) and 1px hairline borders (`#dfd4c1`, `#d9ccb8`) rather than heavy drop shadows. Sticky headers add a subtle translucent paper wash (`bg-[#fcf9f2]/90` with `backdrop-blur-xs`).
- **Physical Stationery Depth:** Only real-world stationery objects—the sealed envelope, the embossed wax seal, and the 3D flippable postcard—receive deep ambient drop shadows, inset specular highlights, and `1200px` 3D perspective (`preserve-3d`, `backface-hidden`).

### Shadow Vocabulary
- **Card Whisper (`0 1px 2px rgba(41, 34, 29, 0.04)` / `shadow-2xs`–`shadow-xs`):** Subtle grounding on dashboard cards, response rows, and the studio form panel.
- **Modal / Publish Sheet (`0 10px 25px -5px rgba(41, 34, 29, 0.10)` / `shadow-lg`):** Reserved for post-publish confirmation and elevated focus states.
- **Envelope Lift (`0 20px 35px -10px rgba(41, 34, 29, 0.18)` / `shadow-xl`):** Lifts the sealed envelope off the desk canvas during the `/p/[slug]` reveal.
- **Wax Seal Emboss (`inset 0 2px 6px rgba(255,255,255,0.28), inset 0 -4px 8px rgba(0,0,0,0.28), 0 8px 20px rgba(0,0,0,0.24)`):** Creates the raised lip and pressed inner rim of the 80px wax seal medallion.

### Named Rules
**The Physical Depth Hierarchy Rule.** App chrome never casts a shadow heavier than a whisper (`shadow-xs`); full ambient elevation (`shadow-xl`) and 3D transforms are reserved exclusively for the envelope, wax seal, and postcard so the keepsake always feels physically tangible above the desk.

## Shapes

- **Full Pills (`9999px` radius):** All primary and secondary action buttons, navigation links, and mode/status badges use full pill geometry for a soft, stamp-like silhouette.
- **Soft Stationery Panels (`16px` radius):** Outer workspace cards, empty states, authorization notices, and the studio authoring panel.
- **Nested Tiles & Envelopes (`12px` radius):** Envelope bodies, RSVP summary stat tiles, guest response rows, and segmented-control tracks.
- **Crisp Controls (`8px` radius):** Text inputs, copy-link fields, and active segmented-control pills.
- **Circular Medallion (`9999px`, `80px × 80px`):** The wax seal button with an inset `56px × 56px` hairline ring (`border-current/35`) that frames either an uppercase serif label or a custom seal emblem.
- **Empty States:** Always use a dashed 1px Border Oat (`#d9ccb8`) frame on Cotton Card (`#fcf9f2`) to suggest an unprinted stationery slot.

## Components

### Primary Button
*High-contrast ink pill for the single decisive action on a surface.*
- **Shape & Padding:** Full pill (`9999px`), `10px 20px` in compact toolbars or `14px 28px` on the landing hero.
- **Colors:** Espresso Ink (`#29221d`) fill with Parchment Linen (`#f7f3eb`) 12px–14px medium text.
- **States:** Hover lightens slightly to `#3f342c` (or gentle `1.02` scale on hero); active compresses to `0.98`; focus shows a clear visible outline; disabled reduces opacity and removes pointer affordance.

### Secondary Pill Button
*Quiet paper-bordered pill for supporting navigation and utilities (Share Link, View, Backoffice).*
- **Shape & Padding:** Full pill (`9999px`), `8px 16px` with a 1px Border Oat (`#d9ccb8`) border.
- **Colors:** Cotton Card (`#fcf9f2`) or Pure Paper (`#ffffff`) fill with Espresso Ink (`#29221d`) 12px medium text.
- **States:** Hover shifts subtly between Cotton Card and Pure Paper (`#ffffff` / `#f7f3eb`); focus retains high-contrast outline.

### Segmented Mode Switch
*Tactile sliding tray for binary studio choices such as Personal (1-to-1) vs. Group (1-to-Many).*
- **Shape & Padding:** `12px` outer tray in Desk Tint (`#efe7da`) with `4px` padding; active `8px` pill in Espresso Ink (`#29221d`) animated via Motion `layoutId` spring (`stiffness: 360, damping: 28`).
- **Colors:** Active text in Parchment Linen (`#f7f3eb`); inactive text in Body Walnut (`#5d4f43`).

### Text Input & Copy Field
*Clean white paper slot for titles, messages, and shareable URLs.*
- **Shape & Padding:** `8px` radius, `8px 12px` padding, 1px Border Oat (`#d9ccb8`) border.
- **Colors:** Pure Paper (`#ffffff`) background with Espresso Ink (`#29221d`) text (monospace for shareable slugs/URLs).
- **States:** Focus emphasizes border/outline in Espresso Ink or Brass Ochre; error surfaces inline rose feedback below the field.

### Stationery Card
*Primary container for sent invitations, studio controls, and guest responses.*
- **Shape & Padding:** `16px` radius (`12px` for compact response rows), `20px`–`24px` padding, 1px Hairline Sand (`#dfd4c1`) border, Card Whisper shadow.
- **Colors:** Cotton Card (`#fcf9f2`) fill with Georgia serif title and Muted Umber (`#6c5b4b`) metadata.

### Mode & Status Chip
*Compact postal tag for invitation mode (`personal` / `group`) and RSVP status.*
- **Shape & Padding:** Full pill (`9999px`), `2px 10px` padding.
- **Colors:** Desk Tint (`#efe7da`) background with `10px`–`11px` uppercase tracked Muted Umber (`#6c5b4b`) text; semantic RSVP counts pair lucide icons with Going (`#047857`), Maybe (`#b45309`), and Declined (`#be123c`).

### Signature Component: Wax Seal Medallion
*The tactile focal point of `/p/[slug]` that guests tap to break open the envelope.*
- **Shape & Size:** `80px × 80px` circular medallion (`9999px`) housing a centered `56px × 56px` inner engraved ring (`1px` border at 35% currentColor).
- **Colors:** Driven by the Theme World's `envelope.sealBg` and `envelope.sealText` (defaulting to Sealing Wax `#a8382b` and Cotton Card `#fcf9f2`).
- **States & Motion:** Embossed multi-layer inset/drop shadow; hover scales to `1.06`, press compresses to `0.92`, break animates `scale: [1, 1.12, 0.4]` with `waxPop` spring (`stiffness: 460, damping: 18`), and focus uses a `2px` offset-4 amber outline (`outline-amber-700`). Under `prefers-reduced-motion`, transitions crossfade cleanly (`0.2s` opacity).

## Do's and Don'ts

### Do:
- **Do** keep all app chrome (`/`, `/create`, `/dashboard`, `/manage/[slug]`, `/admin`) anchored in Parchment Linen (`#f7f3eb`), Cotton Card (`#fcf9f2`), and Espresso Ink (`#29221d`) so the postcard preview remains the visual hero.
- **Do** pair uppercase, wide-tracked (`0.18em`–`0.28em`) Brass Ochre (`#8b6b4a`) eyebrows with Georgia serif headings on page headers and studio sections.
- **Do** reserve heavy shadows (`shadow-xl`), embossing, and 3D transforms (`perspective: 1200px`) for physical stationery objects (`EnvelopeScene`, `WaxSeal`, `FlippablePostcard`).
- **Do** route all tactile springs through `getMoodSprings` (`motion-presets.ts`) and honor `prefers-reduced-motion` with opacity crossfades and `<MotionConfig reducedMotion="user">`.
- **Do** maintain WCAG AA contrast on both app chrome and every Theme World surface palette.

### Don't:
- **Don't** introduce cold corporate blues, neon gradients, heavy glassmorphism, or dense event-ticketing chrome into the studio or dashboard shell.
- **Don't** leak Theme World colors or decorative textures outside the postcard preview container into surrounding authoring controls.
- **Don't** use Sealing Wax (`#a8382b`) for routine secondary buttons or large surface fills; keep Espresso Ink (`#29221d`) as the primary action ink.
- **Don't** add unrequested feature chrome beyond the core postcard and its three complimentary additions (Customizable Stickers, Audio Attachment, Ambient Effects).
- **Don't** bypass `useDynamicFont` or inject raw unvalidated CSS strings for custom postcard fonts.
