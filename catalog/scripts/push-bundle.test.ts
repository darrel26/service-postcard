import { afterEach, describe, expect, it } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  contrastRatio,
  inspectAudioBytes,
  inspectFontBytes,
  inspectImageBytes,
  pushBundle,
  resolveSafeAssetPath,
  validateBundle,
} from "./push-bundle";

const tempDirs: string[] = [];

function makeTempBundle(): string {
  const dir = mkdtempSync(join(tmpdir(), "postcard-bundle-test-"));
  tempDirs.push(dir);
  return dir;
}

// Minimal valid 1x1 transparent PNG
const VALID_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49,
  0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06,
  0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44,
  0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00, 0x05, 0x00, 0x01, 0x0d,
  0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42,
  0x60, 0x82,
]);

// Minimal 48-byte WOFF2 header ("wOF2")
const VALID_WOFF2 = (() => {
  const buf = new Uint8Array(48);
  buf[0] = 0x77;
  buf[1] = 0x4f;
  buf[2] = 0x46;
  buf[3] = 0x32;
  return buf;
})();

// Minimal MP3 with ID3 header
const VALID_MP3 = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00]);

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

function buildValidWorldBundle(dir: string) {
  mkdirSync(join(dir, "assets", "fonts"), { recursive: true });
  mkdirSync(join(dir, "assets", "stickers"), { recursive: true });
  mkdirSync(join(dir, "assets", "textures"), { recursive: true });
  mkdirSync(join(dir, "assets", "audio"), { recursive: true });

  writeFileSync(join(dir, "assets", "fonts", "kyoto.woff2"), VALID_WOFF2);
  writeFileSync(join(dir, "assets", "stickers", "sakura.png"), VALID_PNG);
  writeFileSync(join(dir, "assets", "stickers", "torii.png"), VALID_PNG);
  writeFileSync(join(dir, "assets", "textures", "washi.png"), VALID_PNG);
  writeFileSync(join(dir, "assets", "audio", "chime.mp3"), VALID_MP3);

  const manifest = {
    schemaVersion: 1,
    fonts: [
      {
        slug: "kyoto-custom",
        name: "Kyoto Custom",
        source: "woff2",
        cssFamily: "KyotoCustom",
        filePath: "./assets/fonts/kyoto.woff2",
        status: "published",
        sortOrder: 10,
      },
    ],
    stickerPacks: [
      {
        slug: "kyoto-sakura-pack",
        name: "Kyoto Sakura",
        description: "Spring petals and shrine stamps",
        coverPath: "./assets/stickers/sakura.png",
        status: "published",
        sortOrder: 10,
        stickers: [
          {
            label: "Sakura Petal",
            imagePath: "./assets/stickers/sakura.png",
            defaultScale: 1.0,
            defaultTiltDeg: -4,
            sortOrder: 1,
          },
          {
            label: "Torii Stamp",
            imagePath: "./assets/stickers/torii.png",
            defaultScale: 1.15,
            defaultTiltDeg: 3,
            sortOrder: 2,
          },
        ],
      },
    ],
    themes: [
      {
        slug: "kyoto-sakura",
        name: "Kyoto Sakura",
        tagline: "Soft washi paper and drifting spring blossoms",
        status: "published",
        sortOrder: 10,
        config: {
          surface: {
            deskBg: "#f4e9ec",
            cardBg: "#fffaf8",
            cardBorder: "#e2c8cf",
            textPrimary: "#2b1c22",
            textMuted: "#6f545e",
            accentColor: "#c45a73",
            isDark: false,
            cardTexturePath: "./assets/textures/washi.png",
          },
          envelope: {
            bodyBg: "#f6e4e8",
            flapBg: "#edd4da",
            borderColor: "#d6b2bc",
            sealBg: "#b84b66",
            sealText: "#fff7f9",
            stripeBorder: false,
          },
          layoutConfig: {
            frameShape: "arch",
            innerBorder: "botanical",
            photoPlacement: "center",
            textureOpacity: 0.1,
          },
          fontSlug: "kyoto-custom",
          featuredPackSlugs: ["kyoto-sakura-pack"],
          labels: {
            airMail: "SAKURA POST",
            correspondence: "SPRING NOTE",
            stampLabel: "KYOTO",
            frontBadge: "HANAMI",
          },
          ambientEffect: {
            kind: "falling-particles",
            color: "#f2a6b8",
            spritePath: "./assets/stickers/sakura.png",
            count: 16,
          },
          audio: {
            kind: "uploaded",
            audioPath: "./assets/audio/chime.mp3",
            title: "Temple Wind Chime",
          },
          motionMood: "gentle",
        },
      },
    ],
  };

  writeFileSync(join(dir, "bundle.json"), JSON.stringify(manifest, null, 2));
}

describe("binary & safety helpers", () => {
  it("inspects image, font, and audio magic bytes accurately", () => {
    expect(inspectImageBytes(VALID_PNG).ok).toBe(true);
    expect(
      inspectImageBytes(new TextEncoder().encode("<svg></svg>")).ok
    ).toBe(false);
    expect(inspectFontBytes(VALID_WOFF2).ok).toBe(true);
    expect(inspectFontBytes(new Uint8Array([0x00, 0x01, 0x00, 0x00])).ok).toBe(
      false
    );
    expect(inspectAudioBytes(VALID_MP3).ok).toBe(true);
    expect(inspectAudioBytes(new Uint8Array([0x52, 0x49, 0x46, 0x46])).ok).toBe(
      false
    );
  });

  it("blocks path traversal and absolute paths", () => {
    const dir = makeTempBundle();
    expect(resolveSafeAssetPath(dir, "../secret.png").ok).toBe(false);
    expect(resolveSafeAssetPath(dir, "/etc/passwd").ok).toBe(false);
    expect(resolveSafeAssetPath(dir, "./assets/a.png").ok).toBe(true);
  });

  it("computes WCAG contrast ratios accurately", () => {
    expect(contrastRatio("#000000", "#ffffff")!).toBeCloseTo(21, 1);
    expect(contrastRatio("#888888", "#999999")!).toBeLessThan(2);
  });
});

describe("validateBundle", () => {
  it("accepts a complete valid world bundle", async () => {
    const dir = makeTempBundle();
    buildValidWorldBundle(dir);
    const res = await validateBundle(dir);
    expect(res.valid).toBe(true);
    expect(res.errors).toEqual([]);
    expect(res.warnings).toEqual([]);
  });

  it("rejects SVG sticker, bad slug, bad Spotify URL, low contrast, and isDark mismatch", async () => {
    const dir = makeTempBundle();
    mkdirSync(join(dir, "assets"), { recursive: true });
    writeFileSync(join(dir, "assets", "bad.svg"), "<svg xmlns='http://www.w3.org/2000/svg'/>");

    writeFileSync(
      join(dir, "bundle.json"),
      JSON.stringify({
        schemaVersion: 1,
        stickerPacks: [
          {
            slug: "BAD_SLUG!",
            name: "Bad",
            stickers: [
              {
                label: "Vector",
                imagePath: "./assets/bad.svg",
                defaultScale: 5.0,
              },
            ],
          },
        ],
        themes: [
          {
            slug: "low-contrast",
            name: "Low Contrast",
            tagline: "Hard to read",
            config: {
              surface: {
                deskBg: "#ffffff",
                cardBg: "#ffffff",
                cardBorder: "#eeeeee",
                textPrimary: "#cccccc",
                textMuted: "#dddddd",
                accentColor: "#aaaaaa",
                isDark: true,
              },
              envelope: {
                bodyBg: "#ffffff",
                flapBg: "#eeeeee",
                borderColor: "#dddddd",
                sealBg: "#222222",
                sealText: "#ffffff",
              },
              layoutConfig: {
                frameShape: "hexagon",
                innerBorder: "none",
                photoPlacement: "center",
              },
              labels: {
                airMail: "AIR",
                correspondence: "NOTE",
                stampLabel: "STAMP",
              },
              ambientEffect: { kind: "none" },
              audio: {
                kind: "spotify",
                spotifyUrl: "https://example.com/not-spotify",
              },
              motionMood: "crisp",
            },
          },
        ],
      })
    );

    const res = await validateBundle(dir);
    expect(res.valid).toBe(false);
    const msgs = res.errors.map((e) => `${e.path}: ${e.message}`).join("\n");
    expect(msgs).toContain("BAD_SLUG" ? "stickerPacks[0].slug" : "");
    expect(msgs).toContain("SVG images are not allowed");
    expect(msgs).toContain("defaultScale must be between 0.4 and 2.2");
    expect(msgs).toContain("WCAG AA contrast failed");
    expect(msgs).toContain("isDark (true) contradicts");
    expect(msgs).toContain("frameShape");
    expect(msgs).toContain("spotifyUrl must match");
  });
});

describe("pushBundle", () => {
  it("fails fast when POSTCARD_ADMIN_TOKEN is missing without making API requests", async () => {
    const dir = makeTempBundle();
    buildValidWorldBundle(dir);

    let fetchCalls = 0;
    const mockFetch = (async () => {
      fetchCalls++;
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;

    await expect(
      pushBundle(dir, { apiUrl: "http://localhost:8080", token: "" }, mockFetch)
    ).rejects.toThrow("Missing POSTCARD_ADMIN_TOKEN");
    expect(fetchCalls).toBe(0);
  });

  it("uploads assets and creates entities on first push, then updates idempotently on re-push", async () => {
    const dir = makeTempBundle();
    buildValidWorldBundle(dir);

    const calls: { method: string; path: string; body?: unknown }[] = [];
    const db = {
      fonts: [] as { id: string; slug: string }[],
      packs: [] as {
        id: string;
        slug: string;
        stickers: { id: string; label: string }[];
      }[],
      themes: [] as { id: string; slug: string }[],
    };
    let seq = 1;

    const envelope = (data: unknown, status = 200) =>
      Response.json(
        {
          trace_id: "4bf92f3577b34da6a3ce929d0e0e4736",
          timestamp: "2026-12-20T12:00:00Z",
          message: "success",
          data,
        },
        { status }
      );

    const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      const path = url.pathname;
      const parsedBody =
        typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      calls.push({ method, path, body: parsedBody });

      if (method === "POST" && path.startsWith("/api/v1/admin/uploads/")) {
        const id = seq++;
        return envelope(
          {
            url: `https://media.example.com/assets/${id}.bin`,
            contentType: "application/octet-stream",
            width: 512,
            height: 512,
          },
          201
        );
      }

      if (method === "GET" && path === "/api/v1/admin/fonts") {
        return envelope({ fonts: db.fonts });
      }
      if (method === "POST" && path === "/api/v1/admin/fonts") {
        const rec = { id: `font-${seq++}`, slug: parsedBody.slug };
        db.fonts.push(rec);
        return envelope(rec, 201);
      }
      if (method === "PUT" && path.startsWith("/api/v1/admin/fonts/")) {
        return envelope({ id: path.split("/").pop(), ...parsedBody });
      }

      if (method === "GET" && path === "/api/v1/admin/sticker-packs") {
        return envelope({ stickerPacks: db.packs });
      }
      if (method === "POST" && path === "/api/v1/admin/sticker-packs") {
        const rec = { id: `pack-${seq++}`, slug: parsedBody.slug, stickers: [] };
        db.packs.push(rec);
        return envelope(rec, 201);
      }
      if (method === "PUT" && path.startsWith("/api/v1/admin/sticker-packs/")) {
        return envelope({ id: path.split("/").pop(), ...parsedBody });
      }
      if (
        method === "POST" &&
        path.startsWith("/api/v1/admin/sticker-packs/") &&
        path.endsWith("/stickers")
      ) {
        const packId = path.split("/")[5];
        const pack = db.packs.find((p) => p.id === packId)!;
        const st = { id: `st-${seq++}`, label: parsedBody.label };
        pack.stickers.push(st);
        return envelope(st, 201);
      }
      if (method === "PUT" && path.startsWith("/api/v1/admin/stickers/")) {
        return envelope({ id: path.split("/").pop(), ...parsedBody });
      }
      if (method === "DELETE" && path.startsWith("/api/v1/admin/stickers/")) {
        return new Response(null, { status: 204 });
      }

      if (method === "GET" && path === "/api/v1/admin/themes") {
        return envelope({ themes: db.themes });
      }
      if (method === "POST" && path === "/api/v1/admin/themes") {
        const rec = { id: `theme-${seq++}`, slug: parsedBody.slug };
        db.themes.push(rec);
        return envelope(rec, 201);
      }
      if (method === "PUT" && path.startsWith("/api/v1/admin/themes/")) {
        return envelope({ id: path.split("/").pop(), ...parsedBody });
      }

      return new Response("Not found", { status: 404 });
    }) as unknown as typeof fetch;

    // First push: creates everything
    const first = await pushBundle(
      dir,
      { apiUrl: "http://localhost:8080", token: "test-admin-jwt" },
      mockFetch
    );
    expect(first.fontsCreated).toBe(1);
    expect(first.packsCreated).toBe(1);
    expect(first.stickersCreated).toBe(2);
    expect(first.themesCreated).toBe(1);
    expect(first.uploads).toBe(7); // woff2 + cover + 2 stickers + cardTexture + sprite + audio

    // Add an extra remote sticker to verify pruning behavior
    db.packs[0].stickers.push({ id: "st-legacy", label: "Old Sticker" });

    // Second push with --status draft and --prune-stickers
    const second = await pushBundle(
      dir,
      {
        apiUrl: "http://localhost:8080",
        token: "test-admin-jwt",
        statusOverride: "draft",
        pruneStickers: true,
      },
      mockFetch
    );
    expect(second.fontsCreated).toBe(0);
    expect(second.fontsUpdated).toBe(1);
    expect(second.packsCreated).toBe(0);
    expect(second.packsUpdated).toBe(1);
    expect(second.stickersCreated).toBe(0);
    expect(second.stickersUpdated).toBe(2);
    expect(second.stickersPruned).toBe(1);
    expect(second.themesCreated).toBe(0);
    expect(second.themesUpdated).toBe(1);

    // Verify status override was applied on the re-push
    const lastThemePut = calls
      .filter((c) => c.method === "PUT" && c.path.startsWith("/api/v1/admin/themes/"))
      .pop();
    expect((lastThemePut?.body as { status: string }).status).toBe("draft");
  });

  it("validates and uploads optional revealScene layers and SFX audio", async () => {
    const dir = makeTempBundle();
    mkdirSync(join(dir, "assets", "scene"), { recursive: true });
    mkdirSync(join(dir, "assets", "audio"), { recursive: true });
    writeFileSync(join(dir, "assets", "scene", "layer-sky.png"), VALID_PNG);
    writeFileSync(join(dir, "assets", "scene", "layer-skyline.png"), VALID_PNG);
    writeFileSync(join(dir, "assets", "audio", "ferry-horn.mp3"), VALID_MP3);

    writeFileSync(
      join(dir, "bundle.json"),
      JSON.stringify({
      schemaVersion: 1,
      themes: [
        {
          slug: "harbour-crossing",
          name: "Harbour Crossing",
          tagline: "Paper-layer skyline across Victoria Harbour",
          status: "published",
          config: {
            surface: {
              deskBg: "#111827",
              cardBg: "#1b2434",
              cardBorder: "#3b4c6b",
              textPrimary: "#f8fafc",
              textMuted: "#cbd5e1",
              accentColor: "#f59e0b",
              isDark: true,
            },
            envelope: {
              bodyBg: "#1e293b",
              flapBg: "#0f172a",
              borderColor: "#334155",
              sealBg: "#d97706",
              sealText: "#fffbeb",
            },
            layoutConfig: {
              frameShape: "editorial",
              innerBorder: "double",
              photoPlacement: "center",
            },
            labels: {
              airMail: "STAR FERRY",
              correspondence: "HARBOUR MAIL",
              stampLabel: "HKG",
            },
            ambientEffect: { kind: "none" },
            audio: { kind: "none" },
            motionMood: "crisp",
            revealScene: {
              version: 1,
              direction: "Harbour crossing with a paper-layer skyline.",
              durationMs: 4000,
              breakEffect: "paper-part",
              cameraMove: "pan-horizontal",
              signatureMoment: "parallax-glide",
              layers: [
                { id: "sky", imagePath: "./assets/scene/layer-sky.png", depth: 0 },
                {
                  id: "skyline",
                  imagePath: "./assets/scene/layer-skyline.png",
                  depth: 1,
                  enterFrom: "right",
                },
              ],
              sfxAudioPath: "./assets/audio/ferry-horn.mp3",
            },
          },
        },
      ],
    })
    );

    const validRes = await validateBundle(dir);
    expect(validRes.valid).toBe(true);
    expect(validRes.errors).toHaveLength(0);

    // Push uploads both layer PNGs + SFX MP3 and injects public URLs
    let uploadedSeq = 1;
    let pushedThemeBody: Record<string, unknown> | undefined;
    const envelope = (data: unknown, status = 200) =>
      Response.json(
        {
          trace_id: "4bf92f3577b34da6a3ce929d0e0e4736",
          timestamp: "2026-12-22T00:00:00Z",
          message: "success",
          data,
        },
        { status }
      );
    const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      if (method === "POST" && url.pathname.startsWith("/api/v1/admin/uploads/")) {
        return envelope(
          {
            url: `https://media.example.com/scene/${uploadedSeq++}.asset`,
            contentType: "application/octet-stream",
          },
          201
        );
      }
      if (method === "GET" && url.pathname === "/api/v1/admin/themes") {
        return envelope({ themes: [] });
      }
      if (method === "POST" && url.pathname === "/api/v1/admin/themes") {
        pushedThemeBody = JSON.parse(String(init?.body));
        return envelope({ id: "tw-1", slug: "harbour-crossing" }, 201);
      }
      return new Response("Not found", { status: 404 });
    }) as unknown as typeof fetch;

    const pushed = await pushBundle(
      dir,
      { apiUrl: "http://localhost:8080", token: "admin-jwt" },
      mockFetch
    );
    expect(pushed.uploads).toBe(3);
    expect(pushed.themesCreated).toBe(1);
    const rs = (pushedThemeBody?.config as { revealScene?: { layers: { imageUrl: string }[]; sfxAudioUrl?: string } })?.revealScene;
    expect(rs?.layers).toHaveLength(2);
    expect(rs?.layers[0].imageUrl).toContain("https://media.example.com/scene/");
    expect(rs?.sfxAudioUrl).toContain("https://media.example.com/scene/");

    // Rejects invalid revealScene (>4 layers + unsafe establishing beat)
    const badDir = makeTempBundle();
    writeFileSync(
      join(badDir, "bundle.json"),
      JSON.stringify({
      schemaVersion: 1,
      themes: [
        {
          slug: "bad-scene",
          name: "Bad Scene",
          tagline: "Too fast",
          config: {
            surface: {
              deskBg: "#111827",
              cardBg: "#1b2434",
              cardBorder: "#3b4c6b",
              textPrimary: "#f8fafc",
              textMuted: "#cbd5e1",
              accentColor: "#f59e0b",
              isDark: true,
            },
            envelope: {
              bodyBg: "#1e293b",
              flapBg: "#0f172a",
              borderColor: "#334155",
              sealBg: "#d97706",
              sealText: "#fffbeb",
            },
            layoutConfig: {
              frameShape: "rect",
              innerBorder: "none",
              photoPlacement: "center",
            },
            labels: {
              airMail: "AIR",
              correspondence: "POST",
              stampLabel: "OK",
            },
            ambientEffect: { kind: "none" },
            audio: { kind: "none" },
            motionMood: "crisp",
            revealScene: {
              version: 1,
              direction: "Too fast",
              breakEffect: "neon-ignite",
              cameraMove: "forward-glide",
              signatureMoment: "staggered-glow",
              beatDurationsMs: { establishing: 200 },
              layers: Array.from({ length: 5 }, (_, idx) => ({
                id: `l-${idx}`,
                imageUrl: `https://media.example.com/${idx}.png`,
                depth: 0,
              })),
            },
          },
        },
      ],
    })
    );
    const invalidRes = await validateBundle(badDir);
    expect(invalidRes.valid).toBe(false);
    expect(invalidRes.errors.some((e) => e.path.includes("revealScene.layers"))).toBe(true);
    expect(invalidRes.errors.some((e) => e.path.includes("revealScene.beatDurationsMs"))).toBe(true);
  });
});
