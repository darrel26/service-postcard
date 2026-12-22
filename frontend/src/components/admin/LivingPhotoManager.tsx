"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  Film,
  Loader2,
  Search,
  Sparkles,
  Upload,
} from "lucide-react";
import { useAppAuth } from "@/components/AppAuthContext";
import {
  adminGetPostcard,
  adminUpdatePostcardLivingPhoto,
  adminUploadVideo,
  ApiError,
  type LivingPhotoMode,
  type PostcardRecord,
} from "@/lib/api";
import { LivingPhotoFrame } from "@/components/stationery/LivingPhotoFrame";

function extractSlug(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/p\/([A-Za-z0-9_-]+)/);
  if (match && match[1]) {
    return match[1];
  }
  return trimmed.replace(/^\/+|\/+$/g, "");
}

export function LivingPhotoManager() {
  const { getToken } = useAppAuth();

  const [slugInput, setSlugInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<
    "playback" | "download" | null
  >(null);

  const [postcard, setPostcard] = useState<PostcardRecord | null>(null);
  const [mode, setMode] = useState<LivingPhotoMode>("");
  const [videoUrl, setVideoUrl] = useState("");
  const [videoDownloadUrl, setVideoDownloadUrl] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleLookup(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const slug = extractSlug(slugInput);
    if (!slug) {
      setError("Enter a postcard slug or /p/<slug> URL.");
      return;
    }

    setLoading(true);
    try {
      const token = await getToken();
      const loaded = await adminGetPostcard(slug, token);
      setPostcard(loaded);
      setMode(loaded.livingPhotoMode ?? "");
      setVideoUrl(loaded.videoUrl ?? "");
      setVideoDownloadUrl(loaded.videoDownloadUrl ?? "");
    } catch (err) {
      setPostcard(null);
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not find a postcard with that slug."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleFileUpload(
    field: "playback" | "download",
    e: ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    setNotice(null);
    setUploadingField(field);
    try {
      const token = await getToken();
      const uploaded = await adminUploadVideo(file, token);
      if (field === "playback") {
        setVideoUrl(uploaded.url);
        setMode("video");
        setNotice("Uploaded 720p playback MP4.");
      } else {
        setVideoDownloadUrl(uploaded.url);
        setNotice("Uploaded 1080p download MP4.");
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Video upload failed. Ensure the file is a valid MP4 under 20 MB."
      );
    } finally {
      setUploadingField(null);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!postcard) return;
    setError(null);
    setNotice(null);

    if (mode === "video" && !videoUrl.trim()) {
      setError("Upload or enter a 720p playback MP4 URL before saving.");
      return;
    }
    if (mode === "fallback" && !postcard.photoUrl) {
      setError("Fallback pan-and-zoom requires the postcard to have a photo.");
      return;
    }

    setSaving(true);
    try {
      const token = await getToken();
      const updated = await adminUpdatePostcardLivingPhoto(
        postcard.slug,
        {
          livingPhotoMode: mode,
          videoUrl: mode === "video" ? videoUrl.trim() : "",
          videoDownloadUrl: mode === "video" ? videoDownloadUrl.trim() : "",
        },
        token
      );
      setPostcard(updated);
      setMode(updated.livingPhotoMode ?? "");
      setVideoUrl(updated.videoUrl ?? "");
      setVideoDownloadUrl(updated.videoDownloadUrl ?? "");
      setNotice("Living Photo settings saved to postcard.");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to save Living Photo settings."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#e4dac8] bg-[#fcf9f2] p-6 shadow-xs space-y-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#73563a]">
            Concierge Fulfillment
          </p>
          <h2 className="font-serif text-2xl text-[#29221d]">
            Living Photo Attachment
          </h2>
          <p className="mt-1 text-sm text-[#6c5b4b]">
            Look up a published postcard by slug to attach a muted 720p/1080p
            Flow MP4 or enable the non-AI pan-and-zoom fallback. Prepare raw
            clips locally with{" "}
            <code className="rounded bg-[#efe7d8] px-1.5 py-0.5 font-mono text-xs">
              scripts/prep-living-photo.sh
            </code>
            .
          </p>
        </div>

        <form onSubmit={handleLookup} className="flex flex-wrap gap-3">
          <label className="sr-only" htmlFor="living-photo-slug">
            Postcard slug or link
          </label>
          <div className="relative flex-1 min-w-[240px]">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8b7a67]" />
            <input
              id="living-photo-slug"
              type="text"
              value={slugInput}
              onChange={(e) => setSlugInput(e.target.value)}
              placeholder="Enter slug or paste /p/<slug> URL"
              className="w-full rounded-xl border border-[#d9ccb8] bg-white py-2.5 pl-10 pr-4 text-sm text-[#29221d] placeholder:text-[#9c8c79] focus:border-[#8b6b4a] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-[#29221d] px-5 py-2.5 text-xs font-medium text-[#f7f3eb] transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Search className="h-3.5 w-3.5" />
            )}
            Load Postcard
          </button>
        </form>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
          >
            {error}
          </div>
        )}
        {notice && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}
      </div>

      {postcard && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={handleSave}
            className="rounded-2xl border border-[#e4dac8] bg-[#fcf9f2] p-6 shadow-xs space-y-5"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#e4dac8] pb-4">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#73563a]">
                  Slug: <span className="font-mono">{postcard.slug}</span>
                </p>
                <h3 className="mt-0.5 truncate font-serif text-xl text-[#29221d]">
                  {postcard.content.title || "Untitled Postcard"}
                </h3>
                <p className="text-xs text-[#6c5b4b]">
                  From {postcard.content.senderName || "Unknown"} ·{" "}
                  {postcard.photoUrl ? "Has photo" : "No photo attached"}
                </p>
              </div>
              <Link
                href={`/p/${postcard.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#d9ccb8] bg-white px-3 py-1.5 text-xs font-medium text-[#29221d] hover:bg-[#f7f3eb]"
              >
                Open Reveal
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold uppercase tracking-[0.16em] text-[#6c5b4b]">
                Living Photo Mode
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "", label: "None (Static)" },
                    { id: "video", label: "AI Video" },
                    { id: "fallback", label: "Pan & Zoom" },
                  ] as const
                ).map((option) => {
                  const selected = mode === option.id;
                  return (
                    <button
                      key={option.id || "none"}
                      type="button"
                      onClick={() => setMode(option.id)}
                      className={`rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                        selected
                          ? "border-[#29221d] bg-[#29221d] text-[#f7f3eb]"
                          : "border-[#d9ccb8] bg-white text-[#29221d] hover:bg-[#f7f3eb]"
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {mode === "video" && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label
                    htmlFor="lp-video-url"
                    className="block text-xs font-medium text-[#29221d]"
                  >
                    720p Playback MP4 (required, max 20 MB)
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="lp-video-url"
                      type="url"
                      value={videoUrl}
                      onChange={(e) => setVideoUrl(e.target.value)}
                      placeholder="https://.../videos/clip-720p.mp4"
                      className="flex-1 rounded-xl border border-[#d9ccb8] bg-white px-3 py-2 text-xs text-[#29221d] focus:border-[#8b6b4a] focus:outline-none"
                    />
                    <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#d9ccb8] bg-white px-3 py-2 text-xs font-medium text-[#29221d] hover:bg-[#f7f3eb] cursor-pointer">
                      {uploadingField === "playback" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      Upload
                      <input
                        type="file"
                        accept="video/mp4"
                        className="sr-only"
                        disabled={uploadingField !== null}
                        onChange={(e) => handleFileUpload("playback", e)}
                      />
                    </label>
                  </div>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="lp-download-url"
                    className="block text-xs font-medium text-[#29221d]"
                  >
                    1080p Keepsake Download MP4 (optional)
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="lp-download-url"
                      type="url"
                      value={videoDownloadUrl}
                      onChange={(e) => setVideoDownloadUrl(e.target.value)}
                      placeholder="Defaults to playback MP4 if blank"
                      className="flex-1 rounded-xl border border-[#d9ccb8] bg-white px-3 py-2 text-xs text-[#29221d] focus:border-[#8b6b4a] focus:outline-none"
                    />
                    <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#d9ccb8] bg-white px-3 py-2 text-xs font-medium text-[#29221d] hover:bg-[#f7f3eb] cursor-pointer">
                      {uploadingField === "download" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      Upload
                      <input
                        type="file"
                        accept="video/mp4"
                        className="sr-only"
                        disabled={uploadingField !== null}
                        onChange={(e) => handleFileUpload("download", e)}
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}

            {mode === "fallback" && (
              <p className="rounded-xl border border-[#e4dac8] bg-white px-4 py-3 text-xs text-[#6c5b4b]">
                Renders a gentle in-app pan-and-zoom motion on the postcard&apos;s
                still photo with no AI video asset or AI disclosure label.
              </p>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={saving || uploadingField !== null}
                className="inline-flex items-center gap-2 rounded-xl bg-[#29221d] px-5 py-2.5 text-xs font-medium text-[#f7f3eb] transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Save Living Photo
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-[#e4dac8] bg-[#fcf9f2] p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#73563a]">
              <Film className="h-4 w-4" />
              Live Frame Preview
            </div>
            {postcard.photoUrl || (mode === "video" && videoUrl) ? (
              <div className="flex justify-center overflow-hidden rounded-xl border border-[#d9ccb8] bg-[#f3ede2]/60 p-3 shadow-sm">
                <LivingPhotoFrame
                  photoUrl={postcard.photoUrl}
                  alt={postcard.content.title || "Postcard photo"}
                  className="aspect-[4/3] max-h-72 rounded-lg"
                  livingPhotoMode={mode}
                  videoUrl={videoUrl || undefined}
                  isActive={true}
                />
              </div>
            ) : (
              <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-[#d9ccb8] text-xs text-[#6c5b4b]">
                This postcard has no photo or video uploaded.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
