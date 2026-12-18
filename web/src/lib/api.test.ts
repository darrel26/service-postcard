import { afterEach, describe, expect, test } from "bun:test";
import { getApiBaseUrl } from "./api";

const originalWindow = globalThis.window;
const originalApiBase = process.env.API_BASE_URL;
const originalPublicApiBase = process.env.NEXT_PUBLIC_API_BASE_URL;

function setWindow(value: unknown) {
  Object.defineProperty(globalThis, "window", {
    value,
    configurable: true,
    writable: true,
  });
}

afterEach(() => {
  setWindow(originalWindow);
  if (originalApiBase === undefined) {
    delete process.env.API_BASE_URL;
  } else {
    process.env.API_BASE_URL = originalApiBase;
  }
  if (originalPublicApiBase === undefined) {
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
  } else {
    process.env.NEXT_PUBLIC_API_BASE_URL = originalPublicApiBase;
  }
});

describe("getApiBaseUrl", () => {
  test("returns empty string in browser when NEXT_PUBLIC_API_BASE_URL=same-origin", () => {
    setWindow({});
    process.env.NEXT_PUBLIC_API_BASE_URL = "same-origin";
    expect(getApiBaseUrl()).toBe("");
  });

  test("returns API_BASE_URL in SSR when NEXT_PUBLIC_API_BASE_URL=same-origin", () => {
    setWindow(undefined);
    process.env.API_BASE_URL = "http://api:8080/";
    process.env.NEXT_PUBLIC_API_BASE_URL = "same-origin";
    expect(getApiBaseUrl()).toBe("http://api:8080");
  });

  test("falls back to localhost in SSR when same-origin is set without API_BASE_URL", () => {
    setWindow(undefined);
    delete process.env.API_BASE_URL;
    process.env.NEXT_PUBLIC_API_BASE_URL = "same-origin";
    expect(getApiBaseUrl()).toBe("http://localhost:8080");
  });

  test("supports explicit external API URLs and trims trailing slashes", () => {
    setWindow({});
    process.env.NEXT_PUBLIC_API_BASE_URL = "https://api.example.com///";
    expect(getApiBaseUrl()).toBe("https://api.example.com");
  });

  test("defaults to localhost:8080 when unset", () => {
    setWindow({});
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
    expect(getApiBaseUrl()).toBe("http://localhost:8080");
  });
});
