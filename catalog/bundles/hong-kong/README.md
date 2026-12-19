# Hong Kong Theme World Bundle (`hong-kong`)

A nostalgic, 1990s cinematic love letter to Hong Kong for Postcard Studio — rainy midnight indigo, neon reflections over Victoria Harbour, red-white-blue airmail accents, jade wax seal, 16 flat-vector keepsake stickers, bilingual typography, and an original seamless lo-fi Cantopop jazz loop.

## Palette & Contrast

| Role | Hex | Notes |
| --- | --- | --- |
| Desk Base (`deskBg`) | `#0B1026` | Midnight indigo |
| Card Surface (`cardBg`) | `#111836` | Lifted midnight indigo (`isDark: true`) |
| Primary Text (`textPrimary`) | `#FFF4E0` | Steam cream (~16.2:1 vs `cardBg`, WCAG AAA) |
| Muted Text (`textMuted`) | `#C4CEE8` | Harbour mist (~11.0:1 vs `cardBg`, WCAG AAA) |
| Primary Accent (`accentColor`) | `#E4002B` | Neon red (~4.92:1 with white button text, WCAG AA) |
| Wax Seal (`sealBg` / `sealText`) | `#007D50` / `#FFF4E0` | Jade green + steam cream (~5.1:1, WCAG AA) |
| Highlights (stickers & textures) | `#00A86B`, `#FFB347`, `#D92B7A` | Jade green, tungsten amber, bauhinia magenta |

## Bilingual Microcopy Reference

- **Tagline**: `Neon Nights, Warm Hearts · 霓虹夜色，暖在心頭`
- **Stationery Labels** (wired in `bundle.json`):
  - `airMail`: `HONG KONG AIR MAIL · 香港航空`
  - `correspondence`: `HONG KONG 香港 · 見字如面`
  - `stampLabel`: `HKG 香港`
  - `frontBadge`: `NEON NIGHTS · 香港`
- **Suggested Greeting Presets** (for future `ThemeWorldConfig` preset support):
  - `Wish you were here 見字如面`
  - `Tea & dim sum soon? 一齊飲茶好嗎？`
  - `Under the same harbour lights 同看維港燈火`
- **Suggested RSVP Labels** (currently app-level in `PostcardRevealClient.tsx`):
  - Going: `I'll be there 我會到`
  - Declined: `Can't make it 未能出席`
  - Maybe: `Maybe 待定`

## Asset, Font & Audio Licenses

- **Fonts**:
  - `Noto Sans HK` — Google Fonts, [SIL Open Font License 1.1](https://scripts.sil.org/OFL).
  - `Tilt Neon` — Google Fonts, [SIL Open Font License 1.1](https://scripts.sil.org/OFL).
- **Stickers & Textures** (`assets/stickers/*.png`, `assets/textures/*.png`):
  - Original flat-vector SVG artwork rasterized to PNG for this repository. Licensed **CC0 1.0 Universal (Public Domain)**. No trademarked logos, film stills, or political symbols.
- **Audio** (`assets/audio/hong-kong-midnight-rain.mp3`):
  - Original 25.6-second seamless lo-fi / soft-jazz loop synthesized programmatically in Python (Rhodes electric piano, upright bass, subtle midnight rain bed) with circular tail-wrapping for click-free looping. Licensed **CC0 1.0 Universal (Public Domain)**.

## Validate & Push

```bash
# 1. Offline validation
bun catalog/scripts/push-bundle.ts catalog/bundles/hong-kong --validate

# 2. Preview as draft in /admin
POSTCARD_ADMIN_TOKEN="<clerk-admin-jwt>" \
  bun catalog/scripts/push-bundle.ts catalog/bundles/hong-kong \
  --api-url http://localhost:8080 --status draft

# 3. Publish live (idempotent)
POSTCARD_ADMIN_TOKEN="<clerk-admin-jwt>" \
  bun catalog/scripts/push-bundle.ts catalog/bundles/hong-kong \
  --api-url http://localhost:8080
```
