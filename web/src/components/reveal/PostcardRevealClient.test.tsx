import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { ensureHappyDomEnv, setReducedMotion } from "@/test/happy-dom-env";
import type { PostcardRecord } from "@/lib/api";

ensureHappyDomEnv();

const { MotionConfig, MotionGlobalConfig } = await import("motion/react");
MotionGlobalConfig.skipAnimations = true;
const { PostcardRevealClient } = await import("./PostcardRevealClient");

const basePostcard: PostcardRecord = {
  id: "pc-1",
  slug: "family1234",
  mode: "personal",
  theme: { version: 2, themeWorldSlug: "vintage-air-mail" },
  content: {
    title: "Hari Ibu Keepsake",
    message: "Thank you for everything, Mom.",
    senderName: "Darrel",
    recipientName: "Mom",
  },
  photoUrl: "https://media.example.com/uploads/mom.jpg",
  videoUrl: "https://media.example.com/videos/mom-720p.mp4",
  videoDownloadUrl: "https://media.example.com/videos/mom-1080p.mp4",
  livingPhotoMode: "video",
  createdAt: "2026-12-20T00:00:00Z",
};

describe("PostcardRevealClient Living Photo integration", () => {
  afterEach(() => {
    cleanup();
    setReducedMotion(false);
  });

  it("preloads while sealed, plays and offers 1080p Save video on unseal, and pauses on flip", async () => {
    const { container, getByRole } = render(
      <MotionConfig reducedMotion="user">
        <PostcardRevealClient postcard={basePostcard} />
      </MotionConfig>
    );

    // Preload video exists while sealed
    const preloadVideo = container.querySelector('video[preload="auto"]');
    expect(preloadVideo).not.toBeNull();
    expect(preloadVideo?.getAttribute("src")).toBe(basePostcard.videoUrl);

    // Unseal by clicking wax seal button
    const sealButton = getByRole("button", { name: /break wax seal|open/i });
    fireEvent.click(sealButton);

    await waitFor(() => {
      expect(
        container.querySelector('[data-living-photo-mode="video"]')
      ).not.toBeNull();
    });

    const frame = container.querySelector('[data-living-photo-mode="video"]');
    expect(frame?.getAttribute("data-living-photo-playing")).toBe("true");

    // Save video link uses 1080p download URL
    const saveLink = getByRole("link", { name: /save video/i });
    expect(saveLink.getAttribute("href")).toBe(basePostcard.videoDownloadUrl);

    // Flipping to back pauses the Living Photo
    const flipBtn = getByRole("button", { name: /flip to read back/i });
    fireEvent.click(flipBtn);
    await waitFor(() => {
      expect(frame?.getAttribute("data-living-photo-playing")).toBe("false");
    });

    // Flipping back to front resumes the Living Photo
    const frontBtn = getByRole("button", { name: /show front/i });
    fireEvent.click(frontBtn);
    await waitFor(() => {
      expect(frame?.getAttribute("data-living-photo-playing")).toBe("true");
    });
  });

  it("plays Living Photo video directly on unseal even when the postcard has no still photoUrl", async () => {
    const videoOnlyPostcard: PostcardRecord = {
      ...basePostcard,
      photoUrl: undefined,
    };

    const { container, getByRole } = render(
      <MotionConfig reducedMotion="user">
        <PostcardRevealClient postcard={videoOnlyPostcard} />
      </MotionConfig>
    );

    const sealButton = getByRole("button", { name: /break wax seal|open/i });
    fireEvent.click(sealButton);

    await waitFor(() => {
      expect(
        container.querySelector('[data-living-photo-mode="video"]')
      ).not.toBeNull();
    });

    const frame = container.querySelector('[data-living-photo-mode="video"]');
    expect(frame?.getAttribute("data-living-photo-playing")).toBe("true");
    const video = frame?.querySelector("video");
    expect(video).not.toBeNull();
    expect(video?.getAttribute("src")).toBe(basePostcard.videoUrl);
    expect(video?.style.opacity).toBe("1");
    expect(frame?.querySelector("img")).toBeNull();
  });

  it("isolates Living Photo clicks from card flip, removes hidden play button from tab order, announces transitions, and hides authoring placeholders", async () => {
    const emptyMessageCard: PostcardRecord = {
      ...basePostcard,
      content: {
        ...basePostcard.content,
        message: "",
      },
    };

    const { container, getByRole } = render(
      <MotionConfig reducedMotion="user">
        <PostcardRevealClient postcard={emptyMessageCard} />
      </MotionConfig>
    );

    const sealButton = getByRole("button", { name: /break wax seal|open/i });
    fireEvent.click(sealButton);

    await waitFor(() => {
      expect(getByRole("region", { name: /opened postcard/i })).not.toBeNull();
    });

    // Screen-reader status announcement on unseal
    const statusNode = container.querySelector('[role="status"][aria-live="polite"]');
    expect(statusNode?.textContent).toContain("Envelope opened");

    // Clicking inside Living Photo frame does not flip the card
    const frame = container.querySelector('[data-living-photo-mode="video"]');
    expect(frame).not.toBeNull();
    fireEvent.click(frame!);
    expect(getByRole("button", { name: /flip to read back/i })).not.toBeNull();

    // Pause button is focusable on front face
    const pauseBtn = getByRole("button", { name: /pause living photo/i });
    expect(pauseBtn.getAttribute("tabindex")).toBe("0");

    // Flip to back: status updates, front Play/Pause leaves Tab order, and authoring placeholder does not leak
    fireEvent.click(getByRole("button", { name: /flip to read back/i }));
    await waitFor(() => {
      expect(statusNode?.textContent).toContain("Showing back of postcard");
    });
    const hiddenPlayBtn = container.querySelector(
      '[data-living-photo-mode="video"] button'
    );
    expect(hiddenPlayBtn?.getAttribute("tabindex")).toBe("-1");
    expect(container.textContent).not.toContain(
      "Write your invitation note here..."
    );
  });
});
