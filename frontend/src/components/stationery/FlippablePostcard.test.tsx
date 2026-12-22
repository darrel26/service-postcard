import { afterEach, describe, expect, it } from "bun:test";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { ensureHappyDomEnv, setReducedMotion } from "@/test/happy-dom-env";

ensureHappyDomEnv();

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
