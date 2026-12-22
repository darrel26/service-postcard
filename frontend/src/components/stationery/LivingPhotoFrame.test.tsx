import { afterEach, describe, expect, it, mock } from "bun:test";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { ensureHappyDomEnv, setReducedMotion } from "@/test/happy-dom-env";

ensureHappyDomEnv();

const { MotionConfig, MotionGlobalConfig } = await import("motion/react");
MotionGlobalConfig.skipAnimations = true;
const { LivingPhotoFrame } = await import("./LivingPhotoFrame");

describe("LivingPhotoFrame", () => {
  afterEach(() => {
    cleanup();
    setReducedMotion(false);
  });

  it("renders a static image with no AI badge or playback control when mode is empty", () => {
    const { container, queryByRole, queryByTestId } = render(
      <MotionConfig reducedMotion="user">
        <LivingPhotoFrame
          photoUrl="https://media.example.com/photo.jpg"
          alt="Family dinner"
          className="h-48"
        />
      </MotionConfig>
    );

    expect(container.querySelector("img")).not.toBeNull();
    expect(container.querySelector("video")).toBeNull();
    expect(queryByRole("button")).toBeNull();
    expect(queryByTestId("living-photo-ai-badge")).toBeNull();
  });

  it("renders muted inline looping video with AI badge and isolated Pause/Play control", () => {
    const parentClick = mock(() => {});
    const { container, getByRole, getByTestId } = render(
      <MotionConfig reducedMotion="user">
        <div onClick={parentClick}>
          <LivingPhotoFrame
            photoUrl="https://media.example.com/photo.jpg"
            videoUrl="https://media.example.com/videos/clip.mp4"
            livingPhotoMode="video"
            alt="Family dinner"
            className="h-48"
            isActive={true}
          />
        </div>
      </MotionConfig>
    );

    const video = container.querySelector("video");
    expect(video).not.toBeNull();
    expect(video?.muted).toBe(true);
    expect(video?.loop).toBe(true);
    expect(video?.getAttribute("poster")).toBe("https://media.example.com/photo.jpg");
    expect(getByTestId("living-photo-ai-badge").textContent).toBe("Animated with AI");

    const toggleBtn = getByRole("button", { name: "Pause living photo" });
    fireEvent.click(toggleBtn);
    expect(parentClick).not.toHaveBeenCalled();
    expect(getByRole("button", { name: "Play living photo" })).not.toBeNull();
  });

  it("respects prefers-reduced-motion by starting paused with Play control", () => {
    act(() => {
      setReducedMotion(true);
    });

    const { container, getByRole } = render(
      <MotionConfig reducedMotion="user">
        <LivingPhotoFrame
          photoUrl="https://media.example.com/photo.jpg"
          videoUrl="https://media.example.com/videos/clip.mp4"
          livingPhotoMode="video"
          alt="Family dinner"
          className="h-48"
          isActive={true}
        />
      </MotionConfig>
    );

    const wrapper = container.querySelector("[data-living-photo-playing]");
    expect(wrapper?.getAttribute("data-living-photo-playing")).toBe("false");
    expect(getByRole("button", { name: "Play living photo" })).not.toBeNull();
  });

  it("silently falls back to static photo when video emits an error", () => {
    const { container, queryByTestId } = render(
      <MotionConfig reducedMotion="user">
        <LivingPhotoFrame
          photoUrl="https://media.example.com/photo.jpg"
          videoUrl="https://media.example.com/videos/broken.mp4"
          livingPhotoMode="video"
          alt="Family dinner"
          className="h-48"
          isActive={true}
        />
      </MotionConfig>
    );

    const video = container.querySelector("video");
    expect(video).not.toBeNull();
    fireEvent.error(video!);

    expect(container.querySelector("video")).toBeNull();
    expect(container.querySelector("img")).not.toBeNull();
    expect(queryByTestId("living-photo-ai-badge")).toBeNull();
  });

  it("renders pan-and-zoom fallback without AI disclosure badge", () => {
    const { container, getByRole, queryByTestId } = render(
      <MotionConfig reducedMotion="user">
        <LivingPhotoFrame
          photoUrl="https://media.example.com/photo.jpg"
          livingPhotoMode="fallback"
          alt="Family dinner"
          className="h-48"
          isActive={true}
        />
      </MotionConfig>
    );

    const wrapper = container.querySelector('[data-living-photo-mode="fallback"]');
    expect(wrapper).not.toBeNull();
    expect(container.querySelector("video")).toBeNull();
    expect(queryByTestId("living-photo-ai-badge")).toBeNull();
    expect(getByRole("button", { name: "Pause living photo" })).not.toBeNull();
  });

  it("renders visible inline video without a broken img tag when photoUrl is absent", () => {
    const { container } = render(
      <MotionConfig reducedMotion="user">
        <LivingPhotoFrame
          videoUrl="https://media.example.com/videos/clip.mp4"
          livingPhotoMode="video"
          alt="Animated greeting"
          className="h-48"
          isActive={true}
        />
      </MotionConfig>
    );

    expect(container.querySelector("img")).toBeNull();
    const video = container.querySelector("video");
    expect(video).not.toBeNull();
    expect(video?.style.opacity).toBe("1");
    expect(video?.getAttribute("poster")).toBeNull();
  });
});
