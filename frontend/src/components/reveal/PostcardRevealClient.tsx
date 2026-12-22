"use client";

import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import Link from "next/link";
import { Download, Pencil, RotateCcw, RotateCw, Send } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { LANDING_EASE } from "@/lib/motion-presets";
import {
  ApiError,
  submitRSVP,
  updateRSVP,
  type PostcardRecord,
  type RSVPStatus,
} from "@/lib/api";
import {
  getAccessibleInk,
  normalizeRevealScene,
  normalizeThemeSnapshot,
} from "@/lib/themes";
import { AmbientLayer } from "@/components/stationery/AmbientLayer";
import { TheatricalRevealScene } from "@/components/stationery/TheatricalRevealScene";
import { FlippablePostcard } from "@/components/stationery/FlippablePostcard";
import {
  PostcardBackFace,
  PostcardFrontFace,
} from "@/components/stationery/PostcardCardFaces";
import { PostmarkStamp } from "@/components/stationery/PostmarkStamp";
import { StickerCanvas } from "@/components/stationery/StickerCanvas";
import {
  ThemeAudioPlayer,
  type ThemeAudioHandle,
} from "@/components/stationery/ThemeAudioPlayer";

export function PostcardRevealClient({
  postcard,
}: {
  postcard: PostcardRecord;
}) {
  const snapshot = normalizeThemeSnapshot(postcard.theme);
  const revealScene = normalizeRevealScene(postcard.revealScene);
  const { surface, envelope } = snapshot;
  const accentInk = getAccessibleInk(surface.accentColor, "#ffffff", "#29221d");
  const deskInk = getAccessibleInk(surface.deskBg, "#fcf9f2", "#29221d");
  const isDarkCard =
    surface.isDark ??
    getAccessibleInk(surface.cardBg, "#ffffff", "#29221d") === "#ffffff";

  const prefersReduced = useReducedMotion();
  const audioRef = useRef<ThemeAudioHandle | null>(null);
  const revealedRegionRef = useRef<HTMLDivElement | null>(null);
  const [isUnsealed, setIsUnsealed] = useState(false);
  const [isFlipped, setIsFlipped] = useState(false);
  const [statusAnnouncement, setStatusAnnouncement] = useState("");
  const [downloadingVideo, setDownloadingVideo] = useState(false);
  const saveVideoUrl =
    postcard.livingPhotoMode === "video"
      ? postcard.videoDownloadUrl || postcard.videoUrl || ""
      : "";
  const saveVideoFilename = `living-photo-${postcard.slug}.mp4`;

  async function handleSaveVideo(e: MouseEvent<HTMLAnchorElement>) {
    if (!saveVideoUrl || downloadingVideo) return;
    e.preventDefault();
    setDownloadingVideo(true);
    try {
      const response = await fetch(saveVideoUrl);
      if (!response.ok) throw new Error("download failed");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = saveVideoFilename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      window.open(saveVideoUrl, "_blank", "noopener,noreferrer");
    } finally {
      setDownloadingVideo(false);
    }
  }

  useEffect(() => {
    if (!isUnsealed) return;
    if (revealedRegionRef.current) {
      revealedRegionRef.current.focus({ preventScroll: true });
      return;
    }
    const timer = window.setTimeout(() => {
      revealedRegionRef.current?.focus({ preventScroll: true });
    }, 240);
    return () => window.clearTimeout(timer);
  }, [isUnsealed]);

  const [guestName, setGuestName] = useState(
    postcard.mode === "personal" ? postcard.content.recipientName || "" : ""
  );
  const [status, setStatus] = useState<RSVPStatus>("going");
  const [note, setNote] = useState("");
  const [rsvpId, setRsvpId] = useState<string | null>(null);
  const [rsvpEditToken, setRsvpEditToken] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rsvpStorageKey = `postcard-rsvp:${postcard.slug}`;

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(rsvpStorageKey);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        rsvpId?: string;
        editToken?: string;
        guestName?: string;
        status?: RSVPStatus;
        note?: string;
      };
      if (saved && typeof saved === "object" && saved.guestName) {
        if (typeof saved.rsvpId === "string" && saved.rsvpId) {
          setRsvpId(saved.rsvpId);
        }
        if (typeof saved.editToken === "string" && saved.editToken) {
          setRsvpEditToken(saved.editToken);
        }
        setGuestName(saved.guestName);
        if (
          saved.status === "going" ||
          saved.status === "maybe" ||
          saved.status === "declined"
        ) {
          setStatus(saved.status);
        }
        if (typeof saved.note === "string") {
          setNote(saved.note);
        }
        setSubmitted(true);
      }
    } catch {
      // Ignore unavailable or malformed sessionStorage
    }
  }, [rsvpStorageKey]);

  const statusLabel =
    postcard.mode === "personal"
      ? status === "going"
        ? "Accepted"
        : "Declined"
      : status === "going"
        ? "Going"
        : status === "maybe"
          ? "Maybe"
          : "Declined";

  function handleUnsealStart() {
    // Start or pre-unlock host audio synchronously inside the wax-seal tap gesture.
    if (revealScene?.sfxAudioUrl && !prefersReduced) {
      audioRef.current?.prepareFromGesture();
    } else {
      audioRef.current?.playFromGesture();
    }
  }

  function handleRevealComplete() {
    setIsUnsealed(true);
    setStatusAnnouncement("Envelope opened. Showing front of postcard.");
    if (revealScene?.sfxAudioUrl && !prefersReduced) {
      audioRef.current?.fadeInFromPrepared();
    }
  }

  function handleFlip(nextFlipped: boolean) {
    setIsFlipped(nextFlipped);
    setStatusAnnouncement(
      nextFlipped ? "Showing back of postcard." : "Showing front of postcard."
    );
  }

  function handleReplayReveal() {
    setIsFlipped(false);
    setIsUnsealed(false);
    setStatusAnnouncement("Envelope re-sealed. Tap the wax seal to replay reveal.");
  }

  async function handleSubmitRSVP(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!guestName.trim()) {
      setError("Please enter your name.");
      return;
    }
    setSubmitting(true);
    try {
      const trimmedName = guestName.trim();
      const trimmedNote = note.trim();
      let savedId = rsvpId;
      let savedEditToken = rsvpEditToken;

      if (savedId && savedEditToken) {
        await updateRSVP(postcard.slug, savedId, savedEditToken, {
          guestName: trimmedName,
          status,
          note: trimmedNote || undefined,
        });
      } else {
        const created = await submitRSVP(postcard.slug, {
          guestName: trimmedName,
          status,
          note: trimmedNote || undefined,
        });
        savedId = created.id;
        savedEditToken = created.editToken ?? null;
        setRsvpId(savedId);
        setRsvpEditToken(savedEditToken);
      }

      try {
        window.sessionStorage.setItem(
          rsvpStorageKey,
          JSON.stringify({
            rsvpId: savedId,
            editToken: savedEditToken,
            guestName: trimmedName,
            status,
            note: trimmedNote,
          })
        );
      } catch {
        // Ignore storage errors
      }
      setSubmitted(true);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not send your reply right now."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main
      className={`relative min-h-dvh overflow-x-clip pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] transition-colors duration-300 ${
        isUnsealed
          ? "pt-[max(1.25rem,env(safe-area-inset-top))] sm:pt-14"
          : "flex flex-col justify-center pt-[max(2rem,env(safe-area-inset-top))] sm:pt-20"
      }`}
      style={{
        backgroundColor: surface.deskBg,
        backgroundImage: surface.deskTextureUrl
          ? `url("${surface.deskTextureUrl}")`
          : undefined,
        backgroundSize: "cover",
        color: deskInk,
      }}
    >
      <h1 className="sr-only">
        {postcard.content.title || "Postcard Invitation"}
      </h1>
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {statusAnnouncement}
      </div>
      <div className="pointer-events-none fixed inset-0 z-[5]">
        <AmbientLayer effect={snapshot.ambientEffect} boosted={isUnsealed} />
      </div>

      {/* Preload Living Photo video while the envelope is still sealed (unless reduced motion) */}
      {!isUnsealed &&
        !prefersReduced &&
        postcard.livingPhotoMode === "video" &&
        postcard.videoUrl && (
          <video
            src={postcard.videoUrl}
            preload="auto"
            muted
            playsInline
            aria-hidden="true"
            className="hidden"
          />
        )}

      <div className="relative mx-auto w-full max-w-2xl space-y-6 sm:space-y-8">
        <TheatricalRevealScene
          revealScene={revealScene}
          envelope={envelope}
          motionMood={snapshot.motionMood}
          themeWorldSlug={snapshot.themeWorldSlug}
          accentColor={surface.accentColor}
          cardBg={surface.cardBg}
          ambientEffect={snapshot.ambientEffect}
          isDark={isDarkCard}
          senderLabel={postcard.content.senderName}
          recipientLabel={postcard.content.recipientName}
          isUnsealed={isUnsealed}
          onUnsealStart={handleUnsealStart}
          onRevealComplete={handleRevealComplete}
        >
          <div
            ref={revealedRegionRef}
            role="region"
            aria-label="Opened postcard"
            tabIndex={-1}
            className="space-y-4 outline-none"
          >
            <div
              onClick={(e) => {
                if (
                  (e.target as HTMLElement | null)?.closest(
                    "[data-living-photo-mode]"
                  )
                ) {
                  return;
                }
                if (!isFlipped && !window.getSelection()?.toString()) {
                  handleFlip(true);
                }
              }}
              className={isFlipped ? "rounded-xl" : "cursor-pointer rounded-xl"}
            >
              <FlippablePostcard
                isFlipped={isFlipped}
                motionMood={snapshot.motionMood}
                front={
                  <PostcardFrontFace
                    theme={snapshot}
                    content={postcard.content}
                    photoUrl={postcard.photoUrl}
                    livingPhotoMode={postcard.livingPhotoMode}
                    videoUrl={postcard.videoUrl}
                    isLivingPhotoActive={isUnsealed && !isFlipped}
                    cornerHint="Tap to read back →"
                    overlay={
                      <StickerCanvas
                        face="front"
                        stickers={snapshot.placedStickers}
                        motionMood={snapshot.motionMood}
                      />
                    }
                  />
                }
                back={
                  <PostcardBackFace
                    theme={snapshot}
                    content={postcard.content}
                    overlay={
                      <StickerCanvas
                        face="back"
                        stickers={snapshot.placedStickers}
                        motionMood={snapshot.motionMood}
                      />
                    }
                  />
                }
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => handleFlip(!isFlipped)}
                className="inline-flex min-h-11 lg:min-h-0 touch-manipulation items-center gap-2 rounded-full bg-white/95 px-5 py-2.5 text-xs font-medium text-[#29221d] shadow-md transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{ outlineColor: surface.accentColor }}
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                {isFlipped ? "Show Front" : "Flip to Read Back"}
              </button>
              {revealScene && (
                <button
                  type="button"
                  onClick={handleReplayReveal}
                  className="inline-flex min-h-11 lg:min-h-0 touch-manipulation items-center gap-2 rounded-full border bg-white/90 px-4 py-2.5 text-xs font-medium text-[#29221d] shadow-md transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{
                    borderColor: surface.cardBorder,
                    outlineColor: surface.accentColor,
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Replay
                </button>
              )}
              {saveVideoUrl && (
                <a
                  href={saveVideoUrl}
                  download={saveVideoFilename}
                  onClick={handleSaveVideo}
                  className="inline-flex min-h-11 lg:min-h-0 touch-manipulation items-center gap-2 rounded-full border bg-white/90 px-4 py-2.5 text-xs font-medium text-[#29221d] shadow-md transition-transform hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{
                    borderColor: surface.cardBorder,
                    outlineColor: surface.accentColor,
                  }}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {downloadingVideo ? "Saving..." : "Save video"}
                </a>
              )}
            </div>
          </div>
        </TheatricalRevealScene>

        {/* Theme Audio Player (R2 wax-seal audio control or validated Spotify compact embed) */}
        <motion.div
          initial={false}
          animate={
            isUnsealed
              ? { opacity: 1, y: 0 }
              : { opacity: 0, y: prefersReduced ? 0 : 12 }
          }
          transition={
            prefersReduced
              ? { duration: 0.2 }
              : { duration: 0.42, delay: isUnsealed ? 0.52 : 0, ease: LANDING_EASE }
          }
          className={`relative z-20 ${!isUnsealed ? "!mt-0" : ""}`}
        >
          <ThemeAudioPlayer
            ref={audioRef}
            audio={snapshot.audio}
            accentColor={surface.accentColor}
            visible={isUnsealed}
          />
        </motion.div>

        {isUnsealed && (
          <motion.section
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              prefersReduced
                ? { duration: 0.2 }
                : { duration: 0.46, delay: 0.64, ease: LANDING_EASE }
            }
            aria-label="Invitation Response"
            className="relative z-20 mx-auto max-w-xl rounded-2xl border p-4 sm:p-6 shadow-md"
            style={{
              backgroundColor: surface.cardBg,
              borderColor: surface.cardBorder,
              color: surface.textPrimary,
            }}
          >
            {submitted ? (
              <div
                role="status"
                aria-live="polite"
                className="flex flex-col items-center py-4 text-center space-y-3"
              >
                <PostmarkStamp
                  label="POSTMARKED"
                  sublabel={statusLabel}
                  color={surface.accentColor}
                />
                <h2 className="font-serif text-xl text-balance">
                  {postcard.mode === "personal"
                    ? "Your reply has been sent!"
                    : "Your RSVP is recorded!"}
                </h2>
                <p className="text-sm text-pretty" style={{ color: surface.textMuted }}>
                  Thank you, {guestName}. You replied{" "}
                  <strong style={{ color: surface.textPrimary }}>
                    {statusLabel}
                  </strong>
                  .{" "}
                  {postcard.content.senderName
                    ? `${postcard.content.senderName} will see your response.`
                    : "The host will see your response."}
                </p>
                {note.trim() && (
                  <p
                    className="max-w-md rounded-xl border px-3.5 py-2 text-xs italic"
                    style={{
                      borderColor: surface.cardBorder,
                      color: surface.textMuted,
                    }}
                  >
                    &ldquo;{note.trim()}&rdquo;
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setError(null);
                  }}
                  className="inline-flex min-h-11 lg:min-h-0 items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-medium transition-opacity hover:opacity-80 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{
                    borderColor: surface.cardBorder,
                    color: surface.textPrimary,
                    outlineColor: surface.accentColor,
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Update response
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitRSVP} className="space-y-4">
                <div>
                  <p
                    className="text-[11px] uppercase tracking-[0.2em]"
                    style={{ color: surface.textMuted }}
                  >
                    {postcard.mode === "personal"
                      ? "Personal Reply"
                      : "Group RSVP"}
                  </p>
                  <h2 className="mt-0.5 font-serif text-xl text-balance">
                    {postcard.mode === "personal"
                      ? "Will you join?"
                      : "Let the host know you're coming"}
                  </h2>
                </div>

                {/* Status buttons */}
                <div
                  className={`grid gap-2 ${
                    postcard.mode === "personal" ? "grid-cols-2" : "grid-cols-3"
                  }`}
                >
                  {(postcard.mode === "personal"
                    ? ([
                        { id: "going", label: "Accept" },
                        { id: "declined", label: "Decline" },
                      ] as const)
                    : ([
                        { id: "going", label: "Going" },
                        { id: "maybe", label: "Maybe" },
                        { id: "declined", label: "Declined" },
                      ] as const)
                  ).map((opt) => {
                    const active = status === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setStatus(opt.id)}
                        className="min-h-11 touch-manipulation rounded-xl border px-2 sm:px-3 py-2.5 text-sm font-medium transition-all active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2"
                        style={{
                          backgroundColor: active
                            ? surface.accentColor
                            : "transparent",
                          borderColor: active
                            ? surface.accentColor
                            : surface.cardBorder,
                          color: active ? accentInk : surface.textPrimary,
                          outlineColor: surface.accentColor,
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <label className="block text-xs">
                  <span style={{ color: surface.textMuted }}>Your Name *</span>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Your name"
                    className="mt-1 w-full rounded-lg border px-3 py-2 text-base sm:text-sm bg-transparent placeholder:text-current placeholder:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2"
                    style={{
                      borderColor: surface.cardBorder,
                      outlineColor: surface.accentColor,
                    }}
                  />
                </label>

                <label className="block text-xs">
                  <span style={{ color: surface.textMuted }}>
                    Optional Note
                  </span>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Add a short note for the host..."
                    className="mt-1 w-full rounded-lg border px-3 py-2 text-base sm:text-sm bg-transparent placeholder:text-current placeholder:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2"
                    style={{
                      borderColor: surface.cardBorder,
                      outlineColor: surface.accentColor,
                    }}
                  />
                </label>

                {error && (
                  <p
                    role="alert"
                    className={`rounded-lg border px-3 py-2 text-xs ${
                      isDarkCard
                        ? "border-rose-400/40 bg-rose-950/60 text-rose-200"
                        : "border-rose-200 bg-rose-50 text-[#be123c]"
                    }`}
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex min-h-11 w-full touch-manipulation items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-medium shadow-xs transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{
                    backgroundColor: surface.accentColor,
                    color: accentInk,
                    outlineColor: surface.accentColor,
                  }}
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {submitting ? "Sending..." : "Send Response"}
                </button>
              </form>
            )}
          </motion.section>
        )}

        <footer className="relative z-20 pt-4 text-center">
          <Link
            href="/create"
            className={`inline-flex min-h-11 items-center rounded-full px-4 text-xs underline underline-offset-4 opacity-90 transition-opacity hover:opacity-100 ${
              revealScene && isUnsealed
                ? isDarkCard
                  ? "bg-black/45 backdrop-blur-xs"
                  : "bg-white/70 backdrop-blur-xs"
                : ""
            }`}
            style={{ color: deskInk }}
          >
            Create your own digital postcard →
          </Link>
        </footer>
      </div>
    </main>
  );
}
