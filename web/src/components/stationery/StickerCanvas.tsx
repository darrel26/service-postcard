"use client";

import { useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowUp,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Trash2,
} from "lucide-react";
import { getMoodSprings } from "@/lib/motion-presets";
import type { MotionMood, PlacedSticker } from "@/lib/themes";

interface StickerCanvasProps {
  face: "front" | "back";
  stickers: PlacedSticker[];
  motionMood: MotionMood;
  editable?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onChange?: (updated: PlacedSticker) => void;
  onDelete?: (id: string) => void;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function StickerCanvas({
  face,
  stickers,
  motionMood,
  editable = false,
  selectedId = null,
  onSelect,
  onChange,
  onDelete,
}: StickerCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prefersReduced = useReducedMotion();
  const springs = getMoodSprings(motionMood);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const faceStickers = stickers
    .filter((s) => s.face === face)
    .sort((a, b) => a.zIndex - b.zIndex);

  if (!editable && faceStickers.length === 0) {
    return null;
  }

  function startPointerDrag(
    e: React.PointerEvent<HTMLDivElement>,
    sticker: PlacedSticker
  ) {
    if (!editable || !onChange || !containerRef.current) return;
    e.stopPropagation();
    onSelect?.(sticker.id);

    const container = containerRef.current;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startXPct = sticker.xPct;
    const startYPct = sticker.yPct;

    setDraggingId(sticker.id);
    const target = e.currentTarget;
    target.setPointerCapture?.(e.pointerId);

    const handleMove = (moveEvent: PointerEvent) => {
      const dxPct = ((moveEvent.clientX - startClientX) / rect.width) * 100;
      const dyPct = ((moveEvent.clientY - startClientY) / rect.height) * 100;
      onChange({
        ...sticker,
        xPct: Math.round(clamp(startXPct + dxPct, 4, 96) * 10) / 10,
        yPct: Math.round(clamp(startYPct + dyPct, 4, 96) * 10) / 10,
      });
    };

    const handleUp = () => {
      setDraggingId(null);
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  }

  const maxZ = faceStickers.reduce((m, s) => Math.max(m, s.zIndex), 1);

  return (
    <div
      ref={containerRef}
      data-sticker-canvas={face}
      onClick={() => editable && onSelect?.(null)}
      className={`absolute inset-0 z-20 overflow-hidden ${
        editable ? "pointer-events-auto" : "pointer-events-none"
      }`}
    >
      {faceStickers.map((stk, index) => {
        const isSelected = editable && selectedId === stk.id;
        return (
          <div
            key={stk.id}
            style={{
              left: `${stk.xPct}%`,
              top: `${stk.yPct}%`,
              zIndex: 20 + stk.zIndex,
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 select-none"
          >
            <motion.div
              initial={
                prefersReduced
                  ? { opacity: 1 }
                  : {
                      scale: stk.scale * 1.28,
                      opacity: 0,
                      rotate: stk.rotationDeg - 6,
                    }
              }
              animate={{
                scale: stk.scale,
                opacity: 1,
                rotate: stk.rotationDeg,
              }}
              transition={
                prefersReduced
                  ? { duration: 0.15 }
                  : {
                      ...springs.stampThud,
                      delay: editable ? 0 : index * springs.staggerSeconds,
                    }
              }
              onPointerDown={(e) => startPointerDrag(e, stk)}
              onClick={(e) => {
                if (!editable) return;
                e.stopPropagation();
                onSelect?.(stk.id);
              }}
              className={`relative flex h-20 w-20 items-center justify-center ${
                editable
                  ? draggingId === stk.id
                    ? "cursor-grabbing"
                    : "cursor-grab"
                  : ""
              } ${
                isSelected
                  ? "ring-2 ring-amber-500 ring-offset-2 rounded-lg"
                  : ""
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={stk.imageUrl}
                alt={stk.label}
                draggable={false}
                className="h-full w-full object-contain drop-shadow-md pointer-events-none"
              />
            </motion.div>

            {/* Floating edit toolbar for selected sticker in Studio */}
            {isSelected && onChange && onDelete && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute left-1/2 top-full mt-2 -translate-x-1/2 z-50 flex items-center gap-1 rounded-full border border-[#d9ccb8] bg-[#29221d] px-2 py-1 text-[#f7f3eb] shadow-lg whitespace-nowrap"
              >
                <button
                  type="button"
                  title="Shrink"
                  onClick={() =>
                    onChange({
                      ...stk,
                      scale:
                        Math.round(clamp(stk.scale - 0.15, 0.4, 2.2) * 100) /
                        100,
                    })
                  }
                  className="rounded-full p-1 hover:bg-white/15"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title="Grow"
                  onClick={() =>
                    onChange({
                      ...stk,
                      scale:
                        Math.round(clamp(stk.scale + 0.15, 0.4, 2.2) * 100) /
                        100,
                    })
                  }
                  className="rounded-full p-1 hover:bg-white/15"
                >
                  <Plus className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title="Rotate left"
                  onClick={() =>
                    onChange({
                      ...stk,
                      rotationDeg: clamp(stk.rotationDeg - 15, -180, 180),
                    })
                  }
                  className="rounded-full p-1 hover:bg-white/15"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title="Rotate right"
                  onClick={() =>
                    onChange({
                      ...stk,
                      rotationDeg: clamp(stk.rotationDeg + 15, -180, 180),
                    })
                  }
                  className="rounded-full p-1 hover:bg-white/15"
                >
                  <RotateCw className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title="Bring forward"
                  onClick={() =>
                    onChange({
                      ...stk,
                      zIndex: maxZ + 1,
                    })
                  }
                  className="rounded-full p-1 hover:bg-white/15"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title="Remove sticker"
                  onClick={() => onDelete(stk.id)}
                  className="rounded-full p-1 text-rose-300 hover:bg-rose-500/25"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
