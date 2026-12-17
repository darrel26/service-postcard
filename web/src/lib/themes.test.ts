import { describe, expect, it } from "bun:test";
import {
  ACCENT_TOKENS,
  ENVELOPE_TOKENS,
  LAYOUT_OPTIONS,
  SURFACE_TOKENS,
  THEME_PRESETS,
  TYPOGRAPHY_TOKENS,
  normalizeThemeRecipe,
} from "./themes";

describe("ThemeRecipe presets", () => {
  it("defines all 6 curated starter presets with valid 6-layer recipes", () => {
    expect(THEME_PRESETS.length).toBe(6);

    const expectedNames = [
      "Vintage Air Mail",
      "Scrapbook Washi",
      "Midnight Candlelight",
      "Window Seat Polaroid",
      "Botanical Pressed",
      "Minimalist Editorial",
    ];
    expect(THEME_PRESETS.map((p) => p.name)).toEqual(expectedNames);

    const layoutIds = new Set(LAYOUT_OPTIONS.map((l) => l.id));
    for (const preset of THEME_PRESETS) {
      const r = preset.recipe;
      expect(r.presetId).toBe(preset.id);
      expect(r.surface in SURFACE_TOKENS).toBe(true);
      expect(r.envelope in ENVELOPE_TOKENS).toBe(true);
      expect(layoutIds.has(r.layout)).toBe(true);
      expect(r.typography in TYPOGRAPHY_TOKENS).toBe(true);
      expect(["gentle", "crisp", "playful"]).toContain(r.motionMood);
      expect(r.accents.length).toBeGreaterThan(0);
      for (const accent of r.accents) {
        expect(accent in ACCENT_TOKENS).toBe(true);
      }
    }
  });

  it("normalizes partial overrides while preserving other layers", () => {
    const base = THEME_PRESETS[2].recipe; // Midnight Candlelight
    const overridden = normalizeThemeRecipe({
      ...base,
      envelope: "kraft-clasp",
    });
    expect(overridden.surface).toBe("midnight-velvet");
    expect(overridden.typography).toBe("serif-editorial");
    expect(overridden.envelope).toBe("kraft-clasp");
  });
});
