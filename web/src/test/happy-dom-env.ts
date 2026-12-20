import { Window } from "happy-dom";

let initialized = false;
let isReduced = false;
const listeners = new Set<() => void>();

export function ensureHappyDomEnv() {
  if (initialized) return;
  initialized = true;

  const win = new Window({ url: "http://localhost:3000" });
  const matchMedia = (query: string) =>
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

  (win as unknown as { matchMedia: typeof window.matchMedia }).matchMedia =
    matchMedia;

  Object.assign(globalThis, {
    window: win,
    document: win.document,
    navigator: win.navigator,
    HTMLElement: win.HTMLElement,
    matchMedia,
  });
}

export function setReducedMotion(next: boolean) {
  isReduced = next;
  for (const cb of listeners) {
    cb();
  }
}
