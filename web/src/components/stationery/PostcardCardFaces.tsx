"use client";

import type { ReactNode } from "react";
import type { LivingPhotoMode, PostcardContent } from "@/lib/api";
import type { PostcardThemeSnapshot } from "@/lib/themes";
import { useDynamicFont } from "@/lib/font-loader";
import { LivingPhotoFrame } from "./LivingPhotoFrame";

interface PostcardFaceProps {
  theme: PostcardThemeSnapshot;
  content: PostcardContent;
  photoUrl?: string;
  livingPhotoMode?: LivingPhotoMode;
  videoUrl?: string;
  isLivingPhotoActive?: boolean;
  isPreview?: boolean;
  overlay?: ReactNode;
  cornerHint?: string;
}

export function PostcardFrontFace({
  theme,
  content,
  photoUrl,
  livingPhotoMode,
  videoUrl,
  isLivingPhotoActive = true,
  isPreview = false,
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
  const title = content.title?.trim();
  const eventDate = content.eventDate?.trim();
  const location = content.location?.trim();
  const senderName = content.senderName?.trim();
  const hasVisualMedia = Boolean(
    photoUrl || (livingPhotoMode === "video" && videoUrl)
  );

  return (
    <div
      className="@container relative flex h-full min-h-[320px] @[480px]:min-h-[400px] w-full flex-col justify-between overflow-hidden rounded-xl border p-4 @[480px]:p-8 shadow-xl transition-colors duration-300"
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
          className="pointer-events-none absolute inset-2 @[480px]:inset-3 rounded-lg border border-dashed opacity-40"
          style={{ borderColor: surface.accentColor }}
        />
      )}
      {layoutConfig.innerBorder === "double" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2 @[480px]:inset-3 rounded-lg border-4 border-double opacity-40"
          style={{ borderColor: surface.accentColor }}
        />
      )}
      {layoutConfig.innerBorder === "botanical" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2 @[480px]:inset-3 rounded-lg border border-dashed opacity-50"
          style={{ borderColor: surface.accentColor }}
        />
      )}

      {/* Top row: date & optional front badge */}
      <div className="relative z-10 flex items-start justify-between gap-3">
        <span
          className="min-w-0 break-words text-[11px] uppercase tracking-[0.22em]"
          style={{ color: surface.textMuted }}
        >
          {eventDate || "Special Invitation"}
        </span>
        {labels.frontBadge && (
          <span
            className="shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.18em]"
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
        className={`relative z-10 my-3.5 @[480px]:my-5 flex min-w-0 flex-1 ${
          isSplit && hasVisualMedia
            ? "flex-col @[480px]:flex-row items-center gap-4 @[480px]:gap-5"
            : "flex-col items-center justify-center"
        }`}
      >
        {hasVisualMedia ? (
          <>
            <div
              className={`min-w-0 overflow-hidden border shadow-md ${
                isFullBleed
                  ? "-mx-4 w-[calc(100%+2rem)] @[480px]:-mx-8 @[480px]:w-[calc(100%+4rem)] border-x-0 rounded-none"
                  : isPolaroid
                    ? "w-full max-w-sm bg-white p-2.5 pb-6 @[480px]:p-3 @[480px]:pb-7 text-[#29221d]"
                    : isArch
                      ? "w-full max-w-sm rounded-t-full rounded-b-lg"
                      : isSplit
                        ? "w-full @[480px]:w-1/2 rounded-lg"
                        : "w-full max-w-md rounded-lg"
              }`}
              style={{ borderColor: surface.cardBorder }}
            >
              <LivingPhotoFrame
                photoUrl={photoUrl}
                alt={title || "Postcard photo"}
                className={
                  isFullBleed
                    ? "aspect-[16/10] max-h-[340px]"
                    : isArch
                      ? "aspect-[4/5] max-h-[340px]"
                      : "aspect-[4/3] max-h-[320px]"
                }
                livingPhotoMode={livingPhotoMode}
                videoUrl={videoUrl}
                isActive={isLivingPhotoActive}
                accentColor={surface.accentColor}
              />
              {isPolaroid && (location || title) && (
                <p
                  className="mt-2.5 @[480px]:mt-3 min-w-0 break-words text-center text-sm italic opacity-80"
                  style={{ fontFamily }}
                >
                  {location || title}
                </p>
              )}
            </div>
            {isSplit && (
              <div className="min-w-0 flex-1 text-center @[480px]:text-left space-y-1.5 @[480px]:space-y-2">
                {(title || isPreview) && (
                  <h2
                    className={`min-w-0 break-words text-2xl @[480px]:text-3xl leading-tight ${isEditorial ? "font-semibold tracking-tight" : ""}`}
                    style={{ fontFamily }}
                  >
                    {title || "Untitled Postcard"}
                  </h2>
                )}
                {location && (
                  <p
                    className="min-w-0 break-words text-sm"
                    style={{ color: surface.textMuted }}
                  >
                    {location}
                  </p>
                )}
              </div>
            )}
          </>
        ) : (
          <div
            className={`flex min-w-0 w-full flex-col items-center justify-center border border-dashed text-center ${
              isArch
                ? "max-w-sm rounded-t-full rounded-b-lg px-6 pt-10 pb-8 @[480px]:px-8 @[480px]:pt-14 @[480px]:pb-10"
                : isEditorial
                  ? "border-solid rounded-none px-5 py-9 @[480px]:px-6 @[480px]:py-12"
                  : "rounded-lg px-5 py-9 @[480px]:px-6 @[480px]:py-12"
            }`}
            style={{ borderColor: surface.cardBorder }}
          >
            <h2
              className={`min-w-0 max-w-full break-words text-2xl @[480px]:text-4xl leading-tight ${isEditorial ? "font-semibold tracking-tight" : ""}`}
              style={{ fontFamily }}
            >
              {title || (isPreview ? "Untitled Postcard" : "A Postcard For You")}
            </h2>
            {location && (
              <p
                className="mt-2.5 @[480px]:mt-3 min-w-0 max-w-full break-words text-sm tracking-wide"
                style={{ color: surface.textMuted }}
              >
                {location}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Bottom caption */}
      <div
        className="relative z-10 flex items-end justify-between gap-2.5 @[480px]:gap-4 border-t pt-3 @[480px]:pt-4"
        style={{ borderColor: surface.cardBorder }}
      >
        <div className="min-w-0 flex-1">
          {hasVisualMedia && !isSplit && (title || isPreview) && (
            <h2
              className="min-w-0 break-words text-xl @[480px]:text-2xl leading-snug"
              style={{ fontFamily }}
            >
              {title || "Untitled Postcard"}
            </h2>
          )}
          <p
            className="min-w-0 break-words text-xs uppercase tracking-[0.18em]"
            style={{ color: surface.textMuted }}
          >
            {senderName ? `From ${senderName}` : "With warmth"}
          </p>
        </div>
        <span
          className="shrink-0 text-[11px] uppercase tracking-[0.14em] @[480px]:tracking-[0.16em]"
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
  isPreview = false,
  overlay,
}: Omit<PostcardFaceProps, "photoUrl">) {
  useDynamicFont(theme.font);

  const { surface, layoutConfig, font, labels } = theme;
  const fontFamily = `"${font.cssFamily}", Georgia, serif`;
  const textureUrl =
    layoutConfig.textureOverlayUrl || surface.cardTextureUrl || "";
  const textureOpacity = layoutConfig.textureOpacity ?? 0.12;
  const title = content.title?.trim();
  const hasMessage = Boolean(content.message?.trim());
  const recipientName = content.recipientName?.trim();
  const senderName = content.senderName?.trim();
  const eventDate = content.eventDate?.trim();
  const location = content.location?.trim();

  return (
    <div
      className="@container relative flex h-full min-h-[340px] @[480px]:min-h-[400px] w-full flex-col justify-between overflow-hidden rounded-xl border p-5 @[480px]:p-8 shadow-xl transition-colors duration-300"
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
        className="relative z-10 flex items-center justify-between gap-2 border-b pb-3"
        style={{ borderColor: surface.cardBorder }}
      >
        <span
          className="min-w-0 break-words font-mono text-[11px] uppercase tracking-[0.24em]"
          style={{ color: surface.textMuted }}
        >
          {labels.correspondence || "POST CARD"}
        </span>
        <span
          className="shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em]"
          style={{
            borderColor: surface.accentColor,
            color: surface.accentColor,
          }}
        >
          {labels.airMail || "AIR MAIL"}
        </span>
      </div>

      <div className="relative z-10 my-3.5 @[480px]:my-5 grid min-w-0 flex-1 grid-cols-1 gap-4 @[480px]:grid-cols-12 @[480px]:gap-6">
        {/* Left: handwritten/styled message */}
        <div
          className="@[480px]:col-span-7 min-w-0 break-words flex flex-col justify-between border-b pb-3.5 @[480px]:border-b-0 @[480px]:border-r @[480px]:pb-0 @[480px]:pr-6"
          style={{ borderColor: surface.cardBorder }}
        >
          <div className="min-w-0">
            {recipientName && (
              <p
                className="mb-2 min-w-0 break-words text-sm"
                style={{ color: surface.textMuted, fontFamily }}
              >
                Dear {recipientName},
              </p>
            )}
            {(hasMessage || isPreview) && (
              <div className="min-w-0 @[480px]:max-h-[250px] @[480px]:overflow-y-auto @[480px]:pr-1">
                <p
                  className="min-w-0 break-words whitespace-pre-wrap text-base @[480px]:text-lg leading-relaxed"
                  style={{ fontFamily }}
                >
                  {hasMessage
                    ? content.message
                    : "Write your invitation note here..."}
                </p>
              </div>
            )}
          </div>
          {senderName && (
            <p
              className="mt-4 min-w-0 break-words text-sm font-medium"
              style={{ color: surface.accentColor, fontFamily }}
            >
              — {senderName}
            </p>
          )}
        </div>

        {/* Right: postal address lines & event details */}
        <div className="@[480px]:col-span-5 min-w-0 break-words flex flex-col justify-between gap-4" style={{ borderColor: surface.cardBorder }}>
          <div className="flex flex-1 flex-row items-start justify-between gap-4 @[480px]:flex-col @[480px]:items-stretch">
            <div className="order-1 @[480px]:order-2 min-w-0 flex-1 space-y-3 text-sm">
              {title || isPreview ? (
                <div
                  className="min-w-0 border-b pb-1.5"
                  style={{ borderColor: surface.cardBorder }}
                >
                  <p
                    className="text-[10px] uppercase tracking-[0.18em]"
                    style={{ color: surface.textMuted }}
                  >
                    Event
                  </p>
                  <p className="min-w-0 break-words font-medium">
                    {title || "Untitled Event"}
                  </p>
                </div>
              ) : (
                <div
                  aria-hidden="true"
                  className="h-6 border-b opacity-50"
                  style={{ borderColor: surface.cardBorder }}
                />
              )}
              {eventDate ? (
                <div
                  className="min-w-0 border-b pb-1.5"
                  style={{ borderColor: surface.cardBorder }}
                >
                  <p
                    className="text-[10px] uppercase tracking-[0.18em]"
                    style={{ color: surface.textMuted }}
                  >
                    When
                  </p>
                  <p className="min-w-0 break-words">{eventDate}</p>
                </div>
              ) : (
                <div
                  aria-hidden="true"
                  className="h-6 border-b opacity-50"
                  style={{ borderColor: surface.cardBorder }}
                />
              )}
              {location ? (
                <div
                  className="min-w-0 border-b pb-1.5"
                  style={{ borderColor: surface.cardBorder }}
                >
                  <p
                    className="text-[10px] uppercase tracking-[0.18em]"
                    style={{ color: surface.textMuted }}
                  >
                    Where
                  </p>
                  <p className="min-w-0 break-words">{location}</p>
                </div>
              ) : (
                <div
                  aria-hidden="true"
                  className="h-6 border-b opacity-50"
                  style={{ borderColor: surface.cardBorder }}
                />
              )}
            </div>

            <div className="order-2 @[480px]:order-1 flex shrink-0 items-center justify-end gap-2">
              <svg
                viewBox="0 0 36 22"
                fill="none"
                aria-hidden="true"
                className="hidden @[480px]:block h-5 w-9 opacity-35"
                style={{ color: surface.accentColor }}
              >
                <path
                  d="M1 4 Q6 1 11 4 T21 4 T31 4 T35 4"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
                <path
                  d="M1 11 Q6 8 11 11 T21 11 T31 11 T35 11"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
                <path
                  d="M1 18 Q6 15 11 18 T21 18 T31 18 T35 18"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
              </svg>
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
          </div>
        </div>
      </div>

      {/* Sticker canvas / overlay layer */}
      {overlay}
    </div>
  );
}
