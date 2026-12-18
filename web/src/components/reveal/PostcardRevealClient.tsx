"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { CheckCircle2, RotateCw, Send } from "lucide-react";
import {
  ApiError,
  submitRSVP,
  type PostcardRecord,
  type RSVPStatus,
} from "@/lib/api";
import { normalizeThemeSnapshot } from "@/lib/themes";
import { AmbientLayer } from "@/components/stationery/AmbientLayer";
import { EnvelopeScene } from "@/components/stationery/EnvelopeScene";
import { FlippablePostcard } from "@/components/stationery/FlippablePostcard";
import {
  PostcardBackFace,
  PostcardFrontFace,
} from "@/components/stationery/PostcardCardFaces";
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
  const { surface, envelope } = snapshot;

  const audioRef = useRef<ThemeAudioHandle | null>(null);
  const [isUnsealed, setIsUnsealed] = useState(false);
  const [isFlipped, setIsFlipped] = useState(false);

  const [guestName, setGuestName] = useState(
    postcard.mode === "personal" ? postcard.content.recipientName || "" : ""
  );
  const [status, setStatus] = useState<RSVPStatus>("going");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleUnseal() {
    setIsUnsealed(true);
    // Start uploaded R2 audio synchronously inside the wax-seal tap gesture.
    audioRef.current?.playFromGesture();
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
      await submitRSVP(postcard.slug, {
        guestName: guestName.trim(),
        status,
        note: note.trim() || undefined,
      });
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
      className="relative min-h-screen px-4 py-12 sm:px-6 transition-colors duration-300"
      style={{
        backgroundColor: surface.deskBg,
        backgroundImage: surface.deskTextureUrl
          ? `url("${surface.deskTextureUrl}")`
          : undefined,
        backgroundSize: "cover",
        color: surface.textPrimary,
      }}
    >
      <AmbientLayer effect={snapshot.ambientEffect} />

      <div className="relative z-10 mx-auto max-w-2xl space-y-8">
        <EnvelopeScene
          envelope={envelope}
          motionMood={snapshot.motionMood}
          senderLabel={postcard.content.senderName}
          recipientLabel={postcard.content.recipientName}
          isUnsealed={isUnsealed}
          onUnseal={handleUnseal}
        >
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setIsFlipped((f) => !f)}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-4 py-2 text-xs font-medium text-[#29221d] shadow-md transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                <RotateCw className="h-3.5 w-3.5" />
                {isFlipped ? "Flip to Front" : "Flip to Read Back"}
              </button>
            </div>

            <FlippablePostcard
              isFlipped={isFlipped}
              motionMood={snapshot.motionMood}
              front={
                <PostcardFrontFace
                  theme={snapshot}
                  content={postcard.content}
                  photoUrl={postcard.photoUrl}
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
        </EnvelopeScene>

        {/* Theme Audio Player (R2 wax-seal audio control or validated Spotify compact embed) */}
        <ThemeAudioPlayer
          ref={audioRef}
          audio={snapshot.audio}
          accentColor={surface.accentColor}
        />

        {isUnsealed && (
          <section
            aria-label="Invitation Response"
            className="mx-auto max-w-xl rounded-2xl border p-6 shadow-md"
            style={{
              backgroundColor: surface.cardBg,
              borderColor: surface.cardBorder,
              color: surface.textPrimary,
            }}
          >
            {submitted ? (
              <div className="flex flex-col items-center py-4 text-center space-y-2">
                <CheckCircle2
                  className="h-9 w-9"
                  style={{ color: surface.accentColor }}
                />
                <h2 className="font-serif text-xl">
                  {postcard.mode === "personal"
                    ? "Your reply has been sent!"
                    : "Your RSVP is recorded!"}
                </h2>
                <p className="text-sm" style={{ color: surface.textMuted }}>
                  Thank you, {guestName}.{" "}
                  {postcard.content.senderName
                    ? `${postcard.content.senderName} will see your response.`
                    : "The host will see your response."}
                </p>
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
                  <h2 className="mt-0.5 font-serif text-xl">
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
                        onClick={() => setStatus(opt.id)}
                        className="rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors"
                        style={{
                          backgroundColor: active
                            ? surface.accentColor
                            : "transparent",
                          borderColor: active
                            ? surface.accentColor
                            : surface.cardBorder,
                          color: active ? "#ffffff" : surface.textPrimary,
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
                    className="mt-1 w-full rounded-lg border px-3 py-2 text-sm bg-transparent"
                    style={{ borderColor: surface.cardBorder }}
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
                    className="mt-1 w-full rounded-lg border px-3 py-2 text-sm bg-transparent"
                    style={{ borderColor: surface.cardBorder }}
                  />
                </label>

                {error && (
                  <p role="alert" className="text-xs text-red-600">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-medium text-white shadow-xs transition-opacity hover:opacity-90 disabled:opacity-50"
                  style={{ backgroundColor: surface.accentColor }}
                >
                  <Send className="h-4 w-4" />
                  {submitting ? "Sending..." : "Send Response"}
                </button>
              </form>
            )}
          </section>
        )}

        <footer className="pt-4 text-center">
          <Link
            href="/create"
            className="text-xs underline underline-offset-4 opacity-70 hover:opacity-100"
          >
            Create your own digital postcard →
          </Link>
        </footer>
      </div>
    </main>
  );
}
