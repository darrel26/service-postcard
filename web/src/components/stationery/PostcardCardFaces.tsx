"use client";

import type { PostcardContent } from "@/lib/api";
import {
  SURFACE_TOKENS,
  TYPOGRAPHY_TOKENS,
  type ThemeRecipe,
} from "@/lib/themes";
import { AccentSticker } from "./AccentSticker";

interface PostcardFaceProps {
  theme: ThemeRecipe;
  content: PostcardContent;
  photoUrl?: string;
}

export function PostcardFrontFace({
  theme,
  content,
  photoUrl,
}: PostcardFaceProps) {
  const surface = SURFACE_TOKENS[theme.surface];
  const typography = TYPOGRAPHY_TOKENS[theme.typography];

  const isPolaroid = theme.layout === "polaroid-drop";
  const isArch = theme.layout === "candlelight-arch";
  const isBotanical = theme.layout === "botanical-border";

  return (
    <div
      className="relative flex min-h-[380px] w-full flex-col justify-between overflow-hidden rounded-xl border p-6 sm:p-8 shadow-xl transition-colors duration-300"
      style={{
        backgroundColor: surface.cardBg,
        borderColor: surface.cardBorder,
        color: surface.textPrimary,
      }}
    >
      {isBotanical && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 rounded-lg border border-dashed opacity-45"
          style={{ borderColor: surface.accentColor }}
        />
      )}

      {/* Top row: accents */}
      <div className="relative z-10 flex items-start justify-between gap-3">
        <span
          className="text-[11px] uppercase tracking-[0.22em]"
          style={{ color: surface.textMuted }}
        >
          {content.eventDate || "Special Invitation"}
        </span>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {theme.accents.map((accentId) => (
            <AccentSticker
              key={accentId}
              accentId={accentId}
              motionMood={theme.motionMood}
            />
          ))}
        </div>
      </div>

      {/* Center visual / photo frame */}
      <div className="relative z-10 my-5 flex flex-1 flex-col items-center justify-center">
        {photoUrl ? (
          <div
            className={`w-full overflow-hidden border shadow-md ${
              isPolaroid
                ? "max-w-sm bg-white p-3 pb-8 text-[#29221d]"
                : isArch
                  ? "max-w-sm rounded-t-full rounded-b-lg"
                  : "max-w-md rounded-lg"
            }`}
            style={{ borderColor: surface.cardBorder }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photoUrl}
              alt={content.title || "Postcard photo"}
              className="h-48 w-full object-cover sm:h-56"
            />
            {isPolaroid && (
              <p className="mt-3 text-center font-serif text-sm italic opacity-80">
                {content.location || content.title}
              </p>
            )}
          </div>
        ) : (
          <div
            className={`flex w-full flex-col items-center justify-center border border-dashed px-6 py-10 text-center ${
              isArch ? "max-w-sm rounded-t-full rounded-b-lg" : "rounded-lg"
            }`}
            style={{ borderColor: surface.cardBorder }}
          >
            <h2
              className={`text-3xl sm:text-4xl leading-tight ${typography.headingClass}`}
              style={{ fontFamily: typography.fontFamily }}
            >
              {content.title || "Untitled Postcard"}
            </h2>
            {content.location && (
              <p
                className="mt-3 text-sm tracking-wide"
                style={{ color: surface.textMuted }}
              >
                {content.location}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Bottom caption */}
      <div className="relative z-10 flex items-end justify-between gap-4 border-t pt-4" style={{ borderColor: surface.cardBorder }}>
        <div>
          {photoUrl && (
            <h2
              className={`text-2xl leading-snug ${typography.headingClass}`}
              style={{ fontFamily: typography.fontFamily }}
            >
              {content.title || "Untitled Postcard"}
            </h2>
          )}
          <p className="text-xs uppercase tracking-[0.18em]" style={{ color: surface.textMuted }}>
            {content.senderName ? `From ${content.senderName}` : "With warmth"}
          </p>
        </div>
        <span
          className="text-[11px] uppercase tracking-[0.16em]"
          style={{ color: surface.accentColor }}
        >
          Front
        </span>
      </div>
    </div>
  );
}

export function PostcardBackFace({
  theme,
  content,
}: Omit<PostcardFaceProps, "photoUrl">) {
  const surface = SURFACE_TOKENS[theme.surface];
  const typography = TYPOGRAPHY_TOKENS[theme.typography];

  return (
    <div
      className="relative flex min-h-[380px] w-full flex-col justify-between overflow-hidden rounded-xl border p-6 sm:p-8 shadow-xl transition-colors duration-300"
      style={{
        backgroundColor: surface.cardBg,
        borderColor: surface.cardBorder,
        color: surface.textPrimary,
      }}
    >
      <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: surface.cardBorder }}>
        <span
          className="font-mono text-[11px] uppercase tracking-[0.24em]"
          style={{ color: surface.textMuted }}
        >
          Post Card · Correspondence
        </span>
        <span
          className="rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em]"
          style={{
            borderColor: surface.accentColor,
            color: surface.accentColor,
          }}
        >
          Air Mail
        </span>
      </div>

      <div className="my-5 grid flex-1 grid-cols-1 gap-6 sm:grid-cols-12">
        {/* Left: handwritten/styled message */}
        <div className="sm:col-span-7 flex flex-col justify-between sm:border-r sm:pr-6" style={{ borderColor: surface.cardBorder }}>
          <div>
            {content.recipientName && (
              <p
                className={`mb-2 text-sm ${typography.bodyClass}`}
                style={{ color: surface.textMuted }}
              >
                Dear {content.recipientName},
              </p>
            )}
            <p
              className={`whitespace-pre-wrap text-base sm:text-lg leading-relaxed ${typography.bodyClass}`}
              style={{ fontFamily: typography.fontFamily }}
            >
              {content.message || "Write your invitation note here..."}
            </p>
          </div>
          {content.senderName && (
            <p
              className={`mt-6 text-sm font-medium ${typography.headingClass}`}
              style={{ color: surface.accentColor }}
            >
              — {content.senderName}
            </p>
          )}
        </div>

        {/* Right: postal address lines & event details */}
        <div className="sm:col-span-5 flex flex-col justify-between space-y-4">
          <div className="flex justify-end">
            <div
              className="flex h-14 w-12 items-center justify-center border-2 border-dashed font-mono text-[9px] uppercase tracking-wider"
              style={{
                borderColor: surface.accentColor,
                color: surface.accentColor,
              }}
            >
              Stamp
            </div>
          </div>

          <div className="space-y-3 text-sm">
            <div className="border-b pb-1.5" style={{ borderColor: surface.cardBorder }}>
              <p className="text-[10px] uppercase tracking-[0.18em]" style={{ color: surface.textMuted }}>
                Event
              </p>
              <p className="font-medium">{content.title || "Untitled Event"}</p>
            </div>
            {content.eventDate && (
              <div className="border-b pb-1.5" style={{ borderColor: surface.cardBorder }}>
                <p className="text-[10px] uppercase tracking-[0.18em]" style={{ color: surface.textMuted }}>
                  When
                </p>
                <p>{content.eventDate}</p>
              </div>
            )}
            {content.location && (
              <div className="border-b pb-1.5" style={{ borderColor: surface.cardBorder }}>
                <p className="text-[10px] uppercase tracking-[0.18em]" style={{ color: surface.textMuted }}>
                  Where
                </p>
                <p>{content.location}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
