"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Pause, Play } from "lucide-react";
import {
  getAccessibleInk,
  parseSpotifyEmbedUrl,
  type ThemeAudioConfig,
} from "@/lib/themes";

export interface ThemeAudioHandle {
  playFromGesture: () => void;
  prepareFromGesture: () => void;
  fadeInFromPrepared: () => void;
}

interface ThemeAudioPlayerProps {
  audio?: ThemeAudioConfig | null;
  accentColor?: string;
  visible?: boolean;
}

interface SpotifyEmbedController {
  play: () => void;
  pause?: () => void;
  togglePlay?: () => void;
  loadUri?: (uri: string) => void;
  destroy: () => void;
}

interface SpotifyIframeApi {
  createController: (
    element: HTMLElement,
    options: {
      uri: string;
      width?: string | number;
      height?: string | number;
      theme?: string;
    },
    callback: (controller: SpotifyEmbedController) => void
  ) => void;
}

type SpotifyApiWaiter = {
  resolve: (api: SpotifyIframeApi) => void;
  reject: (err: Error) => void;
};

declare global {
  interface Window {
    onSpotifyIframeApiReady?: ((api: SpotifyIframeApi) => void) & {
      __isServicePostcardDispatcher?: boolean;
    };
    __spotifyIframeApi?: SpotifyIframeApi;
    __spotifyIframeApiQueue?: SpotifyApiWaiter[];
  }
}

const SPOTIFY_IFRAME_API_SRC = "https://open.spotify.com/embed/iframe-api/v1";
const SPOTIFY_URI_REGEX =
  /^https:\/\/open\.spotify\.com\/(track|album|playlist)\/([A-Za-z0-9]+)(\?.*)?$/;

function parseSpotifyUri(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const match = SPOTIFY_URI_REGEX.exec(rawUrl.trim());
  if (!match) return null;
  const [, kind, id] = match;
  return `spotify:${kind}:${id}`;
}

function loadSpotifyIframeApi(): Promise<SpotifyIframeApi> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Window unavailable"));
  }
  if (window.__spotifyIframeApi) {
    return Promise.resolve(window.__spotifyIframeApi);
  }

  return new Promise<SpotifyIframeApi>((resolve, reject) => {
    if (!window.__spotifyIframeApiQueue) {
      window.__spotifyIframeApiQueue = [];
    }
    window.__spotifyIframeApiQueue.push({ resolve, reject });

    if (!window.onSpotifyIframeApiReady?.__isServicePostcardDispatcher) {
      const previousHandler = window.onSpotifyIframeApiReady;
      const dispatcher = (api: SpotifyIframeApi) => {
        window.__spotifyIframeApi = api;
        const waiters = window.__spotifyIframeApiQueue ?? [];
        window.__spotifyIframeApiQueue = [];
        for (const waiter of waiters) {
          waiter.resolve(api);
        }
        if (typeof previousHandler === "function") {
          try {
            previousHandler(api);
          } catch {
            // Ignore errors from any third-party handler
          }
        }
      };
      dispatcher.__isServicePostcardDispatcher = true;
      window.onSpotifyIframeApiReady = dispatcher;
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${SPOTIFY_IFRAME_API_SRC}"]`
    );
    if (!existingScript) {
      const script = document.createElement("script");
      script.src = SPOTIFY_IFRAME_API_SRC;
      script.async = true;
      script.onerror = () => {
        const waiters = window.__spotifyIframeApiQueue ?? [];
        window.__spotifyIframeApiQueue = [];
        const err = new Error("Failed to load Spotify iFrame API");
        for (const waiter of waiters) {
          waiter.reject(err);
        }
      };
      document.body.appendChild(script);
    }
  });
}

export const ThemeAudioPlayer = forwardRef<
  ThemeAudioHandle,
  ThemeAudioPlayerProps
>(function ThemeAudioPlayer(
  { audio, accentColor = "#a8382b", visible = true },
  ref
) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fadeTimerRef = useRef<number | null>(null);
  const spotifyHostRef = useRef<HTMLDivElement | null>(null);
  const spotifyControllerRef = useRef<SpotifyEmbedController | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [playError, setPlayError] = useState<string | null>(null);
  const [spotifyControllerReady, setSpotifyControllerReady] = useState(false);

  const spotifyUri =
    audio?.kind === "spotify" ? parseSpotifyUri(audio.spotifyUrl) : null;
  const spotifyEmbedUrl =
    audio?.kind === "spotify" ? parseSpotifyEmbedUrl(audio.spotifyUrl) : null;

  useEffect(() => {
    setPlayError(null);
    setIsPlaying(false);
  }, [audio?.audioUrl, audio?.kind]);

  useEffect(() => {
    if (!spotifyUri) {
      setSpotifyControllerReady(false);
      return;
    }

    let cancelled = false;
    setSpotifyControllerReady(false);

    loadSpotifyIframeApi()
      .then((api) => {
        if (cancelled) return;
        const host = spotifyHostRef.current;
        if (!host) return;

        // Spotify's createController replaces the target element with an iframe,
        // so mount into a dedicated imperative child inside the React-owned host.
        host.innerHTML = "";
        const mountNode = document.createElement("div");
        host.appendChild(mountNode);

        api.createController(
          mountNode,
          {
            uri: spotifyUri,
            width: "100%",
            height: 80,
          },
          (controller) => {
            if (cancelled) {
              try {
                controller.destroy();
              } catch {
                // Ignore teardown error
              }
              return;
            }
            spotifyControllerRef.current = controller;
            setSpotifyControllerReady(true);
          }
        );
      })
      .catch(() => {
        if (!cancelled) {
          setSpotifyControllerReady(false);
        }
      });

    return () => {
      cancelled = true;
      const controller = spotifyControllerRef.current;
      spotifyControllerRef.current = null;
      if (controller) {
        try {
          controller.destroy();
        } catch {
          // Ignore teardown error
        }
      }
      if (spotifyHostRef.current) {
        spotifyHostRef.current.innerHTML = "";
      }
      setSpotifyControllerReady(false);
    };
  }, [spotifyUri]);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current !== null) {
        window.clearInterval(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
    };
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      playFromGesture() {
        if (!audio) return;

        if (audio.kind === "spotify") {
          try {
            spotifyControllerRef.current?.play();
          } catch {
            // Gracefully remain ready for 1-tap play when blocked by iframe policy
          }
          return;
        }

        if (audio.kind !== "uploaded" || !audioRef.current) return;
        audioRef.current.muted = false;
        audioRef.current.volume = 0.45;
        const playPromise = audioRef.current.play();
        if (playPromise && typeof playPromise.then === "function") {
          playPromise
            .then(() => {
              setIsPlaying(true);
              setPlayError(null);
            })
            .catch(() => setIsPlaying(false));
        } else {
          setIsPlaying(true);
          setPlayError(null);
        }
      },
      prepareFromGesture() {
        if (!audio || audio.kind !== "uploaded" || !audioRef.current) return;
        const el = audioRef.current;
        try {
          el.muted = true;
          el.volume = 0;
          const playPromise = el.play();
          if (playPromise && typeof playPromise.catch === "function") {
            playPromise.catch(() => {
              // Autoplay blocked or muted; user can still play manually later
            });
          }
        } catch {
          // Ignore restricted playback errors
        }
      },
      fadeInFromPrepared() {
        if (!audio) return;

        if (audio.kind === "spotify") {
          try {
            spotifyControllerRef.current?.play();
          } catch {
            // Gracefully remain ready for 1-tap play
          }
          return;
        }

        if (audio.kind !== "uploaded" || !audioRef.current) return;
        const el = audioRef.current;
        if (fadeTimerRef.current !== null) {
          window.clearInterval(fadeTimerRef.current);
          fadeTimerRef.current = null;
        }

        try {
          el.muted = false;
          if (el.paused) {
            el.volume = 0.45;
            const playPromise = el.play();
            if (playPromise && typeof playPromise.then === "function") {
              playPromise
                .then(() => {
                  setIsPlaying(true);
                  setPlayError(null);
                })
                .catch(() => setIsPlaying(false));
            }
            return;
          }

          setIsPlaying(true);
          setPlayError(null);
          const targetVolume = 0.45;
          const steps = 9;
          let step = 0;
          fadeTimerRef.current = window.setInterval(() => {
            step += 1;
            try {
              el.volume = Math.min(targetVolume, (step / steps) * targetVolume);
            } catch {
              // iOS Safari treats HTMLMediaElement.volume as read-only
              if (fadeTimerRef.current !== null) {
                window.clearInterval(fadeTimerRef.current);
                fadeTimerRef.current = null;
              }
              return;
            }
            if (step >= steps && fadeTimerRef.current !== null) {
              window.clearInterval(fadeTimerRef.current);
              fadeTimerRef.current = null;
            }
          }, 50);
        } catch {
          setIsPlaying(false);
        }
      },
    }),
    [audio]
  );

  if (!audio || audio.kind === "none") {
    return null;
  }

  if (audio.kind === "spotify") {
    if (!spotifyUri || !spotifyEmbedUrl) return null;

    return (
      <div
        className={
          visible
            ? "mx-auto w-full max-w-md rounded-xl overflow-hidden shadow-lg ring-1 ring-white/10"
            : "!mt-0 h-0 overflow-hidden opacity-0 pointer-events-none"
        }
        aria-hidden={!visible || undefined}
      >
        <div
          ref={spotifyHostRef}
          className={
            spotifyControllerReady
              ? "block w-full"
              : "h-0 overflow-hidden opacity-0 pointer-events-none"
          }
        />
        {visible && !spotifyControllerReady && (
          <iframe
            src={spotifyEmbedUrl}
            title={audio.title || "Spotify Track"}
            width="100%"
            height="80"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
            className="border-0 block"
          />
        )}
      </div>
    );
  }

  if (audio.kind === "uploaded" && audio.audioUrl) {
    const pillAccent =
      getAccessibleInk(accentColor, "#ffffff", "#29221d") === "#29221d"
        ? "#29221d"
        : accentColor;

    const toggleAudio = () => {
      const el = audioRef.current;
      if (!el) return;

      if (isPlaying) {
        el.pause();
        setIsPlaying(false);
        return;
      }

      setPlayError(null);
      el.volume = 0.45;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => {
            setIsPlaying(true);
            setPlayError(null);
          })
          .catch(() => {
            setIsPlaying(false);
            setPlayError("Unable to play audio right now.");
          });
      } else {
        setIsPlaying(true);
      }
    };

    const buttonLabel = isPlaying
      ? audio.title
        ? `Pause: ${audio.title}`
        : "Pause Music"
      : audio.title
        ? `Play: ${audio.title}`
        : "Play Music";

    return (
      <>
        <audio
          ref={audioRef}
          src={audio.audioUrl}
          loop
          preload="auto"
          onPlay={() => {
            setIsPlaying(true);
            setPlayError(null);
          }}
          onPause={() => setIsPlaying(false)}
        />
        {visible && (
          <div className="flex flex-col items-center justify-center gap-1.5">
            <button
              type="button"
              onClick={toggleAudio}
              aria-pressed={isPlaying}
              className="inline-flex min-h-11 lg:min-h-0 max-w-full items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium shadow-xs backdrop-blur-xs transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                borderColor: pillAccent,
                backgroundColor: "rgba(255,255,255,0.92)",
                color: "#29221d",
                outlineColor: pillAccent,
              }}
            >
              {isPlaying ? (
                <Pause
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: pillAccent }}
                />
              ) : (
                <Play
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: pillAccent }}
                />
              )}
              <span className="truncate">{buttonLabel}</span>
            </button>
            {playError && (
              <p
                role="alert"
                className="rounded-full bg-white/92 px-3 py-1 text-xs font-medium text-[#be123c] shadow-xs"
              >
                {playError}
              </p>
            )}
          </div>
        )}
      </>
    );
  }

  return null;
});
