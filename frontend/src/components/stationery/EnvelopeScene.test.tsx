import { afterEach, describe, expect, it, mock } from "bun:test";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import {
  getEnvelopeChoreography,
  resolveThemeOpeningProfile,
} from "@/lib/motion-presets";
import type { EnvelopeConfig, MotionMood } from "@/lib/themes";
import { ensureHappyDomEnv, setReducedMotion } from "@/test/happy-dom-env";

ensureHappyDomEnv();

const { MotionConfig, MotionGlobalConfig } = await import("motion/react");
MotionGlobalConfig.skipAnimations = true;
const { EnvelopeScene } = await import("./EnvelopeScene");

const LIGHT_ENVELOPE: EnvelopeConfig = {
  bodyBg: "#f8f4ea",
  flapBg: "#efe7d6",
  borderColor: "#c8baa0",
  sealBg: "#a8382b",
  sealText: "#fdf7ef",
  stripeBorder: true,
};

const DARK_ENVELOPE: EnvelopeConfig = {
  bodyBg: "#25293f",
  flapBg: "#1d2033",
  borderColor: "#5b4f6e",
  sealBg: "#c99643",
  sealText: "#1b1610",
  stripeBorder: false,
};

describe("EnvelopeScene", () => {
  afterEach(() => {
    cleanup();
    setReducedMotion(false);
  });

  it("provides distinct choreography profiles for crisp, gentle, and playful moods", () => {
    const crisp = getEnvelopeChoreography("crisp");
    const gentle = getEnvelopeChoreography("gentle");
    const playful = getEnvelopeChoreography("playful");

    expect(gentle.cardDelay).toBeGreaterThan(crisp.cardDelay);
    expect(playful.cardDelay).toBeLessThan(crisp.cardDelay);
    expect(Math.abs(playful.arrivalInitial.rotate)).toBeGreaterThan(
      Math.abs(crisp.arrivalInitial.rotate)
    );
    expect(gentle.arrivalInitial.rotate).toBe(0);
  });

  it("renders sealed envelope across moods and invokes onUnseal when wax seal is tapped", () => {
    setReducedMotion(false);
    const moods: MotionMood[] = ["crisp", "gentle", "playful"];

    for (const mood of moods) {
      const onUnseal = mock(() => {});
      const { container, getByRole } = render(
        <MotionConfig reducedMotion="user">
          <EnvelopeScene
            envelope={mood === "gentle" ? DARK_ENVELOPE : LIGHT_ENVELOPE}
            motionMood={mood}
            senderLabel="Elena"
            recipientLabel="Maya"
            isUnsealed={false}
            onUnseal={onUnseal}
          >
            <div>Postcard Content</div>
          </EnvelopeScene>
        </MotionConfig>
      );

      const wrapper = container.querySelector(`[data-motion-mood="${mood}"]`);
      expect(wrapper).not.toBeNull();
      expect(container.textContent).toContain("From Elena");
      expect(container.textContent).toContain("For Maya");

      const sealButton = getByRole("button", {
        name: /break wax seal and open envelope/i,
      });
      fireEvent.click(sealButton);
      expect(onUnseal).toHaveBeenCalledTimes(1);
      cleanup();
    }
  });

  it("uses opacity crossfade fallback without 3D motion when reduced motion is enabled", async () => {
    act(() => {
      setReducedMotion(true);
    });

    const onUnseal = mock(() => {});
    const { container, rerender } = render(
      <MotionConfig reducedMotion="user">
        <EnvelopeScene
          envelope={DARK_ENVELOPE}
          motionMood="gentle"
          senderLabel="Elena"
          recipientLabel="Maya"
          isUnsealed={false}
          onUnseal={onUnseal}
        >
          <div>Revealed Postcard</div>
        </EnvelopeScene>
      </MotionConfig>
    );

    const wrapper = container.querySelector('[data-reduced-motion="true"]');
    expect(wrapper).not.toBeNull();
    expect(container.textContent).toContain("For Maya");
    expect(container.textContent).not.toContain("Revealed Postcard");

    rerender(
      <MotionConfig reducedMotion="user">
        <EnvelopeScene
          envelope={DARK_ENVELOPE}
          motionMood="gentle"
          senderLabel="Elena"
          recipientLabel="Maya"
          isUnsealed={true}
          onUnseal={onUnseal}
        >
          <div>Revealed Postcard</div>
        </EnvelopeScene>
      </MotionConfig>
    );

    await waitFor(() => {
      expect(container.textContent).toContain("Revealed Postcard");
    });
  });

  it("resolves story-matched theatrical opening archetypes across theme worlds", () => {
    expect(
      resolveThemeOpeningProfile({
        themeWorldSlug: "late-december-table",
        motionMood: "gentle",
        isDark: true,
      }).archetype
    ).toBe("candlelit");

    expect(
      resolveThemeOpeningProfile({
        themeWorldSlug: "midnight-champagne",
        motionMood: "gentle",
        isDark: true,
      }).archetype
    ).toBe("starlit");

    expect(
      resolveThemeOpeningProfile({
        themeWorldSlug: "hong-kong-neon",
        motionMood: "crisp",
        isDark: true,
      }).archetype
    ).toBe("cinema");

    expect(
      resolveThemeOpeningProfile({
        themeWorldSlug: "stillness-and-warmth",
        motionMood: "gentle",
        isDark: false,
      }).archetype
    ).toBe("botanical");

    expect(
      resolveThemeOpeningProfile({
        themeWorldSlug: "cozy-christmas-cats",
        motionMood: "playful",
        isDark: false,
      }).archetype
    ).toBe("festive");

    expect(
      resolveThemeOpeningProfile({
        themeWorldSlug: "vintage-air-mail",
        motionMood: "crisp",
        isDark: false,
      }).archetype
    ).toBe("postal");
  });

  it("renders theme-specific opening archetype and seal-break burst on unseal", async () => {
    setReducedMotion(false);
    const onUnseal = mock(() => {});

    const { container, rerender } = render(
      <MotionConfig reducedMotion="user">
        <EnvelopeScene
          envelope={DARK_ENVELOPE}
          motionMood="gentle"
          themeWorldSlug="late-december-table"
          accentColor="#D99B4E"
          cardBg="#1C1613"
          isDark
          senderLabel="Darrel"
          recipientLabel="Her"
          isUnsealed={false}
          onUnseal={onUnseal}
        >
          <div>Candlelit Dinner Invitation</div>
        </EnvelopeScene>
      </MotionConfig>
    );

    expect(
      container.querySelector('[data-opening-archetype="candlelit"]')
    ).not.toBeNull();
    expect(container.querySelector("[data-seal-burst]")).toBeNull();

    rerender(
      <MotionConfig reducedMotion="user">
        <EnvelopeScene
          envelope={DARK_ENVELOPE}
          motionMood="gentle"
          themeWorldSlug="late-december-table"
          accentColor="#D99B4E"
          cardBg="#1C1613"
          isDark
          senderLabel="Darrel"
          recipientLabel="Her"
          isUnsealed={true}
          onUnseal={onUnseal}
        >
          <div>Candlelit Dinner Invitation</div>
        </EnvelopeScene>
      </MotionConfig>
    );

    await waitFor(() => {
      expect(
        container.querySelector('[data-seal-burst="embers"]')
      ).not.toBeNull();
      expect(container.textContent).toContain("Candlelit Dinner Invitation");
    });
  });

  it("opens reliably whether tapping the wax seal (no double-fire) or the sealed envelope surface", () => {
    setReducedMotion(false);
    const onUnseal = mock(() => {});

    const { getByRole, container } = render(
      <MotionConfig reducedMotion="user">
        <EnvelopeScene
          envelope={DARK_ENVELOPE}
          motionMood="gentle"
          themeWorldSlug="late-december-table"
          accentColor="#D99B4E"
          cardBg="#1C1613"
          isDark
          senderLabel="Darrel"
          recipientLabel="Her"
          isUnsealed={false}
          onUnseal={onUnseal}
        >
          <div>Candlelit Dinner Invitation</div>
        </EnvelopeScene>
      </MotionConfig>
    );

    const sealButton = getByRole("button", {
      name: /break wax seal and open envelope/i,
    });
    fireEvent.click(sealButton);
    expect(onUnseal).toHaveBeenCalledTimes(1);

    const envelopeTrigger = container.querySelector(".cursor-pointer");
    expect(envelopeTrigger).not.toBeNull();
    fireEvent.click(envelopeTrigger!);
    expect(onUnseal).toHaveBeenCalledTimes(2);
  });
});
