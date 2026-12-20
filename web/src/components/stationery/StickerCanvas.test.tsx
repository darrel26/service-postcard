import { afterEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { cleanup, fireEvent, render } from "@testing-library/react";
import type { PlacedSticker } from "@/lib/themes";

if (!globalThis.window || !globalThis.document) {
  const win = new Window({ url: "http://localhost:3000" });
  Object.assign(globalThis, {
    window: win,
    document: win.document,
    navigator: win.navigator,
    HTMLElement: win.HTMLElement,
    matchMedia: () =>
      ({
        matches: false,
        media: "",
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => true,
      }) as unknown as MediaQueryList,
  });
}

const { MotionConfig, MotionGlobalConfig } = await import("motion/react");
MotionGlobalConfig.skipAnimations = true;
const { StickerCanvas, StickerMobileToolbar } = await import("./StickerCanvas");

const SAMPLE_STICKER: PlacedSticker = {
  id: "stk-1",
  stickerId: "cat-1",
  imageUrl: "https://media.example.com/cat.png",
  label: "Cozy Cat",
  face: "front",
  xPct: 50,
  yPct: 50,
  scale: 1,
  rotationDeg: 0,
  zIndex: 1,
};

describe("StickerCanvas hardening", () => {
  afterEach(() => {
    cleanup();
  });

  it("supports keyboard nudging, resizing, rotating, and deletion plus labeled toolbar controls", () => {
    const changes: PlacedSticker[] = [];
    const deleted: string[] = [];
    const selected: (string | null)[] = [];

    const { getByRole, getByLabelText } = render(
      <MotionConfig reducedMotion="user">
        <StickerCanvas
          face="front"
          stickers={[SAMPLE_STICKER]}
          motionMood="crisp"
          editable
          selectedId="stk-1"
          onSelect={(id) => selected.push(id)}
          onChange={(next) => changes.push(next)}
          onDelete={(id) => deleted.push(id)}
        />
      </MotionConfig>
    );

    const stickerButton = getByRole("button", {
      name: /^Cozy Cat sticker on front/i,
    });
    expect(stickerButton.className).toContain("touch-none");

    fireEvent.keyDown(stickerButton, { key: "ArrowRight" });
    expect(changes.at(-1)?.xPct).toBe(52);

    fireEvent.keyDown(stickerButton, { key: "ArrowDown", shiftKey: true });
    expect(changes.at(-1)?.yPct).toBe(55);

    fireEvent.keyDown(stickerButton, { key: "+" });
    expect(changes.at(-1)?.scale).toBe(1.15);

    fireEvent.keyDown(stickerButton, { key: "]" });
    expect(changes.at(-1)?.rotationDeg).toBe(15);

    fireEvent.keyDown(stickerButton, { key: "Escape" });
    expect(selected.at(-1)).toBeNull();

    fireEvent.keyDown(stickerButton, { key: "Delete" });
    expect(deleted).toEqual(["stk-1"]);

    // Verify all 6 toolbar buttons expose accessible labels
    expect(getByLabelText("Shrink Cozy Cat sticker")).toBeTruthy();
    expect(getByLabelText("Grow Cozy Cat sticker")).toBeTruthy();
    expect(getByLabelText("Rotate Cozy Cat sticker left")).toBeTruthy();
    expect(getByLabelText("Rotate Cozy Cat sticker right")).toBeTruthy();
    expect(getByLabelText("Bring Cozy Cat sticker forward")).toBeTruthy();
    expect(getByLabelText("Remove Cozy Cat sticker")).toBeTruthy();
  });

  it("ignores secondary pointers mid-drag and recovers cleanly after pointercancel", () => {
    const changes: PlacedSticker[] = [];

    const { container, getByRole } = render(
      <MotionConfig reducedMotion="user">
        <StickerCanvas
          face="front"
          stickers={[SAMPLE_STICKER]}
          motionMood="crisp"
          editable
          selectedId="stk-1"
          onSelect={() => {}}
          onChange={(next) => changes.push(next)}
          onDelete={() => {}}
        />
      </MotionConfig>
    );

    const canvas = container.querySelector<HTMLElement>(
      '[data-sticker-canvas="front"]'
    )!;
    canvas.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 200,
        height: 200,
        right: 200,
        bottom: 200,
        x: 0,
        y: 0,
        toJSON: () => {},
      }) as DOMRect;

    const stickerButton = getByRole("button", {
      name: /^Cozy Cat sticker on front/i,
    });

    // Start primary pointer (id 1)
    fireEvent.pointerDown(stickerButton, {
      pointerId: 1,
      clientX: 100,
      clientY: 100,
    });

    // Secondary pointer (id 2) lands mid-drag and moves: must be ignored
    fireEvent.pointerDown(stickerButton, {
      pointerId: 2,
      clientX: 10,
      clientY: 10,
    });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: 180, clientY: 180 });
    expect(changes.length).toBe(0);

    // Primary pointer moves +20px (+10% on 200px canvas)
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 120, clientY: 100 });
    expect(changes.at(-1)?.xPct).toBe(60);

    // Browser cancels gesture (e.g. scroll/interruption)
    fireEvent.pointerCancel(window, { pointerId: 1 });

    // Further moves from pointer 1 are ignored after cancel
    const countAfterCancel = changes.length;
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 160, clientY: 100 });
    expect(changes.length).toBe(countAfterCancel);

    // A fresh drag works immediately without reload
    fireEvent.pointerDown(stickerButton, {
      pointerId: 3,
      clientX: 100,
      clientY: 100,
    });
    fireEvent.pointerMove(window, { pointerId: 3, clientX: 140, clientY: 100 });
    expect(changes.at(-1)?.xPct).toBe(70);
    fireEvent.pointerUp(window, { pointerId: 3 });
  });

  it("flips toolbar placement and alignment near card edges to prevent clipping", () => {
    const bottomRightSticker: PlacedSticker = {
      ...SAMPLE_STICKER,
      id: "stk-br",
      xPct: 90,
      yPct: 90,
    };

    const { getByRole, rerender } = render(
      <MotionConfig reducedMotion="user">
        <StickerCanvas
          face="front"
          stickers={[bottomRightSticker]}
          motionMood="crisp"
          editable
          selectedId="stk-br"
          onSelect={() => {}}
          onChange={() => {}}
          onDelete={() => {}}
        />
      </MotionConfig>
    );

    const bottomRightToolbar = getByRole("toolbar", {
      name: "Cozy Cat sticker controls",
    });
    expect(bottomRightToolbar.getAttribute("data-toolbar-placement")).toBe(
      "top"
    );
    expect(bottomRightToolbar.getAttribute("data-toolbar-align")).toBe("right");
    expect(bottomRightToolbar.className).toContain("bottom-full");
    expect(bottomRightToolbar.className).toContain("right-0");

    const topLeftSticker: PlacedSticker = {
      ...SAMPLE_STICKER,
      id: "stk-tl",
      xPct: 10,
      yPct: 15,
    };

    rerender(
      <MotionConfig reducedMotion="user">
        <StickerCanvas
          face="front"
          stickers={[topLeftSticker]}
          motionMood="crisp"
          editable
          selectedId="stk-tl"
          onSelect={() => {}}
          onChange={() => {}}
          onDelete={() => {}}
        />
      </MotionConfig>
    );

    const topLeftToolbar = getByRole("toolbar", {
      name: "Cozy Cat sticker controls",
    });
    expect(topLeftToolbar.getAttribute("data-toolbar-placement")).toBe(
      "bottom"
    );
    expect(topLeftToolbar.getAttribute("data-toolbar-align")).toBe("left");
    expect(topLeftToolbar.className).toContain("top-full");
    expect(topLeftToolbar.className).toContain("left-0");
  });

  it("hides the in-card floating toolbar on mobile when dockMobileToolbar is true and uses Brass Ochre selection ring", () => {
    const { getByRole, rerender } = render(
      <MotionConfig reducedMotion="user">
        <StickerCanvas
          face="front"
          stickers={[SAMPLE_STICKER]}
          motionMood="crisp"
          editable
          selectedId="stk-1"
          onSelect={() => {}}
          onChange={() => {}}
          onDelete={() => {}}
        />
      </MotionConfig>
    );

    const stickerButton = getByRole("button", {
      name: /^Cozy Cat sticker on front/i,
    });
    expect(stickerButton.className).toContain("ring-[#8b6b4a]");

    const defaultToolbar = getByRole("toolbar", {
      name: "Cozy Cat sticker controls",
    });
    expect(defaultToolbar.className).toContain("flex");
    expect(defaultToolbar.className).not.toContain("hidden sm:flex");

    rerender(
      <MotionConfig reducedMotion="user">
        <StickerCanvas
          face="front"
          stickers={[SAMPLE_STICKER]}
          motionMood="crisp"
          editable
          dockMobileToolbar
          selectedId="stk-1"
          onSelect={() => {}}
          onChange={() => {}}
          onDelete={() => {}}
        />
      </MotionConfig>
    );

    const dockedToolbar = getByRole("toolbar", {
      name: "Cozy Cat sticker controls",
    });
    expect(dockedToolbar.className).toContain("hidden sm:flex");
  });

  it("renders StickerMobileToolbar with all 6 controls and handles scale, rotation, zIndex, delete, and deselect", () => {
    const updates: PlacedSticker[] = [];
    const deleted: string[] = [];
    let deselected = 0;

    const { getByRole, getByLabelText, getByText } = render(
      <StickerMobileToolbar
        sticker={SAMPLE_STICKER}
        maxZIndex={4}
        onUpdate={(next) => updates.push(next)}
        onDelete={(id) => deleted.push(id)}
        onDeselect={() => {
          deselected += 1;
        }}
      />
    );

    expect(getByText("Cozy Cat")).toBeTruthy();
    const toolbar = getByRole("toolbar", {
      name: "Cozy Cat mobile controls",
    });
    expect(toolbar).toBeTruthy();

    fireEvent.click(getByLabelText("Shrink Cozy Cat sticker"));
    expect(updates.at(-1)?.scale).toBe(0.85);

    fireEvent.click(getByLabelText("Grow Cozy Cat sticker"));
    expect(updates.at(-1)?.scale).toBe(1.15);

    fireEvent.click(getByLabelText("Rotate Cozy Cat sticker left"));
    expect(updates.at(-1)?.rotationDeg).toBe(-15);

    fireEvent.click(getByLabelText("Rotate Cozy Cat sticker right"));
    expect(updates.at(-1)?.rotationDeg).toBe(15);

    fireEvent.click(getByLabelText("Bring Cozy Cat sticker forward"));
    expect(updates.at(-1)?.zIndex).toBe(5);

    fireEvent.click(getByLabelText("Remove Cozy Cat sticker"));
    expect(deleted).toEqual(["stk-1"]);

    fireEvent.click(getByRole("button", { name: "Done" }));
    expect(deselected).toBe(1);
  });
});
