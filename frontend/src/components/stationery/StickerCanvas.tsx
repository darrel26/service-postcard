"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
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
  dockMobileToolbar?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onChange?: (updated: PlacedSticker) => void;
  onDelete?: (id: string) => void;
}

const STICKER_SCALE_MIN = 0.4;
const STICKER_SCALE_MAX = 2.2;
const STICKER_SCALE_STEP = 0.15;
const STICKER_ROTATION_MIN = -180;
const STICKER_ROTATION_MAX = 180;
const STICKER_ROTATION_STEP = 15;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function StickerCanvas({
  face,
  stickers,
  motionMood,
  editable = false,
  dockMobileToolbar = false,
  selectedId = null,
  onSelect,
  onChange,
  onDelete,
}: StickerCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const cleanupDragRef = useRef<(() => void) | null>(null);
  const prefersReduced = useReducedMotion();
  const springs = getMoodSprings(motionMood);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      cleanupDragRef.current?.();
    };
  }, []);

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
    // Ignore secondary pointers while a drag is already active.
    if (
      activePointerIdRef.current !== null &&
      activePointerIdRef.current !== e.pointerId
    ) {
      return;
    }
    e.stopPropagation();
    onSelect?.(sticker.id);

    const container = containerRef.current;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    cleanupDragRef.current?.();

    const pointerId = e.pointerId;
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startXPct = sticker.xPct;
    const startYPct = sticker.yPct;

    activePointerIdRef.current = pointerId;
    setDraggingId(sticker.id);
    const target = e.currentTarget;
    try {
      target.setPointerCapture?.(pointerId);
    } catch {
      // Synthetic pointer events in tests may not have an active pointerId
    }

    const handleMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      const dxPct = ((moveEvent.clientX - startClientX) / rect.width) * 100;
      const dyPct = ((moveEvent.clientY - startClientY) / rect.height) * 100;
      onChange({
        ...sticker,
        xPct: Math.round(clamp(startXPct + dxPct, 4, 96) * 10) / 10,
        yPct: Math.round(clamp(startYPct + dyPct, 4, 96) * 10) / 10,
      });
    };

    const endDrag = (endEvent?: Event) => {
      if (
        endEvent &&
        "pointerId" in endEvent &&
        (endEvent as PointerEvent).pointerId !== pointerId
      ) {
        return;
      }
      activePointerIdRef.current = null;
      setDraggingId(null);
      try {
        if (target.hasPointerCapture?.(pointerId)) {
          target.releasePointerCapture?.(pointerId);
        }
      } catch {
        // Capture may already be released
      }
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("pointercancel", endDrag);
      window.removeEventListener("blur", endDrag);
      target.removeEventListener("lostpointercapture", endDrag);
      cleanupDragRef.current = null;
    };

    cleanupDragRef.current = () => endDrag();
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    window.addEventListener("blur", endDrag);
    target.addEventListener("lostpointercapture", endDrag);
  }

  function handleStickerKeyDown(
    e: KeyboardEvent<HTMLDivElement>,
    sticker: PlacedSticker
  ) {
    if (!editable) return;
    const step = e.shiftKey ? 5 : 2;

    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      onSelect?.(sticker.id);
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onSelect?.(null);
      return;
    }
    if (!onChange) return;

    switch (e.key) {
      case "ArrowLeft":
        e.preventDefault();
        onSelect?.(sticker.id);
        onChange({ ...sticker, xPct: Math.round(clamp(sticker.xPct - step, 4, 96) * 10) / 10 });
        break;
      case "ArrowRight":
        e.preventDefault();
        onSelect?.(sticker.id);
        onChange({ ...sticker, xPct: Math.round(clamp(sticker.xPct + step, 4, 96) * 10) / 10 });
        break;
      case "ArrowUp":
        e.preventDefault();
        onSelect?.(sticker.id);
        onChange({ ...sticker, yPct: Math.round(clamp(sticker.yPct - step, 4, 96) * 10) / 10 });
        break;
      case "ArrowDown":
        e.preventDefault();
        onSelect?.(sticker.id);
        onChange({ ...sticker, yPct: Math.round(clamp(sticker.yPct + step, 4, 96) * 10) / 10 });
        break;
      case "+":
      case "=":
        e.preventDefault();
        onSelect?.(sticker.id);
        onChange({
          ...sticker,
          scale:
            Math.round(
              clamp(
                sticker.scale + STICKER_SCALE_STEP,
                STICKER_SCALE_MIN,
                STICKER_SCALE_MAX
              ) * 100
            ) / 100,
        });
        break;
      case "-":
      case "_":
        e.preventDefault();
        onSelect?.(sticker.id);
        onChange({
          ...sticker,
          scale:
            Math.round(
              clamp(
                sticker.scale - STICKER_SCALE_STEP,
                STICKER_SCALE_MIN,
                STICKER_SCALE_MAX
              ) * 100
            ) / 100,
        });
        break;
      case "[":
        e.preventDefault();
        onSelect?.(sticker.id);
        onChange({
          ...sticker,
          rotationDeg: clamp(
            sticker.rotationDeg - STICKER_ROTATION_STEP,
            STICKER_ROTATION_MIN,
            STICKER_ROTATION_MAX
          ),
        });
        break;
      case "]":
        e.preventDefault();
        onSelect?.(sticker.id);
        onChange({
          ...sticker,
          rotationDeg: clamp(
            sticker.rotationDeg + STICKER_ROTATION_STEP,
            STICKER_ROTATION_MIN,
            STICKER_ROTATION_MAX
          ),
        });
        break;
      case "Delete":
      case "Backspace":
        e.preventDefault();
        onDelete?.(sticker.id);
        break;
    }
  }

  const maxZ = faceStickers.reduce((m, s) => Math.max(m, s.zIndex), 1);

  return (
    <div
      ref={containerRef}
      data-sticker-canvas={face}
      onClick={() => editable && onSelect?.(null)}
      className={`@container absolute inset-0 z-20 overflow-hidden ${
        editable ? "pointer-events-auto" : "pointer-events-none"
      }`}
    >
      {faceStickers.map((stk, index) => {
        const isSelected = editable && selectedId === stk.id;
        const toolbarPlacement = stk.yPct > 65 ? "top" : "bottom";
        const toolbarAlign =
          stk.xPct < 28 ? "left" : stk.xPct > 72 ? "right" : "center";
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
              tabIndex={editable ? 0 : undefined}
              role={editable ? "button" : undefined}
              aria-label={
                editable
                  ? `${stk.label} sticker on ${face}. Use arrow keys to move, plus or minus to resize, brackets to rotate, Delete to remove.`
                  : undefined
              }
              aria-pressed={editable ? isSelected : undefined}
              onKeyDown={(e) => handleStickerKeyDown(e, stk)}
              onPointerDown={(e) => startPointerDrag(e, stk)}
              onClick={(e) => {
                if (!editable) return;
                e.stopPropagation();
                onSelect?.(stk.id);
              }}
              className={`relative flex aspect-square w-[12.5cqw] min-w-[44px] items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8b6b4a] ${
                editable
                  ? `touch-none ${
                      draggingId === stk.id ? "cursor-grabbing" : "cursor-grab"
                    }`
                  : ""
              } ${
                isSelected
                  ? "ring-2 ring-[#8b6b4a] ring-offset-2"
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
                role="toolbar"
                aria-label={`${stk.label} sticker controls`}
                data-toolbar-placement={toolbarPlacement}
                data-toolbar-align={toolbarAlign}
                onClick={(e) => e.stopPropagation()}
                className={`absolute ${
                  toolbarPlacement === "top"
                    ? "bottom-full mb-2"
                    : "top-full mt-2"
                } ${
                  toolbarAlign === "left"
                    ? "left-0"
                    : toolbarAlign === "right"
                      ? "right-0"
                      : "left-1/2 -translate-x-1/2"
                } z-50 ${
                  dockMobileToolbar ? "hidden sm:flex" : "flex"
                } items-center gap-1.5 sm:gap-1 rounded-full border border-[#d9ccb8] bg-[#29221d] px-1.5 py-1 text-[#f7f3eb] shadow-lg whitespace-nowrap`}
              >
                <button
                  type="button"
                  title="Shrink"
                  aria-label={`Shrink ${stk.label} sticker`}
                  onClick={() =>
                    onChange({
                      ...stk,
                      scale:
                        Math.round(
                          clamp(
                            stk.scale - STICKER_SCALE_STEP,
                            STICKER_SCALE_MIN,
                            STICKER_SCALE_MAX
                          ) * 100
                        ) / 100,
                    })
                  }
                  className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-full hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#f7f3eb]"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Grow"
                  aria-label={`Grow ${stk.label} sticker`}
                  onClick={() =>
                    onChange({
                      ...stk,
                      scale:
                        Math.round(
                          clamp(
                            stk.scale + STICKER_SCALE_STEP,
                            STICKER_SCALE_MIN,
                            STICKER_SCALE_MAX
                          ) * 100
                        ) / 100,
                    })
                  }
                  className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-full hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#f7f3eb]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Rotate left"
                  aria-label={`Rotate ${stk.label} sticker left`}
                  onClick={() =>
                    onChange({
                      ...stk,
                      rotationDeg: clamp(
                        stk.rotationDeg - STICKER_ROTATION_STEP,
                        STICKER_ROTATION_MIN,
                        STICKER_ROTATION_MAX
                      ),
                    })
                  }
                  className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-full hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#f7f3eb]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Rotate right"
                  aria-label={`Rotate ${stk.label} sticker right`}
                  onClick={() =>
                    onChange({
                      ...stk,
                      rotationDeg: clamp(
                        stk.rotationDeg + STICKER_ROTATION_STEP,
                        STICKER_ROTATION_MIN,
                        STICKER_ROTATION_MAX
                      ),
                    })
                  }
                  className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-full hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#f7f3eb]"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Bring forward"
                  aria-label={`Bring ${stk.label} sticker forward`}
                  onClick={() =>
                    onChange({
                      ...stk,
                      zIndex: maxZ + 1,
                    })
                  }
                  className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-full hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#f7f3eb]"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Remove sticker"
                  aria-label={`Remove ${stk.label} sticker`}
                  onClick={() => onDelete(stk.id)}
                  className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-full text-rose-300 hover:bg-rose-500/25 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export interface StickerMobileToolbarProps {
  sticker: PlacedSticker;
  maxZIndex: number;
  onUpdate: (updated: PlacedSticker) => void;
  onDelete: (id: string) => void;
  onDeselect: () => void;
}

export function StickerMobileToolbar({
  sticker,
  maxZIndex,
  onUpdate,
  onDelete,
  onDeselect,
}: StickerMobileToolbarProps) {
  return (
    <div className="sm:hidden w-full rounded-xl border border-[#dfd4c1] bg-[#fcf9f2] p-2.5 text-[#29221d] shadow-xs">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-xs font-medium text-[#29221d]">
          {sticker.label}
        </span>
        <button
          type="button"
          onClick={onDeselect}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg border border-[#dfd4c1] bg-white px-3 py-1.5 text-xs font-medium text-[#29221d] transition-colors hover:bg-[#f7f3eb] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#8b6b4a]"
        >
          Done
        </button>
      </div>
      <div
        role="toolbar"
        aria-label={`${sticker.label} mobile controls`}
        className="grid grid-cols-6 gap-1.5"
      >
        <button
          type="button"
          title="Shrink"
          aria-label={`Shrink ${sticker.label} sticker`}
          onClick={() =>
            onUpdate({
              ...sticker,
              scale:
                Math.round(
                  clamp(
                    sticker.scale - STICKER_SCALE_STEP,
                    STICKER_SCALE_MIN,
                    STICKER_SCALE_MAX
                  ) * 100
                ) / 100,
            })
          }
          className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-[#dfd4c1] bg-white text-[#29221d] transition-colors hover:bg-[#f7f3eb] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#8b6b4a]"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Grow"
          aria-label={`Grow ${sticker.label} sticker`}
          onClick={() =>
            onUpdate({
              ...sticker,
              scale:
                Math.round(
                  clamp(
                    sticker.scale + STICKER_SCALE_STEP,
                    STICKER_SCALE_MIN,
                    STICKER_SCALE_MAX
                  ) * 100
                ) / 100,
            })
          }
          className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-[#dfd4c1] bg-white text-[#29221d] transition-colors hover:bg-[#f7f3eb] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#8b6b4a]"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Rotate left"
          aria-label={`Rotate ${sticker.label} sticker left`}
          onClick={() =>
            onUpdate({
              ...sticker,
              rotationDeg: clamp(
                sticker.rotationDeg - STICKER_ROTATION_STEP,
                STICKER_ROTATION_MIN,
                STICKER_ROTATION_MAX
              ),
            })
          }
          className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-[#dfd4c1] bg-white text-[#29221d] transition-colors hover:bg-[#f7f3eb] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#8b6b4a]"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Rotate right"
          aria-label={`Rotate ${sticker.label} sticker right`}
          onClick={() =>
            onUpdate({
              ...sticker,
              rotationDeg: clamp(
                sticker.rotationDeg + STICKER_ROTATION_STEP,
                STICKER_ROTATION_MIN,
                STICKER_ROTATION_MAX
              ),
            })
          }
          className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-[#dfd4c1] bg-white text-[#29221d] transition-colors hover:bg-[#f7f3eb] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#8b6b4a]"
        >
          <RotateCw className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Bring forward"
          aria-label={`Bring ${sticker.label} sticker forward`}
          onClick={() =>
            onUpdate({
              ...sticker,
              zIndex: maxZIndex + 1,
            })
          }
          className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-[#dfd4c1] bg-white text-[#29221d] transition-colors hover:bg-[#f7f3eb] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#8b6b4a]"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Remove sticker"
          aria-label={`Remove ${sticker.label} sticker`}
          onClick={() => onDelete(sticker.id)}
          className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-[#be123c]/25 bg-white text-[#be123c] transition-colors hover:bg-[#be123c]/10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#be123c]"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
