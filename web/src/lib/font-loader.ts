"use client";

import { useEffect } from "react";
import type { FontConfig } from "./themes";

const SAFE_FONT_FAMILY_RE = /^[A-Za-z0-9 _-]+$/;

function sanitizeCssFamily(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9 _-]/g, "").trim().slice(0, 100);
  return SAFE_FONT_FAMILY_RE.test(cleaned) ? cleaned : "";
}

function sanitizeHttpFontUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    const href = parsed.toString();
    // Reject control characters or CSS url() breakout characters.
    if (/[\x00-\x1f\x7f"'()\\]/.test(href)) {
      return null;
    }
    return href;
  } catch {
    return null;
  }
}

/**
 * Builds a Google Fonts CSS2 stylesheet URL for a given font config.
 */
export function buildGoogleFontUrl(font: FontConfig): string {
  const safeFamily = sanitizeCssFamily(font.cssFamily) || "Playfair Display";
  const family = encodeURIComponent(safeFamily).replace(/%20/g, "+");
  const weights =
    font.googleWeights && font.googleWeights.length > 0
      ? [...new Set(font.googleWeights)]
          .filter((w) => Number.isInteger(w) && w >= 100 && w <= 900)
          .sort((a, b) => a - b)
          .join(";") || "400;700"
      : "400;700";
  return `https://fonts.googleapis.com/css2?family=${family}:wght@${weights}&display=swap`;
}

const loadedFontFaces = new Set<string>();

/**
 * Dynamically loads either a Google Font (<link rel="stylesheet">) or a .woff2 font
 * via the browser FontFace API (avoiding raw CSS string injection into <style>),
 * deduplicating by font slug so switching themes never duplicates DOM nodes.
 */
export function useDynamicFont(font: FontConfig | null | undefined) {
  useEffect(() => {
    if (!font || !font.cssFamily || typeof document === "undefined") return;

    const safeFamily = sanitizeCssFamily(font.cssFamily);
    if (!safeFamily) return;

    const safeId = `postcard-font-${(font.slug || safeFamily).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

    if (font.source === "google") {
      if (!document.getElementById("postcard-google-fonts-preconnect")) {
        const preconnectApi = document.createElement("link");
        preconnectApi.id = "postcard-google-fonts-preconnect";
        preconnectApi.rel = "preconnect";
        preconnectApi.href = "https://fonts.googleapis.com";
        document.head.appendChild(preconnectApi);

        const preconnectStatic = document.createElement("link");
        preconnectStatic.id = "postcard-google-fonts-gstatic";
        preconnectStatic.rel = "preconnect";
        preconnectStatic.href = "https://fonts.gstatic.com";
        preconnectStatic.crossOrigin = "anonymous";
        document.head.appendChild(preconnectStatic);
      }

      const href = buildGoogleFontUrl({ ...font, cssFamily: safeFamily });
      let link = document.getElementById(safeId) as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement("link");
        link.id = safeId;
        link.rel = "stylesheet";
        document.head.appendChild(link);
      }
      if (link.href !== href) {
        link.href = href;
      }
      return;
    }

    if (font.source === "woff2" && font.fileUrl) {
      const safeUrl = sanitizeHttpFontUrl(font.fileUrl);
      if (!safeUrl) return;

      const cacheKey = `${safeFamily}::${safeUrl}`;
      if (typeof FontFace !== "undefined" && document.fonts) {
        if (loadedFontFaces.has(cacheKey)) return;
        loadedFontFaces.add(cacheKey);
        const face = new FontFace(safeFamily, `url("${safeUrl}") format("woff2")`, {
          display: "swap",
        });
        document.fonts.add(face);
        face.load().catch(() => {
          loadedFontFaces.delete(cacheKey);
        });
        return;
      }

      // Fallback for environments without FontFace (e.g. unit test DOMs):
      // both safeFamily and safeUrl are strictly allowlisted/validated above.
      let styleEl = document.getElementById(safeId) as HTMLStyleElement | null;
      if (!styleEl) {
        styleEl = document.createElement("style");
        styleEl.id = safeId;
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = `@font-face { font-family: "${safeFamily}"; src: url("${safeUrl}") format("woff2"); font-display: swap; }`;
    }
  }, [font]);
}
