import { afterEach, describe, expect, it, mock } from "bun:test";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import type { EnvelopeConfig, RevealSceneConfig } from "@/lib/themes";
import { ensureHappyDomEnv, setReducedMotion } from "@/test/happy-dom-env";

ensureHappyDomEnv();

const { MotionConfig, MotionGlobalConfig } = await import("motion/react");
MotionGlobalConfig.skipAnimations = true;
const { TheatricalRevealScene, MIN_SAFE_STAGGER_SEC } = await import(
  "./TheatricalRevealScene"
);

const TEST_ENVELOPE: EnvelopeConfig = {
  bodyBg: "#182A21",
  flapBg: "#111F18",
  borderColor: "#334F40",
  sealBg: "#9E2530",
  sealText: "#FAF2E4",
  stripeBorder: true,
};

const TEST_SCENE: RevealSceneConfig = {
  version: 1,
  direction: "Frost spreads, then a window opens onto a firelit room.",
  durationMs: 2400,
  breakEffect: "frost-spread",
  cameraMove: "push-through",
  signatureMoment: "window-open",
  backdropColor: "#140F0D",
  leakColor: "#E8A854",
  layers: [
    { id: "room", imageUrl: "https://cdn.example/room.webp", depth: 0 },
    {
      id: "window",
      imageUrl: "https://cdn.example/window.webp",
      depth: 1,
      enterFrom: "center",
    },
  ],
  sfxAudioUrl: "https://cdn.example/fire-crackle.mp3",
  beatDurationsMs: {
    closeUp: 20,
    break: 20,
    crossing: 20,
    establishing: 30,
    landing: 20,
  },
};

function stubImageBehavior(outcome: "load" | "error") {
  const OriginalImage = window.Image;
  class MockImage {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(_val: string) {
      queueMicrotask(() => {
        if (outcome === "load") {
          this.onload?.();
        } else {
          this.onerror?.();
        }
      });
    }
  }
  (window as unknown as { Image: typeof Image }).Image =
    MockImage as unknown as typeof Image;
  return () => {
    (window as unknown as { Image: typeof Image }).Image = OriginalImage;
  };
}

describe("TheatricalRevealScene", () => {
  afterEach(() => {
    cleanup();
    setReducedMotion(false);
  });

  it("enforces staggered-glow pacing strictly under 3 flashes/second", () => {
    expect(1 / MIN_SAFE_STAGGER_SEC).toBeLessThan(3);
  });

  it("falls back to standard EnvelopeScene when revealScene is absent", () => {
    const onComplete = mock(() => {});
    const { container, getByRole } = render(
      <MotionConfig reducedMotion="user">
        <TheatricalRevealScene
          revealScene={null}
          envelope={TEST_ENVELOPE}
          motionMood="gentle"
          isUnsealed={false}
          onRevealComplete={onComplete}
        >
          <div>Postcard Front</div>
        </TheatricalRevealScene>
      </MotionConfig>
    );

    expect(
      container.querySelector('[data-theatrical-reveal="fallback"]')
    ).not.toBeNull();
    fireEvent.click(
      getByRole("button", { name: /break wax seal and open envelope/i })
    );
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("falls back cleanly to EnvelopeScene when a scene layer image fails to load", async () => {
    const restoreImage = stubImageBehavior("error");
    try {
      const onComplete = mock(() => {});
      const { container } = render(
        <MotionConfig reducedMotion="user">
          <TheatricalRevealScene
            revealScene={TEST_SCENE}
            envelope={TEST_ENVELOPE}
            motionMood="gentle"
            isUnsealed={false}
            onRevealComplete={onComplete}
          >
            <div>Postcard Front</div>
          </TheatricalRevealScene>
        </MotionConfig>
      );

      await waitFor(() => {
        expect(
          container.querySelector('[data-theatrical-reveal="fallback"]')
        ).not.toBeNull();
      });
    } finally {
      restoreImage();
    }
  });

  it("branches explicitly to a short crossfade when prefers-reduced-motion is enabled", () => {
    act(() => {
      setReducedMotion(true);
    });
    const onStart = mock(() => {});
    const onComplete = mock(() => {});

    const { container, getByRole } = render(
      <MotionConfig reducedMotion="user">
        <TheatricalRevealScene
          revealScene={TEST_SCENE}
          envelope={TEST_ENVELOPE}
          motionMood="gentle"
          isUnsealed={false}
          onUnsealStart={onStart}
          onRevealComplete={onComplete}
        >
          <div>Reduced Card</div>
        </TheatricalRevealScene>
      </MotionConfig>
    );

    expect(
      container.querySelector('[data-theatrical-reveal="reduced-crossfade"]')
    ).not.toBeNull();

    fireEvent.click(
      getByRole("button", { name: /break wax seal and open envelope/i })
    );
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="theatrical-stage"]')).toBeNull();
  });

  it("plays the 5-beat reveal and settles on the postcard when assets load", async () => {
    const restoreImage = stubImageBehavior("load");
    try {
      const onStart = mock(() => {});
      const onComplete = mock(() => {});

      const { container, getByRole, queryByTestId } = render(
        <MotionConfig reducedMotion="user">
          <TheatricalRevealScene
            revealScene={TEST_SCENE}
            envelope={TEST_ENVELOPE}
            motionMood="gentle"
            isUnsealed={false}
            onUnsealStart={onStart}
            onRevealComplete={onComplete}
          >
            <div>Landed Postcard</div>
          </TheatricalRevealScene>
        </MotionConfig>
      );

      await waitFor(() => {
        expect(
          container.querySelector('[data-scene-asset-status="ready"]')
        ).not.toBeNull();
      });

      fireEvent.click(
        getByRole("button", { name: /break wax seal and open envelope/i })
      );
      expect(onStart).toHaveBeenCalledTimes(1);
      expect(queryByTestId("theatrical-stage")).not.toBeNull();
      expect(queryByTestId("theatrical-envelope-portal")).not.toBeNull();
      expect(
        getByRole("button", { name: /skip reveal animation/i })
      ).not.toBeNull();

      await waitFor(() => {
        expect(onComplete).toHaveBeenCalledTimes(1);
        expect(container.textContent).toContain("Landed Postcard");
        expect(queryByTestId("theatrical-world-backdrop")).not.toBeNull();
      });
    } finally {
      restoreImage();
    }
  });

  it("supports replaying the reveal when isUnsealed resets from true to false", async () => {
    const restoreImage = stubImageBehavior("load");
    try {
      const onComplete = mock(() => {});
      const { container, rerender } = render(
        <MotionConfig reducedMotion="user">
          <TheatricalRevealScene
            revealScene={TEST_SCENE}
            envelope={TEST_ENVELOPE}
            motionMood="gentle"
            isUnsealed={true}
            onRevealComplete={onComplete}
          >
            <div>Landed Postcard</div>
          </TheatricalRevealScene>
        </MotionConfig>
      );

      expect(
        container.querySelector('[data-reveal-beat="revealed"]')
      ).not.toBeNull();

      rerender(
        <MotionConfig reducedMotion="user">
          <TheatricalRevealScene
            revealScene={TEST_SCENE}
            envelope={TEST_ENVELOPE}
            motionMood="gentle"
            isUnsealed={false}
            onRevealComplete={onComplete}
          >
            <div>Landed Postcard</div>
          </TheatricalRevealScene>
        </MotionConfig>
      );

      await waitFor(() => {
        expect(
          container.querySelector('[data-reveal-beat="sealed"]')
        ).not.toBeNull();
      });
    } finally {
      restoreImage();
    }
  });

  it("immediately completes reveal and invokes onSkip when Skip button is activated", async () => {
    const restoreImage = stubImageBehavior("load");
    try {
      const onSkip = mock(() => {});
      const onComplete = mock(() => {});
      const slowScene: RevealSceneConfig = {
        ...TEST_SCENE,
        beatDurationsMs: {
          closeUp: 2000,
          break: 2000,
          crossing: 2000,
          establishing: 2000,
          landing: 2000,
        },
      };

      const { container, getByRole } = render(
        <MotionConfig reducedMotion="user">
          <TheatricalRevealScene
            revealScene={slowScene}
            envelope={TEST_ENVELOPE}
            motionMood="gentle"
            isUnsealed={false}
            onSkip={onSkip}
            onRevealComplete={onComplete}
          >
            <div>Skipped To Postcard</div>
          </TheatricalRevealScene>
        </MotionConfig>
      );

      await waitFor(() => {
        expect(
          container.querySelector('[data-scene-asset-status="ready"]')
        ).not.toBeNull();
      });

      fireEvent.click(
        getByRole("button", { name: /break wax seal and open envelope/i })
      );
      const skipBtn = getByRole("button", { name: /skip reveal animation/i });
      fireEvent.click(skipBtn);

      expect(onSkip).toHaveBeenCalledTimes(1);
      expect(onComplete).toHaveBeenCalledTimes(1);
      expect(container.textContent).toContain("Skipped To Postcard");
    } finally {
      restoreImage();
    }
  });
});
