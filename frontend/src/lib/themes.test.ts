import { describe, expect, test } from "bun:test";
import {
  DEFAULT_FONTS,
  FALLBACK_SNAPSHOT,
  getAccessibleInk,
  normalizeRevealScene,
  normalizeThemeSnapshot,
  parseSpotifyEmbedUrl,
  resolveSnapshotFromThemeWorld,
} from "./themes";

describe("Theme World snapshot normalization & Spotify validation", () => {
  test("normalizes legacy MVP ThemeRecipe into a v2 PostcardThemeSnapshot", () => {
    const snap = normalizeThemeSnapshot({
      presetId: "midnight-candlelight",
      surface: "midnight-velvet",
      envelope: "velvet-gold",
      layout: "candlelight-arch",
      typography: "serif-editorial",
      motionMood: "gentle",
    });

    expect(snap.version).toBe(2);
    expect(snap.surface.deskBg).toBe("#151722");
    expect(snap.surface.isDark).toBe(true);
    expect(snap.envelope.sealBg).toBe("#c99643");
    expect(snap.layoutConfig.frameShape).toBe("arch");
    expect(snap.font.cssFamily).toBe("Playfair Display");
    expect(snap.motionMood).toBe("gentle");
  });

  test("preserves v2 PostcardThemeSnapshot and caps placedStickers at 12", () => {
    const stickers = Array.from({ length: 15 }, (_, i) => ({
      id: `s-${i}`,
      stickerId: `stk-${i}`,
      imageUrl: `https://media.example.com/${i}.png`,
      label: `S${i}`,
      face: i % 2 === 0 ? "front" : "back",
      xPct: 120, // should clamp to 100
      yPct: -10, // should clamp to 0
      scale: 5, // should clamp to 2.2
      rotationDeg: 15,
      zIndex: i,
    }));

    const snap = normalizeThemeSnapshot({
      ...FALLBACK_SNAPSHOT,
      placedStickers: stickers,
    } as unknown as Record<string, unknown>);

    expect(snap.placedStickers.length).toBe(12);
    expect(snap.placedStickers[0].xPct).toBe(100);
    expect(snap.placedStickers[0].yPct).toBe(0);
    expect(snap.placedStickers[0].scale).toBe(2.2);
  });

  test("resolves a catalog ThemeWorld into a PostcardThemeSnapshot", () => {
    const snap = resolveSnapshotFromThemeWorld(
      {
        id: "tw-1",
        slug: "hong-kong",
        name: "Hong Kong",
        tagline: "Neon rain",
        status: "published",
        sortOrder: 1,
        config: {
          surface: {
            deskBg: "#0d0f18",
            cardBg: "#171a29",
            cardBorder: "#ff3e7f",
            textPrimary: "#ffffff",
            textMuted: "#b9c2d6",
            accentColor: "#00f0ff",
            isDark: true,
          },
          fontSlug: "modern-clean",
          labels: {
            airMail: "HONG KONG",
            correspondence: "NEON POST",
            stampLabel: "HK",
          },
          motionMood: "crisp",
        },
      },
      DEFAULT_FONTS.map((f, i) => ({
        id: `f-${i}`,
        slug: f.slug,
        name: f.name,
        source: f.source,
        cssFamily: f.cssFamily,
        googleWeights: f.googleWeights ?? [400],
        status: "published",
        sortOrder: i,
      }))
    );

    expect(snap.themeWorldSlug).toBe("hong-kong");
    expect(snap.surface.accentColor).toBe("#00f0ff");
    expect(snap.labels.airMail).toBe("HONG KONG");
    expect(snap.font.cssFamily).toBe("Plus Jakarta Sans");
  });

  test("validates Spotify track/album/playlist URLs and rejects others", () => {
    expect(
      parseSpotifyEmbedUrl(
        "https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=abc"
      )
    ).toBe(
      "https://open.spotify.com/embed/track/4cOdK2wGLETKBW3PvgPWqT?utm_source=generator&theme=0"
    );
    expect(parseSpotifyEmbedUrl("https://evil.example.com/track/123")).toBeNull();
    expect(parseSpotifyEmbedUrl("javascript:alert(1)")).toBeNull();
  });

  test("picks WCAG AA contrasting ink for light and dark Theme World colors", () => {
    expect(getAccessibleInk("#00f0ff")).toBe("#29221d"); // bright neon cyan -> dark ink
    expect(getAccessibleInk("#d9a95c")).toBe("#29221d"); // warm gold -> dark ink
    expect(getAccessibleInk("#f8f4ea", "#fcf9f2", "#29221d")).toBe("#29221d"); // parchment envelope
    expect(getAccessibleInk("#a8382b")).toBe("#ffffff"); // sealing wax -> light ink
    expect(getAccessibleInk("#25293f", "#fcf9f2", "#29221d")).toBe("#fcf9f2"); // midnight velvet
    expect(getAccessibleInk("#fff")).toBe("#29221d"); // 3-digit hex
    expect(getAccessibleInk("not-a-hex")).toBe("#ffffff"); // fallback
  });

  test("normalizes valid revealScene configs and rejects invalid ones", () => {
    const valid = normalizeRevealScene({
      version: 1,
      direction: "Signs switch on one by one along a wet street.",
      breakEffect: "neon-ignite",
      cameraMove: "forward-glide",
      signatureMoment: "staggered-glow",
      layers: [
        { id: "street", imageUrl: "https://cdn.example/street.webp", depth: 0 },
        {
          id: "sign-1",
          imageUrl: "https://cdn.example/sign-1.webp",
          depth: 2,
          enterFrom: "right",
          staggerOrder: 1,
        },
      ],
      sfxAudioUrl: "https://cdn.example/hum.mp3",
      beatDurationsMs: { establishing: 100 }, // clamps up to safe 800ms minimum
    });

    expect(valid).not.toBeNull();
    expect(valid?.layers.length).toBe(2);
    expect(valid?.beatDurationsMs.establishing).toBe(800);
    expect(valid?.durationMs).toBe(3600);
    expect(valid?.sfxAudioUrl).toBe("https://cdn.example/hum.mp3");

    expect(normalizeRevealScene(null)).toBeNull();
    expect(
      normalizeRevealScene({
        version: 1,
        direction: "Bad",
        breakEffect: "explode",
        cameraMove: "forward-glide",
        signatureMoment: "staggered-glow",
        layers: [{ id: "a", imageUrl: "https://cdn.example/a.png", depth: 0 }],
      })
    ).toBeNull();
    expect(
      normalizeRevealScene({
        version: 1,
        direction: "Unsafe URL",
        breakEffect: "paper-part",
        cameraMove: "pan-horizontal",
        signatureMoment: "parallax-glide",
        layers: [{ id: "a", imageUrl: "javascript:alert(1)", depth: 0 }],
      })
    ).toBeNull();
    expect(
      normalizeRevealScene({
        version: 1,
        direction: "Too many layers",
        breakEffect: "paper-part",
        cameraMove: "pan-horizontal",
        signatureMoment: "parallax-glide",
        layers: Array.from({ length: 5 }, (_, i) => ({
          id: `l-${i}`,
          imageUrl: `https://cdn.example/${i}.png`,
          depth: 0,
        })),
      })
    ).toBeNull();
  });
});
