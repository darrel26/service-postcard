"use client";

import { useEffect } from "react";
import type { FontConfig } from "./themes";

/**
 * Builds a Google Fonts CSS2 stylesheet URL for a given font config.
 */
export function buildGoogleFontUrl(font: FontConfig): string {
  const family = encodeURIComponent(font.cssFamily.trim()).replace(/%20/g, "+");
  const weights =
    font.googleWeights && font.googleWeights.length > 0
      ? [...new Set(font.googleWeights)].sort((a, b) => a - b).join(";")
      : "400;700";
  return `https://fonts.googleapis.com/css2?family=${family}:wght@${weights}&display=swap`;
}

/**
 * Dynamically loads either a Google Font (<link rel="stylesheet">) or an R2 .woff2 font (@font-face)
 * into document.head, deduplicating by font slug so switching themes never duplicates DOM nodes.
 */
export function useDynamicFont(font: FontConfig | null | undefined) {
  useEffect(() => {
    if (!font || !font.cssFamily || typeof document === "undefined") return;

    const safeId = `postcard-font-${font.slug || font.cssFamily.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

    if (font.source === "google") {
      const href = buildGoogleFontUrl(font);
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
      let styleEl = document.getElementById(safeId) as HTMLStyleElement | null;
      if (!styleEl) {
        styleEl = document.createElement("style");
        styleEl.id = safeId;
        document.head.appendChild(styleEl);
      }
      const escapedFamily = font.cssFamily.replace(/["\\]/g, "");
      const escapedUrl = font.fileUrl.replace(/["\\]/g, "");
      styleEl.textContent = `@font-face { font-family: "${escapedFamily}"; src: url("${escapedUrl}") format("woff2"); font-display: swap; }`;
    }
  }, [font]);
}
