import { afterEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, cleanup, render, waitFor } from "@testing-library/react";

const win = new Window({ url: "http://localhost:3000" });
let isReduced = false;
const listeners = new Set<() => void>();

(win as unknown as { matchMedia: typeof window.matchMedia }).matchMedia = (
  query: string
) =>
  ({
    get matches() {
      return query.includes("prefers-reduced-motion") && isReduced;
    },
    media: query,
    onchange: null,
    addListener: (cb: () => void) => listeners.add(cb),
    removeListener: (cb: () => void) => listeners.delete(cb),
    addEventListener: (_event: string, cb: () => void) => listeners.add(cb),
    removeEventListener: (_event: string, cb: () => void) =>
      listeners.delete(cb),
    dispatchEvent: () => true,
  }) as unknown as MediaQueryList;

Object.assign(globalThis, {
  window: win,
  document: win.document,
  navigator: win.navigator,
  HTMLElement: win.HTMLElement,
  matchMedia: (win as unknown as { matchMedia: typeof window.matchMedia })
    .matchMedia,
});

function setReducedMotion(next: boolean) {
  isReduced = next;
  for (const cb of listeners) {
    cb();
  }
}

const { MotionConfig, MotionGlobalConfig } = await import("motion/react");
MotionGlobalConfig.skipAnimations = true;
const { FlippablePostcard } = await import("./FlippablePostcard");

describe("FlippablePostcard", () => {
  afterEach(() => {
    cleanup();
    setReducedMotion(false);
  });

  it("renders 3D preserve-3d faces when reduced motion is disabled", () => {
    setReducedMotion(false);
    const { container } = render(
      <MotionConfig reducedMotion="user">
        <FlippablePostcard
          isFlipped={false}
          motionMood="crisp"
          front={<div>Front Artwork</div>}
          back={<div>Back Message</div>}
        />
      </MotionConfig>
    );

    const wrapper = container.querySelector('[data-reduced-motion="false"]');
    expect(wrapper).not.toBeNull();

    const frontFace = container.querySelector<HTMLElement>('[data-face="front"]');
    const backFace = container.querySelector<HTMLElement>('[data-face="back"]');
    expect(frontFace).not.toBeNull();
    expect(backFace).not.toBeNull();
    expect(frontFace?.style.transform).toContain("rotateY(0deg)");
    expect(frontFace?.style.backfaceVisibility).toBe("hidden");
    expect(frontFace?.style.pointerEvents).toBe("auto");
    expect(backFace?.style.transform).toContain("rotateY(180deg)");
    expect(backFace?.style.backfaceVisibility).toBe("hidden");
    expect(backFace?.style.pointerEvents).toBe("none");
  });

  it("uses opacity crossfade fallback without 3D rotation when reduced motion is enabled", async () => {
    act(() => {
      setReducedMotion(true);
    });

    const { container, rerender } = render(
      <MotionConfig reducedMotion="user">
        <FlippablePostcard
          isFlipped={false}
          motionMood="gentle"
          front={<div>Front Artwork</div>}
          back={<div>Back Message</div>}
        />
      </MotionConfig>
    );

    const wrapper = container.querySelector('[data-reduced-motion="true"]');
    expect(wrapper).not.toBeNull();
    expect(container.textContent).toContain("Front Artwork");
    expect(container.textContent).not.toContain("Back Message");

    rerender(
      <MotionConfig reducedMotion="user">
        <FlippablePostcard
          isFlipped={true}
          motionMood="gentle"
          front={<div>Front Artwork</div>}
          back={<div>Back Message</div>}
        />
      </MotionConfig>
    );

    await waitFor(() => {
      expect(container.textContent).toContain("Back Message");
    });
  });
});
