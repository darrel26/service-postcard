"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  Check,
  ChevronDown,
  Copy,
  Eye,
  ExternalLink,
  ImagePlus,
  Mail,
  Pencil,
  RotateCcw,
  RotateCw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Sticker as StickerIcon,
  Trash2,
  Undo2,
  Users,
  Volume2,
} from "lucide-react";
import {
  ApiError,
  createPostcard,
  getCatalog,
  uploadPhoto,
  type CatalogFont,
  type CatalogSticker,
  type CatalogStickerPack,
  type CatalogThemeWorld,
  type PostcardContent,
  type PostcardMode,
} from "@/lib/api";
import {
  DEFAULT_FONTS,
  FALLBACK_SNAPSHOT,
  FRAME_SHAPE_OPTIONS,
  INNER_BORDER_OPTIONS,
  MAX_PLACED_STICKERS,
  MOTION_MOOD_OPTIONS,
  PHOTO_PLACEMENT_OPTIONS,
  fontFromCatalog,
  getAccessibleInk,
  normalizeThemeSnapshot,
  resolveSnapshotFromThemeWorld,
  type AmbientEffectConfig,
  type AmbientEffectKind,
  type FrameShape,
  type InnerBorderStyle,
  type PhotoPlacement,
  type PlacedSticker,
  type PostcardThemeSnapshot,
  type ThemeAudioConfig,
  type ThemeWorldConfig,
} from "@/lib/themes";
import { useAppAuth } from "@/components/AppAuthContext";
import { StudioHeader } from "@/components/StudioHeader";
import { FlippablePostcard } from "@/components/stationery/FlippablePostcard";
import { EnvelopeScene } from "@/components/stationery/EnvelopeScene";
import {
  PostcardBackFace,
  PostcardFrontFace,
} from "@/components/stationery/PostcardCardFaces";
import { PostmarkStamp } from "@/components/stationery/PostmarkStamp";
import {
  StickerCanvas,
  StickerMobileToolbar,
} from "@/components/stationery/StickerCanvas";
import { AmbientLayer } from "@/components/stationery/AmbientLayer";
import {
  ThemeAudioPlayer,
  type ThemeAudioHandle,
} from "@/components/stationery/ThemeAudioPlayer";

interface PublishedResult {
  slug: string;
  hostToken: string;
  shareUrl: string;
  manageUrl: string;
  qrDataUrl: string;
}

const STUDIO_DRAFT_STORAGE_KEY = "postcard-studio:draft:v1";

const EMPTY_CONTENT: PostcardContent = {
  title: "",
  message: "",
  senderName: "",
  recipientName: "",
  eventDate: "",
  location: "",
};

const DEFAULT_CONTENT: PostcardContent = {
  title: "Sunday Coffee & Catch-Up",
  message:
    "It has been far too long! Let's grab cortados and pastries on the patio this weekend.",
  senderName: "Alex",
  recipientName: "Sam",
  eventDate: "Sunday, 10:30 AM",
  location: "Blue Bottle Courtyard",
};

const AMBIENT_EFFECT_LABELS: Record<AmbientEffectKind, string> = {
  none: "None",
  "falling-particles": "Falling particles",
  "twinkling-field": "Twinkling field",
  "soft-glow": "Soft glow",
};

interface StudioDraft {
  mode: PostcardMode;
  content: PostcardContent;
  snapshot: Record<string, unknown>;
  photoUrl: string;
}

export function PostcardStudio() {
  const { isLoaded, isSignedIn, getToken } = useAppAuth();
  const draftHydratedRef = useRef(false);
  const restoredDraftRef = useRef(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [themes, setThemes] = useState<CatalogThemeWorld[]>([]);
  const [fonts, setFonts] = useState<CatalogFont[]>([]);
  const [stickerPacks, setStickerPacks] = useState<CatalogStickerPack[]>([]);
  const [activePackSlug, setActivePackSlug] = useState<string>("");

  const [mode, setMode] = useState<PostcardMode>("personal");
  const [snapshot, setSnapshot] =
    useState<PostcardThemeSnapshot>(FALLBACK_SNAPSHOT);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(
    null
  );
  const [stickerLimitNotice, setStickerLimitNotice] = useState<string | null>(
    null
  );
  const [lastAddedStickerNotice, setLastAddedStickerNotice] = useState<{
    label: string;
    face: "front" | "back";
  } | null>(null);
  const stickerNoticeTimerRef = useRef<number | null>(null);

  const [content, setContent] = useState<PostcardContent>(EMPTY_CONTENT);
  const [photoUrl, setPhotoUrl] = useState<string>("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [previewView, setPreviewView] = useState<"card" | "envelope">("card");
  const [previewEnvelopeUnsealed, setPreviewEnvelopeUnsealed] = useState(false);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);
  const [showStickersDrawer, setShowStickersDrawer] = useState(false);
  const [showStyleDrawer, setShowStyleDrawer] = useState(false);
  const [studioMode, setStudioMode] = useState<"guided" | "advanced">("guided");
  const [activeStep, setActiveStep] = useState<
    "write" | "style" | "embellish" | "send"
  >("write");
  const [draftStatus, setDraftStatus] = useState<"idle" | "saving" | "saved">(
    "idle"
  );
  const [stickerHistory, setStickerHistory] = useState<PlacedSticker[][]>([]);
  const [mobilePane, setMobilePane] = useState<"edit" | "preview">("edit");
  const previewAudioRef = useRef<ThemeAudioHandle | null>(null);

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const messageInputRef = useRef<HTMLTextAreaElement | null>(null);
  const publishedHeadingRef = useRef<HTMLHeadingElement | null>(null);

  const [fieldErrors, setFieldErrors] = useState<{
    title?: string;
    message?: string;
  }>({});
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishNeedsAuth, setPublishNeedsAuth] = useState(false);
  const [published, setPublished] = useState<PublishedResult | null>(null);
  const [copiedField, setCopiedField] = useState<"share" | "manage" | null>(
    null
  );

  // Restore any locally saved draft before autosaving changes.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STUDIO_DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StudioDraft>;
        if (parsed && typeof parsed === "object") {
          if (parsed.mode === "personal" || parsed.mode === "group") {
            setMode(parsed.mode);
          }
          if (parsed.content && typeof parsed.content === "object") {
            setContent({
              ...EMPTY_CONTENT,
              ...parsed.content,
            });
          }
          if (parsed.snapshot && typeof parsed.snapshot === "object") {
            setSnapshot(normalizeThemeSnapshot(parsed.snapshot));
          }
          if (typeof parsed.photoUrl === "string") {
            setPhotoUrl(parsed.photoUrl);
          }
          restoredDraftRef.current = true;
          setDraftRestored(true);
        }
      }
    } catch {
      // Ignore unavailable or malformed localStorage drafts
    } finally {
      draftHydratedRef.current = true;
    }
  }, []);

  const isFormUntouched =
    !content.title.trim() &&
    !content.message.trim() &&
    !content.senderName.trim() &&
    !(content.recipientName ?? "").trim() &&
    !(content.eventDate ?? "").trim() &&
    !(content.location ?? "").trim() &&
    !photoUrl.trim() &&
    snapshot.placedStickers.length === 0;

  // Autosave draft changes locally so signing in or refreshing never discards work.
  useEffect(() => {
    if (!draftHydratedRef.current || published) return;
    const defaultThemeSlug = themes[0]?.slug ?? FALLBACK_SNAPSHOT.themeWorldSlug;
    const hasCustomizations =
      !isFormUntouched ||
      mode !== "personal" ||
      snapshot.themeWorldSlug !== defaultThemeSlug;
    if (!hasCustomizations) return;

    setDraftStatus("saving");
    const timer = window.setTimeout(() => {
      try {
        const draft: StudioDraft = {
          mode,
          content,
          snapshot: snapshot as unknown as Record<string, unknown>,
          photoUrl,
        };
        window.localStorage.setItem(
          STUDIO_DRAFT_STORAGE_KEY,
          JSON.stringify(draft)
        );
        setDraftStatus("saved");
      } catch {
        // Ignore quota or private-browsing storage errors
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [mode, content, snapshot, photoUrl, published, isFormUntouched, themes]);

  useEffect(() => {
    return () => {
      if (stickerNoticeTimerRef.current !== null) {
        window.clearTimeout(stickerNoticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (published) {
      publishedHeadingRef.current?.focus();
    }
  }, [published]);

  function clearSavedDraft() {
    try {
      window.localStorage.removeItem(STUDIO_DRAFT_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    restoredDraftRef.current = false;
    setDraftRestored(false);
    setConfirmReset(false);
    setMode("personal");
    setContent(EMPTY_CONTENT);
    setPhotoUrl("");
    setFieldErrors({});
    setPublishError(null);
    setPublishNeedsAuth(false);
    if (themes.length > 0) {
      setSnapshot(resolveSnapshotFromThemeWorld(themes[0], fonts, []));
    } else {
      setSnapshot(FALLBACK_SNAPSHOT);
    }
    setSelectedStickerId(null);
    setLastAddedStickerNotice(null);
  }

  const mountedRef = useRef(true);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const cat = await getCatalog();
      if (!mountedRef.current) return;
      setThemes(cat.themes ?? []);
      setFonts(cat.fonts ?? []);
      setStickerPacks(cat.stickerPacks ?? []);
      if (
        !restoredDraftRef.current &&
        cat.themes &&
        cat.themes.length > 0
      ) {
        setSnapshot((prev) =>
          resolveSnapshotFromThemeWorld(
            cat.themes[0],
            cat.fonts ?? [],
            prev.placedStickers
          )
        );
      }
      if (cat.stickerPacks && cat.stickerPacks.length > 0) {
        setActivePackSlug((cur) => cur || cat.stickerPacks[0].slug);
      }
    } catch {
      if (!mountedRef.current) return;
      setCatalogError(
        "Couldn't load the Theme World catalog. Using Classic stationery for now."
      );
    } finally {
      if (mountedRef.current) setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void loadCatalog();
    return () => {
      mountedRef.current = false;
    };
  }, [loadCatalog]);

  const orderedPacks = useMemo(() => {
    const activeWorld = themes.find(
      (t) => t.slug === snapshot.themeWorldSlug
    );
    const featured = new Set(
      ((activeWorld?.config as Partial<ThemeWorldConfig> | undefined)
        ?.featuredPackSlugs ?? [])
    );
    return [...stickerPacks].sort((a, b) => {
      const aFeat = featured.has(a.slug) ? 0 : 1;
      const bFeat = featured.has(b.slug) ? 0 : 1;
      if (aFeat !== bFeat) return aFeat - bFeat;
      return a.sortOrder - b.sortOrder;
    });
  }, [stickerPacks, themes, snapshot.themeWorldSlug]);

  const currentPack =
    orderedPacks.find((p) => p.slug === activePackSlug) ??
    orderedPacks[0] ??
    null;

  const availableFonts = useMemo(() => {
    if (fonts.length > 0) return fonts.map(fontFromCatalog);
    return DEFAULT_FONTS;
  }, [fonts]);

  const previewContent: PostcardContent = useMemo(() => {
    if (isFormUntouched) {
      return {
        ...DEFAULT_CONTENT,
        recipientName:
          mode === "personal"
            ? DEFAULT_CONTENT.recipientName
            : "Friends & Family",
      };
    }
    return content;
  }, [isFormUntouched, content, mode]);

  const activeWorldConfig = useMemo(() => {
    const activeWorld = themes.find(
      (t) => t.slug === snapshot.themeWorldSlug
    );
    return (activeWorld?.config ?? undefined) as
      | Partial<ThemeWorldConfig>
      | undefined;
  }, [themes, snapshot.themeWorldSlug]);

  const worldAudio: ThemeAudioConfig =
    activeWorldConfig?.audio ??
    (snapshot.audio.kind !== "none" ? snapshot.audio : { kind: "none" });
  const worldAmbient: AmbientEffectConfig =
    activeWorldConfig?.ambientEffect ??
    (snapshot.ambientEffect.kind !== "none"
      ? snapshot.ambientEffect
      : { kind: "none" });

  function fillExampleContent() {
    setContent({
      ...DEFAULT_CONTENT,
      recipientName:
        mode === "personal"
          ? DEFAULT_CONTENT.recipientName
          : "Friends & Family",
    });
    setFieldErrors({});
  }

  function selectThemeWorld(world: CatalogThemeWorld) {
    setSnapshot((prev) =>
      resolveSnapshotFromThemeWorld(world, fonts, prev.placedStickers)
    );
  }

  function addStickerToCurrentFace(sticker: CatalogSticker) {
    setStickerLimitNotice(null);
    if (snapshot.placedStickers.length >= MAX_PLACED_STICKERS) {
      setStickerLimitNotice(
        `Maximum of ${MAX_PLACED_STICKERS} stickers per postcard reached. Remove one to add another.`
      );
      return;
    }
    const face: "front" | "back" = isFlipped ? "back" : "front";
    const maxZ = snapshot.placedStickers.reduce(
      (m, s) => Math.max(m, s.zIndex),
      0
    );
    const offset = (snapshot.placedStickers.length % 5) * 6;
    const placed: PlacedSticker = {
      id: `placed-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      stickerId: sticker.id,
      imageUrl: sticker.imageUrl,
      label: sticker.label,
      face,
      xPct: Math.min(82, 32 + offset),
      yPct: Math.min(82, 32 + offset),
      scale: sticker.defaultScale || 1,
      rotationDeg: sticker.defaultTiltDeg || 0,
      zIndex: maxZ + 1,
    };
    setSnapshot((prev) => {
      setStickerHistory((h) => [...h.slice(-19), prev.placedStickers]);
      return {
        ...prev,
        placedStickers: [...prev.placedStickers, placed],
      };
    });
    setSelectedStickerId(placed.id);
    setPreviewView("card");
    setLastAddedStickerNotice({ label: sticker.label, face });
    if (stickerNoticeTimerRef.current !== null) {
      window.clearTimeout(stickerNoticeTimerRef.current);
    }
    stickerNoticeTimerRef.current = window.setTimeout(() => {
      setLastAddedStickerNotice(null);
      stickerNoticeTimerRef.current = null;
    }, 6000);
  }

  function updatePlacedSticker(updated: PlacedSticker) {
    setSnapshot((prev) => ({
      ...prev,
      placedStickers: prev.placedStickers.map((s) =>
        s.id === updated.id ? updated : s
      ),
    }));
  }

  function deletePlacedSticker(id: string) {
    setStickerLimitNotice(null);
    setSnapshot((prev) => {
      setStickerHistory((h) => [...h.slice(-19), prev.placedStickers]);
      return {
        ...prev,
        placedStickers: prev.placedStickers.filter((s) => s.id !== id),
      };
    });
    setSelectedStickerId((cur) => (cur === id ? null : cur));
  }

  const undoStickerChange = useCallback(() => {
    setStickerHistory((history) => {
      if (history.length === 0) return history;
      const previous = history[history.length - 1];
      setSnapshot((prev) => ({
        ...prev,
        placedStickers: previous,
      }));
      setSelectedStickerId(null);
      return history.slice(0, -1);
    });
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        if (stickerHistory.length > 0) {
          e.preventDefault();
          undoStickerChange();
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [stickerHistory.length, undoStickerChange]);

  async function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const authToken = await getToken();
      const res = await uploadPhoto(file, authToken);
      setPhotoUrl(res.url);
    } catch (err) {
      setUploadError(
        err instanceof ApiError
          ? err.message
          : "Photo upload failed. Please use a JPEG, PNG, or WebP under 5 MB."
      );
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function submitPublish() {
    setPublishError(null);
    setPublishNeedsAuth(false);

    const nextFieldErrors: { title?: string; message?: string } = {};
    if (!content.title.trim()) {
      nextFieldErrors.title = "Please enter a postcard title.";
    }
    if (!content.message.trim()) {
      nextFieldErrors.message = "Please write a message before publishing.";
    }

    if (nextFieldErrors.title || nextFieldErrors.message) {
      setFieldErrors(nextFieldErrors);
      setPublishError(
        nextFieldErrors.title ?? nextFieldErrors.message ?? null
      );
      setMobilePane("edit");
      const firstInvalidRef = nextFieldErrors.title
        ? titleInputRef
        : messageInputRef;
      window.requestAnimationFrame(() => {
        firstInvalidRef.current?.focus();
      });
      return;
    }

    setFieldErrors({});

    if (isLoaded && !isSignedIn) {
      setPublishNeedsAuth(true);
      setPublishError(
        "Please sign in to publish your postcard. Your draft is saved on this device."
      );
      return;
    }

    setPublishing(true);
    try {
      const authToken = await getToken();
      const res = await createPostcard(
        {
          mode,
          theme: snapshot as unknown as Record<string, unknown>,
          content,
          photoUrl: photoUrl || undefined,
        },
        authToken
      );

      const origin =
        typeof window !== "undefined"
          ? window.location.origin
          : process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

      const shareUrl = `${origin}/p/${res.slug}`;
      const manageUrl = `${origin}/manage/${res.slug}`;
      const { default: QRCode } = await import("qrcode");
      const qrDataUrl = await QRCode.toDataURL(shareUrl, {
        width: 240,
        margin: 2,
        color: { dark: "#29221d", light: "#fcf9f2" },
      });

      try {
        window.localStorage.removeItem(STUDIO_DRAFT_STORAGE_KEY);
      } catch {
        // Ignore storage cleanup errors
      }
      restoredDraftRef.current = false;
      setDraftRestored(false);

      setPublished({
        slug: res.slug,
        hostToken: res.hostToken,
        shareUrl,
        manageUrl,
        qrDataUrl,
      });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setPublishNeedsAuth(true);
        setPublishError(
          "Your session expired or you are not signed in. Your draft is saved—sign in to publish."
        );
      } else {
        setPublishError(
          err instanceof ApiError
            ? err.message
            : "We couldn't seal your postcard right now. Your draft is saved—please try again in a moment."
        );
      }
    } finally {
      setPublishing(false);
    }
  }

  async function handlePublish(e: FormEvent) {
    e.preventDefault();
    await submitPublish();
  }

  async function copyText(text: string, field: "share" | "manage") {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Clipboard may be unavailable
    }
  }

  if (published) {
    return (
      <div className="min-h-screen bg-[#f7f3eb] text-[#29221d]">
        <StudioHeader active="create" />
        <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
          <div className="rounded-2xl border border-[#d9ccb8] bg-[#fcf9f2] p-5 sm:p-8 shadow-lg space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#a8382b] text-[#fcf9f2] shadow-xs">
                  <Check className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-[#73563a]">
                    Postcard Sealed &amp; Ready
                  </p>
                  <h1
                    ref={publishedHeadingRef}
                    tabIndex={-1}
                    className="font-serif text-2xl text-[#29221d] text-balance focus:outline-none"
                  >
                    Your invitation is ready to share
                  </h1>
                </div>
              </div>
              <PostmarkStamp label="POSTMARK" sublabel="SEALED" color="#a8382b" compact />
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-12 items-center">
              <div className="sm:col-span-5 flex flex-col items-center rounded-xl border border-[#e5dac9] bg-white p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={published.qrDataUrl}
                  alt="QR code for your postcard link"
                  className="h-44 w-44"
                />
                <a
                  href={published.qrDataUrl}
                  download={`postcard-${published.slug}.png`}
                  className="mt-2 inline-flex min-h-11 sm:min-h-0 items-center text-xs font-medium text-[#73563a] underline underline-offset-4"
                >
                  Download QR Code
                </a>
              </div>

              <div className="sm:col-span-7 space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6c5b4b]">
                    Shareable Recipient Link
                  </label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={published.shareUrl}
                      className="w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-xs font-mono text-[#29221d]"
                    />
                    <button
                      type="button"
                      onClick={() => copyText(published.shareUrl, "share")}
                      className="inline-flex min-h-11 sm:min-h-0 shrink-0 items-center gap-1.5 rounded-lg bg-[#29221d] px-3 py-2 text-xs font-medium text-[#f7f3eb]"
                    >
                      {copiedField === "share" ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedField === "share" ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <Link
                    href={`/p/${published.slug}`}
                    className="mt-2 inline-flex min-h-11 sm:min-h-0 items-center gap-1 text-xs font-medium text-[#a8382b] hover:underline"
                  >
                    Open Recipient View <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-ochre-warn">
                    Host RSVP Management
                  </label>
                  <p className="mt-0.5 text-xs text-ochre-warn">
                    Saved to your Partyholder Dashboard. View guest responses
                    anytime.
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <Link
                      href={`/manage/${published.slug}`}
                      className="inline-flex min-h-11 sm:min-h-0 items-center gap-1 text-xs font-medium text-ochre-warn hover:underline"
                    >
                      Open RSVP Manager <ExternalLink className="h-3 w-3" />
                    </Link>
                    <Link
                      href="/dashboard"
                      className="inline-flex min-h-11 sm:min-h-0 items-center gap-1 text-xs font-medium text-ochre-warn hover:underline"
                    >
                      All My Invitations →
                    </Link>
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-[#e5dac9] pt-4 flex justify-between items-center">
              <button
                type="button"
                onClick={() => {
                  clearSavedDraft();
                  setPublished(null);
                }}
                className="inline-flex min-h-11 sm:min-h-0 items-center text-sm font-medium text-[#6c5b4b] hover:text-[#29221d]"
              >
                ← Create another postcard
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const { surface, envelope } = snapshot;
  const deskInk = getAccessibleInk(surface.deskBg, "#fcf9f2", "#29221d");
  const isLightDeskInk = deskInk === "#fcf9f2";
  const isUsingSamplePreview = isFormUntouched;
  const eventDetailsCount = [
    content.eventDate?.trim() || "",
    content.location?.trim() || "",
  ].filter(Boolean).length;

  const activeFace: "front" | "back" = isFlipped ? "back" : "front";
  const isPreviewEditable =
    previewView === "card" || previewEnvelopeUnsealed;
  const selectedActiveSticker = isPreviewEditable
    ? (snapshot.placedStickers.find(
        (s) => s.id === selectedStickerId && s.face === activeFace
      ) ?? null)
    : null;
  const maxStickerZIndex = snapshot.placedStickers.reduce(
    (max, s) => Math.max(max, s.zIndex),
    0
  );

  const styleSummaryParts = [
    snapshot.font.name,
    FRAME_SHAPE_OPTIONS.find((o) => o.id === snapshot.layoutConfig.frameShape)
      ?.label ?? snapshot.layoutConfig.frameShape,
    snapshot.audio.kind !== "none" ? "Audio on" : null,
    snapshot.ambientEffect.kind !== "none" ? "Ambient on" : null,
  ].filter(Boolean);

  return (
    <div className="min-h-screen bg-[#f7f3eb] text-[#29221d]">
      <StudioHeader active="create" />

      <main className="mx-auto max-w-7xl px-3.5 pt-3 pb-8 lg:px-6 lg:py-8">
        <header className="mb-3 flex flex-wrap items-center justify-between gap-2 lg:mb-6 lg:items-end lg:gap-4">
          <div>
            <h1 className="font-serif text-xl lg:text-3xl font-normal tracking-tight text-espresso">
              Compose a Postcard
            </h1>
            <p className="mt-1 hidden text-sm text-pretty text-umber lg:block">
              Craft a tactile invitation and preview it live before sealing.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {draftStatus !== "idle" && (
              <span
                role="status"
                aria-live="polite"
                className="text-xs text-umber"
              >
                {draftStatus === "saving"
                  ? "Saving draft…"
                  : "Draft saved locally"}
              </span>
            )}
            <div
              role="group"
              aria-label="Studio density mode"
              className="inline-flex rounded-full border border-hairline bg-linen p-0.5 text-xs"
            >
              <button
                type="button"
                aria-pressed={studioMode === "guided"}
                onClick={() => setStudioMode("guided")}
                className={`min-h-9 sm:min-h-0 rounded-full px-3 py-1 font-medium transition-colors ${
                  studioMode === "guided"
                    ? "bg-espresso text-parchment shadow-2xs"
                    : "text-body-ink hover:text-espresso"
                }`}
              >
                Guided
              </button>
              <button
                type="button"
                aria-pressed={studioMode === "advanced"}
                onClick={() => setStudioMode("advanced")}
                className={`min-h-9 sm:min-h-0 rounded-full px-3 py-1 font-medium transition-colors ${
                  studioMode === "advanced"
                    ? "bg-espresso text-parchment shadow-2xs"
                    : "text-body-ink hover:text-espresso"
                }`}
              >
                Advanced
              </button>
            </div>
          </div>
        </header>

        {/* Mobile Edit / Preview switcher (sticky frosted dock below header) */}
        <div className="sticky top-[89px] z-25 -mx-3.5 mb-3.5 border-b border-[#e4dac8] bg-[#f7f3eb]/95 px-3.5 py-2 backdrop-blur-sm lg:hidden">
          <div
            role="tablist"
            aria-label="Studio mobile view"
            className="mx-auto grid max-w-md grid-cols-2 gap-1.5 rounded-xl border border-[#dfd4c1] bg-[#efe7da] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mobilePane === "edit"}
              onClick={() => setMobilePane("edit")}
              className={`inline-flex min-h-9.5 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                mobilePane === "edit"
                  ? "bg-[#29221d] text-[#f7f3eb] shadow-2xs"
                  : "text-[#5d4f43]"
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit Postcard
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobilePane === "preview"}
              onClick={() => setMobilePane("preview")}
              className={`inline-flex min-h-9.5 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                mobilePane === "preview"
                  ? "bg-[#29221d] text-[#f7f3eb] shadow-2xs"
                  : "text-[#5d4f43]"
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              Live Preview
              {snapshot.placedStickers.length > 0 && (
                <span
                  aria-label={`${snapshot.placedStickers.length} stickers placed`}
                  className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-semibold leading-none ${
                    mobilePane === "preview"
                      ? "bg-[#f7f3eb] text-[#29221d]"
                      : "bg-[#29221d] text-[#f7f3eb]"
                  }`}
                >
                  {snapshot.placedStickers.length}
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Authoring & Theme World controls */}
        <form
          id="studio-postcard-form"
          onSubmit={handlePublish}
          noValidate
          className={`${
            mobilePane === "edit" ? "block" : "hidden lg:block"
          } lg:col-span-5 space-y-6 rounded-2xl border border-hairline bg-cotton p-3.5 lg:p-6 shadow-xs`}
        >
          {studioMode === "guided" && (
            <nav
              aria-label="Postcard authoring steps"
              className="grid grid-cols-4 gap-1 rounded-xl bg-linen p-1"
            >
              {(
                [
                  { id: "write", label: "Write" },
                  { id: "style", label: "Style" },
                  { id: "embellish", label: "Embellish" },
                  { id: "send", label: "Send" },
                ] as const
              ).map((step) => {
                const isCurrent = activeStep === step.id;
                return (
                  <button
                    key={step.id}
                    type="button"
                    aria-current={isCurrent ? "step" : undefined}
                    onClick={() => {
                      setActiveStep(step.id);
                      if (step.id === "embellish") setShowStickersDrawer(true);
                      if (step.id === "style") setShowStyleDrawer(true);
                    }}
                    className={`min-h-10 sm:min-h-0 rounded-lg px-2 py-1.5 text-[13px] font-medium transition-colors ${
                      isCurrent
                        ? "bg-espresso text-parchment shadow-2xs"
                        : "text-body-ink hover:text-espresso"
                    }`}
                  >
                    {step.label}
                  </button>
                );
              })}
            </nav>
          )}

          {/* 1. Invitation mode */}
          {(studioMode === "advanced" || activeStep === "write") && (
          <div>
            <span className="block text-[13px] font-semibold text-espresso">
              Invitation Mode
            </span>
            <p className="mt-0.5 text-xs text-umber">
              Group mode lets multiple guests submit RSVPs from one shared link.
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl bg-[#efe7da] p-1">
              {(
                [
                  { id: "personal", label: "Personal (1:1)", icon: Mail },
                  { id: "group", label: "Group (RSVP)", icon: Users },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = mode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setMode(item.id)}
                    className={`relative flex min-h-11 sm:min-h-0 items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                      active ? "text-[#f7f3eb]" : "text-[#5d4f43]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="studio-mode-pill"
                        className="absolute inset-0 rounded-lg bg-[#29221d]"
                        transition={{
                          type: "spring",
                          stiffness: 360,
                          damping: 28,
                        }}
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-1.5">
                      <Icon className="h-3.5 w-3.5" />
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          )}

          {/* 2. Live Catalog Theme Worlds */}
          {(studioMode === "advanced" || activeStep === "style") && (
          <div>
            <span className="flex items-center gap-1.5 text-[13px] font-semibold text-espresso">
              <Sparkles className="h-3.5 w-3.5 text-brass-ink" />
              Theme Worlds
            </span>
            <p className="mt-0.5 text-xs text-umber">
              A Theme World sets your paper palette, envelope, and wax seal.
            </p>
            {catalogError && (
              <div
                role="alert"
                className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#dfd4c1] bg-[#efe7da]/80 px-3 py-2 text-xs text-[#29221d]"
              >
                <span>{catalogError}</span>
                <button
                  type="button"
                  onClick={() => void loadCatalog()}
                  className="inline-flex min-h-9 sm:min-h-0 shrink-0 items-center rounded-full border border-[#29221d] bg-[#fcf9f2] px-3 py-1 text-xs font-medium text-[#29221d] hover:bg-[#efe7da]"
                >
                  Retry
                </button>
              </div>
            )}
            {catalogLoading ? (
              <p className="mt-2 text-xs text-[#6c5b4b]">
                Loading live catalog...
              </p>
            ) : themes.length > 0 ? (
              <div className="mt-2.5 grid max-h-[280px] grid-cols-2 gap-2 overflow-y-auto pr-1">
                {themes.map((world) => {
                  const active = snapshot.themeWorldSlug === world.slug;
                  const cfg = (world.config ?? {}) as Partial<ThemeWorldConfig>;
                  const cardBg = cfg.surface?.cardBg || "#fcf9f2";
                  const textPrimary = cfg.surface?.textPrimary || "#29221d";
                  const textMuted = cfg.surface?.textMuted || "#6c5b4b";
                  return (
                    <button
                      key={world.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => selectThemeWorld(world)}
                      className={`relative rounded-xl border p-2.5 text-left transition-colors ${
                        active
                          ? "border-[#29221d] ring-2 ring-offset-2 ring-[#29221d]"
                          : "border-[#dfd4c1] hover:border-[#b5a48b]"
                      }`}
                      style={{ backgroundColor: cardBg }}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#29221d] text-[#f7f3eb] ring-1 ring-white/80 shadow-xs"
                        >
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                      <p
                        className={`text-xs font-semibold truncate ${active ? "pr-6" : ""}`}
                        style={{ color: textPrimary }}
                      >
                        {world.name}
                      </p>
                      <p
                        className="mt-0.5 line-clamp-1 text-xs"
                        style={{ color: textMuted }}
                      >
                        {world.tagline}
                      </p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={
                    snapshot.themeWorldSlug === FALLBACK_SNAPSHOT.themeWorldSlug
                  }
                  onClick={() =>
                    setSnapshot((prev) => ({
                      ...FALLBACK_SNAPSHOT,
                      placedStickers: prev.placedStickers,
                    }))
                  }
                  className="relative rounded-xl border border-[#29221d] p-2.5 text-left ring-2 ring-offset-2 ring-[#29221d]"
                  style={{ backgroundColor: FALLBACK_SNAPSHOT.surface.cardBg }}
                >
                  <span
                    aria-hidden="true"
                    className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#29221d] text-[#f7f3eb] ring-1 ring-white/80 shadow-xs"
                  >
                    <Check className="h-3 w-3" />
                  </span>
                  <p
                    className="pr-6 text-xs font-semibold truncate"
                    style={{ color: FALLBACK_SNAPSHOT.surface.textPrimary }}
                  >
                    {FALLBACK_SNAPSHOT.themeWorldName ?? "Classic Letterpress"}
                  </p>
                  <p
                    className="mt-0.5 line-clamp-1 text-xs"
                    style={{ color: FALLBACK_SNAPSHOT.surface.textMuted }}
                  >
                    Warm archival paper &amp; espresso ink
                  </p>
                </button>
              </div>
            )}
          </div>
          )}

          {/* 3. Invitation Details */}
          {(studioMode === "advanced" || activeStep === "write") && (
          <div className="space-y-3">
            <span className="block text-[13px] font-semibold text-espresso">
              Invitation Details
            </span>

            <label className="block text-[13px]">
              <span className="text-umber">Title *</span>
              <input
                ref={titleInputRef}
                type="text"
                required
                maxLength={140}
                value={content.title}
                aria-invalid={Boolean(fieldErrors.title)}
                aria-describedby={
                  fieldErrors.title ? "studio-title-error" : undefined
                }
                onChange={(e) => {
                  setContent((prev) => ({ ...prev, title: e.target.value }));
                  if (fieldErrors.title) {
                    setFieldErrors((prev) => ({ ...prev, title: undefined }));
                  }
                }}
                className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 text-base sm:text-sm placeholder:text-[#736455] ${
                  fieldErrors.title ? "border-[#be123c]" : "border-[#d9ccb8]"
                }`}
                placeholder={DEFAULT_CONTENT.title}
              />
              {fieldErrors.title && (
                <p
                  id="studio-title-error"
                  role="alert"
                  className="mt-1 text-xs text-wax-error"
                >
                  {fieldErrors.title}
                </p>
              )}
            </label>

            <label className="block text-xs">
              <span className="text-[#6c5b4b]">Message *</span>
              <textarea
                ref={messageInputRef}
                required
                rows={3}
                maxLength={2000}
                value={content.message}
                aria-invalid={Boolean(fieldErrors.message)}
                aria-describedby={
                  fieldErrors.message ? "studio-message-error" : undefined
                }
                onChange={(e) => {
                  setContent((prev) => ({ ...prev, message: e.target.value }));
                  if (fieldErrors.message) {
                    setFieldErrors((prev) => ({ ...prev, message: undefined }));
                  }
                }}
                className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 text-base sm:text-sm placeholder:text-[#736455] ${
                  fieldErrors.message ? "border-[#be123c]" : "border-[#d9ccb8]"
                }`}
                placeholder={DEFAULT_CONTENT.message}
              />
              {fieldErrors.message && (
                <p
                  id="studio-message-error"
                  role="alert"
                  className="mt-1 text-xs text-wax-error"
                >
                  {fieldErrors.message}
                </p>
              )}
            </label>

            {/* Core stationery fields: From, To, Front Photo */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs">
                <span className="text-[#6c5b4b]">From (Sender)</span>
                <input
                  type="text"
                  maxLength={100}
                  value={content.senderName}
                  onChange={(e) =>
                    setContent((prev) => ({
                      ...prev,
                      senderName: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-base sm:text-sm placeholder:text-[#736455]"
                  placeholder={DEFAULT_CONTENT.senderName}
                />
              </label>

              <label className="block text-xs">
                <span className="text-[#6c5b4b]">
                  {mode === "personal" ? "To (Recipient)" : "Group Label"}
                </span>
                <input
                  type="text"
                  maxLength={100}
                  value={content.recipientName || ""}
                  onChange={(e) =>
                    setContent((prev) => ({
                      ...prev,
                      recipientName: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-base sm:text-sm placeholder:text-[#736455]"
                  placeholder={
                    mode === "personal"
                      ? DEFAULT_CONTENT.recipientName
                      : "Friends & Family"
                  }
                />
              </label>
            </div>

            {/* Front Photo Upload */}
            <div className="pt-0.5">
              <span className="block text-xs text-[#6c5b4b]">
                Front Photo (JPEG, PNG, WebP · max 5 MB · EXIF stripped)
              </span>
              <div className="mt-1.5 flex flex-wrap items-center gap-3">
                <label className="inline-flex min-h-11 sm:min-h-0 cursor-pointer items-center gap-2 rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-xs font-medium hover:bg-[#f7f3eb] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#8b6b4a]">
                  <ImagePlus className="h-4 w-4" />
                  {uploading ? "Sanitizing & Uploading..." : "Upload Photo"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoChange}
                    disabled={uploading}
                    className="sr-only"
                  />
                </label>
                {photoUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoUrl("")}
                    className="inline-flex min-h-11 sm:min-h-0 items-center gap-1 text-xs text-wax-error hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                )}
              </div>
              {uploadError && (
                <p className="mt-1.5 text-xs text-wax-error" role="alert">
                  {uploadError}
                </p>
              )}
            </div>

            {/* Lightweight inline toggle for optional event date & location */}
            <div className="pt-1">
              <button
                type="button"
                aria-expanded={showOptionalDetails}
                aria-controls="studio-event-details-drawer"
                onClick={() => setShowOptionalDetails((open) => !open)}
                className="inline-flex min-h-11 sm:min-h-0 items-center gap-1.5 text-xs font-medium text-[#73563a] hover:text-[#29221d] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8b6b4a]"
              >
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                    showOptionalDetails ? "rotate-180" : ""
                  }`}
                />
                <span>Add event date &amp; location</span>
                {eventDetailsCount > 0 && (
                  <span className="inline-flex items-center rounded-full bg-[#efe7da] px-2 py-0.5 text-xs font-medium text-[#5d4f43]">
                    {eventDetailsCount} added
                  </span>
                )}
              </button>

              {showOptionalDetails && (
                <div
                  id="studio-event-details-drawer"
                  className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2"
                >
                  <label className="block text-xs">
                    <span className="text-[#6c5b4b]">Date &amp; Time</span>
                    <input
                      type="text"
                      maxLength={100}
                      value={content.eventDate || ""}
                      onChange={(e) =>
                        setContent((prev) => ({
                          ...prev,
                          eventDate: e.target.value,
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-sm"
                      placeholder={DEFAULT_CONTENT.eventDate}
                    />
                  </label>

                  <label className="block text-xs">
                    <span className="text-[#6c5b4b]">Location</span>
                    <input
                      type="text"
                      maxLength={200}
                      value={content.location || ""}
                      onChange={(e) =>
                        setContent((prev) => ({
                          ...prev,
                          location: e.target.value,
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-sm"
                      placeholder={DEFAULT_CONTENT.location}
                    />
                  </label>
                </div>
              )}
            </div>
          </div>
          )}

          {/* 4. Both-Sides Cross-Pack Sticker Tray (Collapsible) */}
          {(studioMode === "advanced" || activeStep === "embellish") && (
          <div className="rounded-xl border border-hairline bg-parchment/60">
            <div className="flex items-center justify-between gap-2 pr-2">
            <button
              type="button"
              aria-expanded={showStickersDrawer}
              aria-controls="studio-stickers-drawer"
              onClick={() => setShowStickersDrawer((open) => !open)}
              className="flex flex-1 items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-linen/50 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
            >
              <span className="flex items-center gap-2 min-w-0">
                <StickerIcon className="h-3.5 w-3.5 shrink-0 text-brass-ink" />
                <span className="text-[13px] font-semibold text-espresso">
                  Stickers (Optional)
                </span>
                <span className="text-xs font-normal text-brass-ink">
                  ({snapshot.placedStickers.length}/{MAX_PLACED_STICKERS})
                </span>
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-umber transition-transform duration-200 ${
                  showStickersDrawer ? "rotate-180" : ""
                }`}
              />
            </button>
            {stickerHistory.length > 0 && (
              <button
                type="button"
                onClick={undoStickerChange}
                title="Undo last sticker change (Cmd/Ctrl+Z)"
                className="inline-flex min-h-9 sm:min-h-0 shrink-0 items-center gap-1 rounded-full border border-input-border bg-white px-2.5 py-1 text-xs font-medium text-espresso hover:bg-linen"
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                Undo
              </button>
            )}
            </div>

            {showStickersDrawer && (
              <div
                id="studio-stickers-drawer"
                className="space-y-3 border-t border-[#e6dccb] px-4 pb-4 pt-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-[#6c5b4b]">
                    Place stickers on:
                  </span>
                  <div
                    role="group"
                    aria-label="Target postcard face for new stickers"
                    className="inline-flex items-center rounded-lg bg-[#efe7da] p-0.5 text-xs"
                  >
                    <button
                      type="button"
                      aria-pressed={!isFlipped}
                      onClick={() => {
                        setSelectedStickerId(null);
                        setIsFlipped(false);
                      }}
                      className={`min-h-11 lg:min-h-0 rounded-md px-3 py-1 font-medium transition-colors ${
                        !isFlipped
                          ? "bg-[#29221d] text-[#f7f3eb] shadow-2xs"
                          : "text-[#5d4f43] hover:text-[#29221d]"
                      }`}
                    >
                      Front
                    </button>
                    <button
                      type="button"
                      aria-pressed={isFlipped}
                      onClick={() => {
                        setSelectedStickerId(null);
                        setIsFlipped(true);
                      }}
                      className={`min-h-11 lg:min-h-0 rounded-md px-3 py-1 font-medium transition-colors ${
                        isFlipped
                          ? "bg-[#29221d] text-[#f7f3eb] shadow-2xs"
                          : "text-[#5d4f43] hover:text-[#29221d]"
                      }`}
                    >
                      Back
                    </button>
                  </div>
                </div>

                {orderedPacks.length === 0 ? (
                  <p className="text-xs text-[#6c5b4b]">
                    No sticker packs are available right now.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {orderedPacks.map((pack) => {
                        const active = currentPack?.slug === pack.slug;
                        return (
                          <button
                            key={pack.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setActivePackSlug(pack.slug)}
                            className={`min-h-11 sm:min-h-0 rounded-full border px-2.5 py-1 text-xs font-medium ${
                              active
                                ? "border-[#29221d] bg-[#29221d] text-[#f7f3eb]"
                                : "border-[#d9ccb8] bg-white text-[#5d4f43]"
                            }`}
                          >
                            {pack.name}
                          </button>
                        );
                      })}
                    </div>

                    {currentPack && (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-1">
                        {currentPack.stickers.map((stk) => (
                          <button
                            key={stk.id}
                            type="button"
                            onClick={() => addStickerToCurrentFace(stk)}
                            title={`Add ${stk.label} to ${isFlipped ? "back" : "front"}`}
                            className="flex flex-col items-center gap-1 rounded-lg border border-[#dfd4c1] bg-white p-2 hover:border-[#29221d] transition-colors"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={stk.imageUrl}
                              alt={stk.label}
                              loading="lazy"
                              decoding="async"
                              className="h-10 w-10 object-contain"
                            />
                            <span className="text-xs truncate w-full text-center text-[#5d4f43]">
                              {stk.label}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {lastAddedStickerNotice && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d9ccb8] bg-[#fcf9f2] px-3 py-2 text-xs text-[#29221d]"
                  >
                    <span>
                      Added &ldquo;{lastAddedStickerNotice.label}&rdquo; to{" "}
                      {lastAddedStickerNotice.face === "front" ? "Front" : "Back"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setMobilePane("preview");
                        setLastAddedStickerNotice(null);
                      }}
                      className="lg:hidden shrink-0 font-medium text-[#73563a] underline underline-offset-4 hover:text-[#29221d]"
                    >
                      View in Preview →
                    </button>
                  </div>
                )}

                {stickerLimitNotice && (
                  <p role="alert" className="text-xs text-ochre-warn">
                    {stickerLimitNotice}
                  </p>
                )}
              </div>
            )}
          </div>
          )}

          {/* Progressive disclosure for optional style overrides */}
          {(studioMode === "advanced" || activeStep === "style" || activeStep === "embellish") && (
          <div className="rounded-xl border border-hairline bg-parchment/60">
            <button
              type="button"
              aria-expanded={showStyleDrawer}
              aria-controls="studio-style-drawer"
              onClick={() => setShowStyleDrawer((open) => !open)}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-linen/50 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
            >
              <span className="flex items-center gap-2 min-w-0">
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-brass-ink" />
                <span className="text-[13px] font-semibold text-espresso">
                  Customize Style &amp; Atmosphere
                </span>
                <span className="truncate text-xs font-normal text-brass-ink">
                  {styleSummaryParts.join(" · ")}
                </span>
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-[#6c5b4b] transition-transform duration-200 ${
                  showStyleDrawer ? "rotate-180" : ""
                }`}
              />
            </button>

            {showStyleDrawer && (
              <div
                id="studio-style-drawer"
                className="space-y-3 border-t border-[#e6dccb] px-4 pb-4 pt-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block text-xs">
                    <span className="text-[#6c5b4b]">Font</span>
                    <select
                      value={snapshot.font.slug}
                      onChange={(e) => {
                        const next = availableFonts.find(
                          (f) => f.slug === e.target.value
                        );
                        if (next) {
                          setSnapshot((prev) => ({ ...prev, font: next }));
                        }
                      }}
                      className="mt-1 min-h-11 lg:min-h-0 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5 text-base sm:text-xs"
                    >
                      {availableFonts.map((f) => (
                        <option key={f.slug} value={f.slug}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-xs">
                    <span className="text-[#6c5b4b]">Frame Shape</span>
                    <select
                      value={snapshot.layoutConfig.frameShape}
                      onChange={(e) =>
                        setSnapshot((prev) => ({
                          ...prev,
                          layoutConfig: {
                            ...prev.layoutConfig,
                            frameShape: e.target.value as FrameShape,
                          },
                        }))
                      }
                      className="mt-1 min-h-11 lg:min-h-0 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5 text-base sm:text-xs"
                    >
                      {FRAME_SHAPE_OPTIONS.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-xs">
                    <span className="text-[#6c5b4b]">Inner Border</span>
                    <select
                      value={snapshot.layoutConfig.innerBorder}
                      onChange={(e) =>
                        setSnapshot((prev) => ({
                          ...prev,
                          layoutConfig: {
                            ...prev.layoutConfig,
                            innerBorder: e.target.value as InnerBorderStyle,
                          },
                        }))
                      }
                      className="mt-1 min-h-11 lg:min-h-0 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5 text-base sm:text-xs"
                    >
                      {INNER_BORDER_OPTIONS.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-xs">
                    <span className="text-[#6c5b4b]">Photo Placement</span>
                    <select
                      value={snapshot.layoutConfig.photoPlacement}
                      onChange={(e) =>
                        setSnapshot((prev) => ({
                          ...prev,
                          layoutConfig: {
                            ...prev.layoutConfig,
                            photoPlacement: e.target.value as PhotoPlacement,
                          },
                        }))
                      }
                      className="mt-1 min-h-11 lg:min-h-0 w-full rounded-lg border border-[#d9ccb8] bg-white px-2.5 py-1.5 text-base sm:text-xs"
                    >
                      {PHOTO_PLACEMENT_OPTIONS.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div>
                  <span className="text-xs text-[#6c5b4b]">Motion Mood</span>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {MOTION_MOOD_OPTIONS.map((m) => {
                      const active = snapshot.motionMood === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            setSnapshot((prev) => ({
                              ...prev,
                              motionMood: m.id,
                            }))
                          }
                          className={`min-h-11 lg:min-h-0 rounded-full px-3 py-1 text-xs font-medium border ${
                            active
                              ? "border-[#29221d] bg-[#29221d] text-[#f7f3eb]"
                              : "border-[#d9ccb8] bg-white text-[#5d4f43]"
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Atmosphere Controls (Audio & Ambient Effects) */}
                <div className="border-t border-[#e6dccb] pt-3 space-y-2.5">
                  <span className="block text-xs font-medium text-[#6c5b4b]">
                    Atmosphere
                  </span>

                  {worldAudio.kind === "none" &&
                  worldAmbient.kind === "none" ? (
                    <p className="text-xs text-[#6c5b4b]">
                      This Theme World uses clean paper with no audio or ambient
                      motion.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {worldAudio.kind !== "none" && (
                        <div className="flex items-center justify-between gap-3 rounded-lg border border-[#dfd4c1] bg-white px-3 py-2">
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 text-xs font-medium text-[#29221d] truncate">
                              <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#73563a]" />
                              <span className="truncate">
                                {worldAudio.title || "Theme Soundtrack"}
                              </span>
                            </p>
                            <p className="mt-0.5 text-xs text-[#6c5b4b]">
                              Plays when guests unseal your postcard.
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-pressed={snapshot.audio.kind !== "none"}
                            onClick={() =>
                              setSnapshot((prev) => ({
                                ...prev,
                                audio:
                                  prev.audio.kind !== "none"
                                    ? { kind: "none" }
                                    : worldAudio,
                              }))
                            }
                            className={`min-h-11 sm:min-h-0 shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                              snapshot.audio.kind !== "none"
                                ? "border-[#29221d] bg-[#29221d] text-[#f7f3eb]"
                                : "border-[#d9ccb8] bg-[#f7f3eb] text-[#5d4f43] hover:border-[#8b6b4a]"
                            }`}
                          >
                            {snapshot.audio.kind !== "none" ? "On" : "Off"}
                          </button>
                        </div>
                      )}

                      {worldAmbient.kind !== "none" && (
                        <div className="flex items-center justify-between gap-3 rounded-lg border border-[#dfd4c1] bg-white px-3 py-2">
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 text-xs font-medium text-[#29221d] truncate">
                              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#73563a]" />
                              <span className="truncate">
                                {AMBIENT_EFFECT_LABELS[worldAmbient.kind] ??
                                  worldAmbient.kind}
                              </span>
                            </p>
                            <p className="mt-0.5 text-xs text-[#6c5b4b]">
                              Subtle motion around the postcard stage.
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-pressed={snapshot.ambientEffect.kind !== "none"}
                            onClick={() =>
                              setSnapshot((prev) => ({
                                ...prev,
                                ambientEffect:
                                  prev.ambientEffect.kind !== "none"
                                    ? { kind: "none" }
                                    : worldAmbient,
                              }))
                            }
                            className={`min-h-11 sm:min-h-0 shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                              snapshot.ambientEffect.kind !== "none"
                                ? "border-[#29221d] bg-[#29221d] text-[#f7f3eb]"
                                : "border-[#d9ccb8] bg-[#f7f3eb] text-[#5d4f43] hover:border-[#8b6b4a]"
                            }`}
                          >
                            {snapshot.ambientEffect.kind !== "none"
                              ? "On"
                              : "Off"}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
          )}

          {draftRestored && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3.5 text-xs text-body-ink">
              <span>Restored your saved draft from this device.</span>
              {confirmReset ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={clearSavedDraft}
                    className="inline-flex min-h-9 sm:min-h-0 items-center rounded-full bg-wax-error px-3 py-1 text-xs font-medium text-white hover:bg-[#9f1239]"
                  >
                    Confirm reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="inline-flex min-h-9 sm:min-h-0 items-center rounded-full border border-input-border bg-cotton px-3 py-1 text-xs font-medium text-espresso hover:bg-linen"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex min-h-11 lg:min-h-0 items-center font-medium text-espresso underline underline-offset-4 hover:opacity-80"
                >
                  Reset draft
                </button>
              )}
            </div>
          )}

          {isLoaded && !isSignedIn && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3.5 text-xs text-body-ink">
              <span>
                Sign in to publish and track RSVPs—your draft is saved on this
                device.
              </span>
              <Link
                href="/sign-in?redirect_url=/create"
                className="inline-flex min-h-11 lg:min-h-0 shrink-0 items-center rounded-full bg-espresso px-3.5 py-1.5 text-xs font-medium text-parchment hover:bg-espresso-hover"
              >
                Sign in to publish
              </Link>
            </div>
          )}

          {publishError && (
            <div
              role="alert"
              className="rounded-xl border border-wax-error/30 bg-wax-error-bg px-3.5 py-2.5 text-[13px] text-wax-error space-y-2"
            >
              <p>{publishError}</p>
              {publishNeedsAuth && (
                <Link
                  href="/sign-in?redirect_url=/create"
                  className="inline-flex min-h-11 lg:min-h-0 items-center rounded-full bg-espresso px-3.5 py-1.5 text-xs font-medium text-parchment hover:bg-espresso-hover"
                >
                  Sign in to publish
                </Link>
              )}
            </div>
          )}

          {studioMode === "guided" && activeStep !== "send" ? (
            <div className="flex items-center justify-between gap-3 pt-2">
              {activeStep !== "write" ? (
                <button
                  type="button"
                  onClick={() =>
                    setActiveStep(
                      activeStep === "style" ? "write" : "style"
                    )
                  }
                  className="inline-flex min-h-11 items-center rounded-full border border-input-border bg-white px-5 py-2.5 text-sm font-medium text-espresso hover:bg-parchment"
                >
                  Back
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => {
                  if (activeStep === "write") {
                    setActiveStep("style");
                  } else if (activeStep === "style") {
                    setActiveStep("embellish");
                    setShowStickersDrawer(true);
                  } else {
                    setActiveStep("send");
                  }
                }}
                className="inline-flex min-h-11 items-center rounded-full bg-espresso px-6 py-2.5 text-sm font-medium text-parchment hover:bg-espresso-hover"
              >
                {activeStep === "write"
                  ? "Next: Style →"
                  : activeStep === "style"
                    ? "Next: Embellish →"
                    : "Next: Review & Send →"}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {studioMode === "guided" && (
                <div className="rounded-xl border border-hairline bg-parchment/70 p-4 text-[13px] text-body-ink space-y-1">
                  <p className="font-semibold text-espresso">Ready to seal?</p>
                  <p>
                    Mode: <span className="font-medium text-espresso">{mode === "personal" ? "Personal (1:1)" : "Group (RSVP)"}</span> · World: <span className="font-medium text-espresso">{snapshot.themeWorldName ?? "Classic Letterpress"}</span> · Stickers: <span className="font-medium text-espresso">{snapshot.placedStickers.length}</span>
                  </p>
                </div>
              )}
              <button
                type="submit"
                disabled={publishing || uploading}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-espresso px-6 py-3.5 text-sm font-medium text-parchment shadow-sm transition-transform hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {publishing ? "Sealing & Publishing..." : "Publish & Get Share Link"}
              </button>
            </div>
          )}
        </form>

        {/* Right: Live tactile preview with both-sides interactive StickerCanvas */}
        <div
          className={`${
            mobilePane === "preview" ? "block" : "hidden lg:block"
          } lg:col-span-7`}
        >
          <div className="sticky top-20 space-y-3">
            <div
              className="relative overflow-visible rounded-2xl border border-[#dfd4c1] p-5 sm:p-10 transition-colors duration-300"
              style={{
                backgroundColor: surface.deskBg,
                backgroundImage: surface.deskTextureUrl
                  ? `url("${surface.deskTextureUrl}")`
                  : undefined,
                backgroundSize: "cover",
              }}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"
              >
                <AmbientLayer
                  effect={snapshot.ambientEffect}
                  contained
                  boosted={previewView === "card" || previewEnvelopeUnsealed}
                />
              </div>

              <div className="relative z-10 mb-6 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    className={`inline-flex rounded-full p-1 backdrop-blur-xs ${
                      isLightDeskInk
                        ? "bg-white/15 ring-1 ring-white/20"
                        : "bg-black/10 ring-1 ring-black/5"
                    }`}
                  >
                    <button
                      type="button"
                      aria-pressed={previewView === "card"}
                      onClick={() => setPreviewView("card")}
                      className={`min-h-11 sm:min-h-0 rounded-full px-3.5 py-1 text-xs font-medium transition-colors ${
                        previewView === "card"
                          ? "bg-white text-[#29221d] shadow-xs"
                          : "opacity-85 hover:opacity-100"
                      }`}
                      style={
                        previewView === "card" ? undefined : { color: deskInk }
                      }
                    >
                      Postcard
                    </button>
                    <button
                      type="button"
                      aria-pressed={previewView === "envelope"}
                      onClick={() => {
                        setSelectedStickerId(null);
                        setPreviewEnvelopeUnsealed(false);
                        setPreviewView("envelope");
                      }}
                      className={`min-h-11 sm:min-h-0 rounded-full px-3.5 py-1 text-xs font-medium transition-colors ${
                        previewView === "envelope"
                          ? "bg-white text-[#29221d] shadow-xs"
                          : "opacity-85 hover:opacity-100"
                      }`}
                      style={
                        previewView === "envelope"
                          ? undefined
                          : { color: deskInk }
                      }
                    >
                      Envelope
                    </button>
                  </div>

                  {isUsingSamplePreview && (
                    <div className="inline-flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium backdrop-blur-xs ${
                          isLightDeskInk
                            ? "bg-white/15 text-[#fcf9f2] ring-1 ring-white/25"
                            : "bg-black/10 text-[#29221d] ring-1 ring-black/10"
                        }`}
                      >
                        Sample preview
                      </span>
                      <button
                        type="button"
                        onClick={fillExampleContent}
                        className={`inline-flex min-h-11 sm:min-h-0 items-center rounded-full px-2.5 py-1 text-xs font-medium underline underline-offset-4 transition-opacity hover:opacity-100 ${
                          isLightDeskInk
                            ? "text-[#fcf9f2]/90"
                            : "text-[#29221d]/85"
                        }`}
                      >
                        Fill example
                      </button>
                    </div>
                  )}
                </div>

                {previewView === "card" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStickerId(null);
                      setIsFlipped((f) => !f);
                    }}
                    className="inline-flex min-h-11 sm:min-h-0 items-center gap-1.5 rounded-full bg-white/90 px-3.5 py-1.5 text-xs font-medium text-[#29221d] shadow-xs hover:bg-white"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    {isFlipped ? "Show Front" : "Flip to Back"}
                  </button>
                ) : (
                  previewEnvelopeUnsealed && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStickerId(null);
                          setIsFlipped((f) => !f);
                        }}
                        className="inline-flex min-h-11 sm:min-h-0 items-center gap-1.5 rounded-full bg-white/90 px-3.5 py-1.5 text-xs font-medium text-[#29221d] shadow-xs hover:bg-white"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                        {isFlipped ? "Show Front" : "Flip to Back"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStickerId(null);
                          setPreviewEnvelopeUnsealed(false);
                        }}
                        className="inline-flex min-h-11 sm:min-h-0 items-center gap-1.5 rounded-full bg-white/90 px-3.5 py-1.5 text-xs font-medium text-[#29221d] shadow-xs hover:bg-white"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Re-seal Envelope
                      </button>
                    </div>
                  )
                )}
              </div>

              <div className="relative z-10">
                {previewView === "card" ? (
                  <FlippablePostcard
                    isFlipped={isFlipped}
                    motionMood={snapshot.motionMood}
                    front={
                      <PostcardFrontFace
                        theme={snapshot}
                        content={previewContent}
                        photoUrl={photoUrl}
                        isPreview
                        overlay={
                          <StickerCanvas
                            face="front"
                            stickers={snapshot.placedStickers}
                            motionMood={snapshot.motionMood}
                            editable={!isFlipped}
                            dockMobileToolbar
                            selectedId={selectedStickerId}
                            onSelect={setSelectedStickerId}
                            onChange={updatePlacedSticker}
                            onDelete={deletePlacedSticker}
                          />
                        }
                      />
                    }
                    back={
                      <PostcardBackFace
                        theme={snapshot}
                        content={previewContent}
                        isPreview
                        overlay={
                          <StickerCanvas
                            face="back"
                            stickers={snapshot.placedStickers}
                            motionMood={snapshot.motionMood}
                            editable={isFlipped}
                            dockMobileToolbar
                            selectedId={selectedStickerId}
                            onSelect={setSelectedStickerId}
                            onChange={updatePlacedSticker}
                            onDelete={deletePlacedSticker}
                          />
                        }
                      />
                    }
                  />
                ) : (
                  <EnvelopeScene
                    envelope={envelope}
                    motionMood={snapshot.motionMood}
                    themeWorldSlug={snapshot.themeWorldSlug}
                    accentColor={surface.accentColor}
                    cardBg={surface.cardBg}
                    ambientEffect={snapshot.ambientEffect}
                    isDark={surface.isDark}
                    senderLabel={previewContent.senderName}
                    recipientLabel={previewContent.recipientName}
                    isUnsealed={previewEnvelopeUnsealed}
                    onUnseal={() => {
                      setPreviewEnvelopeUnsealed(true);
                      previewAudioRef.current?.playFromGesture();
                    }}
                  >
                    <FlippablePostcard
                      isFlipped={isFlipped}
                      motionMood={snapshot.motionMood}
                      front={
                        <PostcardFrontFace
                          theme={snapshot}
                          content={previewContent}
                          photoUrl={photoUrl}
                          isPreview
                          overlay={
                            <StickerCanvas
                              face="front"
                              stickers={snapshot.placedStickers}
                              motionMood={snapshot.motionMood}
                              editable={previewEnvelopeUnsealed && !isFlipped}
                              dockMobileToolbar
                              selectedId={selectedStickerId}
                              onSelect={setSelectedStickerId}
                              onChange={updatePlacedSticker}
                              onDelete={deletePlacedSticker}
                            />
                          }
                        />
                      }
                      back={
                        <PostcardBackFace
                          theme={snapshot}
                          content={previewContent}
                          isPreview
                          overlay={
                            <StickerCanvas
                              face="back"
                              stickers={snapshot.placedStickers}
                              motionMood={snapshot.motionMood}
                              editable={previewEnvelopeUnsealed && isFlipped}
                              dockMobileToolbar
                              selectedId={selectedStickerId}
                              onSelect={setSelectedStickerId}
                              onChange={updatePlacedSticker}
                              onDelete={deletePlacedSticker}
                            />
                          }
                        />
                      }
                    />
                  </EnvelopeScene>
                )}

                {snapshot.audio.kind !== "none" && (
                  <div className="mt-6">
                    <ThemeAudioPlayer
                      ref={previewAudioRef}
                      audio={snapshot.audio}
                      accentColor={surface.accentColor}
                    />
                  </div>
                )}
              </div>
            </div>

            {selectedActiveSticker && (
              <div className="sm:hidden">
                <StickerMobileToolbar
                  sticker={selectedActiveSticker}
                  maxZIndex={maxStickerZIndex}
                  onUpdate={updatePlacedSticker}
                  onDelete={deletePlacedSticker}
                  onDeselect={() => setSelectedStickerId(null)}
                />
              </div>
            )}
          </div>

          <div className="lg:hidden mt-6 space-y-3">
            {publishError && (
              <div
                role="alert"
                className="rounded-xl border border-wax-error/30 bg-wax-error-bg px-3.5 py-2.5 text-xs text-wax-error space-y-2"
              >
                <p>{publishError}</p>
                {publishNeedsAuth && (
                  <Link
                    href="/sign-in?redirect_url=/create"
                    className="inline-flex items-center rounded-full bg-espresso px-3.5 py-1.5 text-xs font-medium text-parchment hover:bg-espresso-hover"
                  >
                    Sign in to publish
                  </Link>
                )}
              </div>
            )}
            <button
              type="button"
              disabled={publishing || uploading}
              onClick={() => void submitPublish()}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#29221d] px-6 py-3.5 text-sm font-medium text-[#f7f3eb] shadow-sm transition-transform hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {publishing
                ? "Sealing & Publishing..."
                : "Publish & Get Share Link"}
            </button>
          </div>
        </div>
        </div>
      </main>
    </div>
  );
}
