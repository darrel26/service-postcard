"use client";

import type { ReactNode } from "react";
import type { PostcardContent } from "@/lib/api";
import type { PostcardThemeSnapshot } from "@/lib/themes";
import { useDynamicFont } from "@/lib/font-loader";

interface PostcardFaceProps {
  theme: PostcardThemeSnapshot;
  content: PostcardContent;
  photoUrl?: string;
  overlay?: ReactNode;
  cornerHint?: string;
}

export function PostcardFrontFace({
  theme,
  content,
  photoUrl,
  overlay,
  cornerHint,
}: PostcardFaceProps) {
  useDynamicFont(theme.font);

  const { surface, layoutConfig, font, labels } = theme;
  const isPolaroid = layoutConfig.frameShape === "polaroid";
  const isArch = layoutConfig.frameShape === "arch";
  const isEditorial = layoutConfig.frameShape === "editorial";
  const isFullBleed = layoutConfig.photoPlacement === "full-bleed";
  const isSplit = layoutConfig.photoPlacement === "split";
  const fontFamily = `"${font.cssFamily}", Georgia, serif`;
  const textureUrl =
    layoutConfig.textureOverlayUrl || surface.cardTextureUrl || "";
  const textureOpacity = layoutConfig.textureOpacity ?? 0.12;

  return (
    <div
      className="relative flex h-full min-h-[400px] w-full flex-col justify-between overflow-hidden rounded-xl border p-6 sm:p-8 shadow-xl transition-colors duration-300"
      style={{
        backgroundColor: surface.cardBg,
        borderColor: surface.cardBorder,
        color: surface.textPrimary,
      }}
    >
      {/* Optional paper/pattern texture overlay */}
      {textureUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage: `url("${textureUrl}")`,
            opacity: textureOpacity,
          }}
        />
      )}

      {/* Data-driven inner border */}
      {layoutConfig.innerBorder === "dashed" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 rounded-lg border border-dashed opacity-40"
          style={{ borderColor: surface.accentColor }}
        />
      )}
      {layoutConfig.innerBorder === "double" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 rounded-lg border-4 border-double opacity-40"
          style={{ borderColor: surface.accentColor }}
        />
      )}
      {layoutConfig.innerBorder === "botanical" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 rounded-lg border border-dashed opacity-50"
          style={{ borderColor: surface.accentColor }}
        />
      )}

      {/* Top row: date & optional front badge */}
      <div className="relative z-10 flex items-start justify-between gap-3">
        <span
          className="text-[11px] uppercase tracking-[0.22em]"
          style={{ color: surface.textMuted }}
        >
          {content.eventDate || "Special Invitation"}
        </span>
        {labels.frontBadge && (
          <span
            className="rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.18em]"
            style={{
              borderColor: surface.accentColor,
              color: surface.accentColor,
            }}
          >
            {labels.frontBadge}
          </span>
        )}
      </div>

      {/* Center visual / photo frame */}
      <div
        className={`relative z-10 my-5 flex flex-1 ${
          isSplit && photoUrl
            ? "flex-col sm:flex-row items-center gap-5"
            : "flex-col items-center justify-center"
        }`}
      >
        {photoUrl ? (
          <>
            <div
              className={`overflow-hidden border shadow-md ${
                isFullBleed
                  ? "w-full rounded-lg"
                  : isPolaroid
                    ? "w-full max-w-sm bg-white p-3 pb-8 text-[#29221d]"
                    : isArch
                      ? "w-full max-w-sm rounded-t-full rounded-b-lg"
                      : isSplit
                        ? "w-full sm:w-1/2 rounded-lg"
                        : "w-full max-w-md rounded-lg"
              }`}
              style={{ borderColor: surface.cardBorder }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photoUrl}
                alt={content.title || "Postcard photo"}
                className={`${isFullBleed ? "h-60 sm:h-64" : "h-48 sm:h-56"} w-full object-cover`}
              />
              {isPolaroid && (
                <p
                  className="mt-3 text-center text-sm italic opacity-80"
                  style={{ fontFamily }}
                >
                  {content.location || content.title}
                </p>
              )}
            </div>
            {isSplit && (
              <div className="flex-1 text-left space-y-2">
                <h2
                  className={`text-2xl sm:text-3xl leading-tight ${isEditorial ? "font-semibold tracking-tight" : ""}`}
                  style={{ fontFamily }}
                >
                  {content.title || "Untitled Postcard"}
                </h2>
                {content.location && (
                  <p className="text-sm" style={{ color: surface.textMuted }}>
                    {content.location}
                  </p>
                )}
              </div>
            )}
          </>
        ) : (
          <div
            className={`flex w-full flex-col items-center justify-center border border-dashed px-6 py-10 text-center ${
              isArch
                ? "max-w-sm rounded-t-full rounded-b-lg"
                : isEditorial
                  ? "border-solid rounded-none"
                  : "rounded-lg"
            }`}
            style={{ borderColor: surface.cardBorder }}
          >
            <h2
              className={`text-3xl sm:text-4xl leading-tight ${isEditorial ? "font-semibold tracking-tight" : ""}`}
              style={{ fontFamily }}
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
      <div
        className="relative z-10 flex items-end justify-between gap-4 border-t pt-4"
        style={{ borderColor: surface.cardBorder }}
      >
        <div>
          {photoUrl && !isSplit && (
            <h2 className="text-2xl leading-snug" style={{ fontFamily }}>
              {content.title || "Untitled Postcard"}
            </h2>
          )}
          <p
            className="text-xs uppercase tracking-[0.18em]"
            style={{ color: surface.textMuted }}
          >
            {content.senderName ? `From ${content.senderName}` : "With warmth"}
          </p>
        </div>
        <span
          className="text-[11px] uppercase tracking-[0.16em]"
          style={{ color: surface.accentColor }}
        >
          {cornerHint || "Front"}
        </span>
      </div>

      {/* Sticker canvas / overlay layer */}
      {overlay}
    </div>
  );
}

export function PostcardBackFace({
  theme,
  content,
  overlay,
}: Omit<PostcardFaceProps, "photoUrl">) {
  useDynamicFont(theme.font);

  const { surface, layoutConfig, font, labels } = theme;
  const fontFamily = `"${font.cssFamily}", Georgia, serif`;
  const textureUrl =
    layoutConfig.textureOverlayUrl || surface.cardTextureUrl || "";
  const textureOpacity = layoutConfig.textureOpacity ?? 0.12;

  return (
    <div
      className="relative flex h-full min-h-[400px] w-full flex-col justify-between overflow-hidden rounded-xl border p-6 sm:p-8 shadow-xl transition-colors duration-300"
      style={{
        backgroundColor: surface.cardBg,
        borderColor: surface.cardBorder,
        color: surface.textPrimary,
      }}
    >
      {textureUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage: `url("${textureUrl}")`,
            opacity: textureOpacity,
          }}
        />
      )}

      <div
        className="relative z-10 flex items-center justify-between border-b pb-3"
        style={{ borderColor: surface.cardBorder }}
      >
        <span
          className="font-mono text-[11px] uppercase tracking-[0.24em]"
          style={{ color: surface.textMuted }}
        >
          {labels.correspondence || "POST CARD"}
        </span>
        <span
          className="rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em]"
          style={{
            borderColor: surface.accentColor,
            color: surface.accentColor,
          }}
        >
          {labels.airMail || "AIR MAIL"}
        </span>
      </div>

      <div className="relative z-10 my-5 grid flex-1 grid-cols-1 gap-6 sm:grid-cols-12">
        {/* Left: handwritten/styled message */}
        <div
          className="sm:col-span-7 min-w-0 flex flex-col justify-between sm:border-r sm:pr-6"
          style={{ borderColor: surface.cardBorder }}
        >
          <div>
            {content.recipientName && (
              <p
                className="mb-2 text-sm"
                style={{ color: surface.textMuted, fontFamily }}
              >
                Dear {content.recipientName},
              </p>
            )}
            <p
              className="break-words whitespace-pre-wrap text-base sm:text-lg leading-relaxed"
              style={{ fontFamily }}
            >
              {content.message || "Write your invitation note here..."}
            </p>
          </div>
          {content.senderName && (
            <p
              className="mt-6 text-sm font-medium"
              style={{ color: surface.accentColor, fontFamily }}
            >
              — {content.senderName}
            </p>
          )}
        </div>

        {/* Right: postal address lines & event details */}
        <div className="sm:col-span-5 flex flex-col justify-between space-y-4">
          <div className="flex justify-end">
            <div
              className="flex h-14 w-12 items-center justify-center border-2 border-dashed font-mono text-[9px] uppercase tracking-wider text-center px-1"
              style={{
                borderColor: surface.accentColor,
                color: surface.accentColor,
              }}
            >
              {labels.stampLabel || "STAMP"}
            </div>
          </div>

          <div className="space-y-3 text-sm">
            <div
              className="border-b pb-1.5"
              style={{ borderColor: surface.cardBorder }}
            >
              <p
                className="text-[10px] uppercase tracking-[0.18em]"
                style={{ color: surface.textMuted }}
              >
                Event
              </p>
              <p className="font-medium">{content.title || "Untitled Event"}</p>
            </div>
            {content.eventDate && (
              <div
                className="border-b pb-1.5"
                style={{ borderColor: surface.cardBorder }}
              >
                <p
                  className="text-[10px] uppercase tracking-[0.18em]"
                  style={{ color: surface.textMuted }}
                >
                  When
                </p>
                <p>{content.eventDate}</p>
              </div>
            )}
            {content.location && (
              <div
                className="border-b pb-1.5"
                style={{ borderColor: surface.cardBorder }}
              >
                <p
                  className="text-[10px] uppercase tracking-[0.18em]"
                  style={{ color: surface.textMuted }}
                >
                  Where
                </p>
                <p>{content.location}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sticker canvas / overlay layer */}
      {overlay}
    </div>
  );
}
