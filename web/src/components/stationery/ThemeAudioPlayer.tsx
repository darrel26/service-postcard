"use client";

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Music, Volume2, VolumeX } from "lucide-react";
import {
  parseSpotifyEmbedUrl,
  type ThemeAudioConfig,
} from "@/lib/themes";

export interface ThemeAudioHandle {
  playFromGesture: () => void;
}

interface ThemeAudioPlayerProps {
  audio?: ThemeAudioConfig | null;
  accentColor?: string;
  visible?: boolean;
}

export const ThemeAudioPlayer = forwardRef<
  ThemeAudioHandle,
  ThemeAudioPlayerProps
>(function ThemeAudioPlayer(
  { audio, accentColor = "#a8382b", visible = true },
  ref
) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  useImperativeHandle(ref, () => ({
    playFromGesture() {
      if (!audio || audio.kind !== "uploaded" || !audioRef.current) return;
      audioRef.current.volume = 0.45;
      const playPromise = audioRef.current.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      } else {
        setIsPlaying(true);
      }
    },
  }));

  if (!audio || audio.kind === "none") {
    return null;
  }

  if (audio.kind === "spotify") {
    if (!visible) return null;
    const embedUrl = parseSpotifyEmbedUrl(audio.spotifyUrl);
    if (!embedUrl) return null;

    return (
      <div className="mx-auto w-full max-w-md rounded-xl overflow-hidden shadow-md">
        <iframe
          src={embedUrl}
          title={audio.title || "Spotify Track"}
          width="100%"
          height="80"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          loading="lazy"
          className="border-0 block"
        />
      </div>
    );
  }

  if (audio.kind === "uploaded" && audio.audioUrl) {
    const toggleAudio = () => {
      const el = audioRef.current;
      if (!el) return;
      if (!isPlaying) {
        el.volume = 0.45;
        el.muted = false;
        setIsMuted(false);
        el.play()
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      } else {
        el.muted = !el.muted;
        setIsMuted(el.muted);
      }
    };

    return (
      <>
        <audio ref={audioRef} src={audio.audioUrl} loop preload="none" />
        {visible && (
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={toggleAudio}
              aria-label={
                !isPlaying
                  ? "Play theme music"
                  : isMuted
                    ? "Unmute theme music"
                    : "Mute theme music"
              }
              className="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium shadow-xs backdrop-blur-xs transition cursor-pointer"
              style={{
                borderColor: accentColor,
                backgroundColor: "rgba(255,255,255,0.82)",
                color: "#29221d",
              }}
            >
              {!isPlaying ? (
                <>
                  <Music className="h-3.5 w-3.5" style={{ color: accentColor }} />
                  <span>{audio.title ? `Play: ${audio.title}` : "Play Music"}</span>
                </>
              ) : isMuted ? (
                <>
                  <VolumeX className="h-3.5 w-3.5" style={{ color: accentColor }} />
                  <span>Unmute</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5" style={{ color: accentColor }} />
                  <span>{audio.title || "Playing · Mute"}</span>
                </>
              )}
            </button>
          </div>
        )}
      </>
    );
  }

  return null;
});
