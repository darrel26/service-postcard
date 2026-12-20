import { afterEach, describe, expect, test } from "bun:test";
import { ApiError, getApiBaseUrl, getCatalog } from "./api";

const originalWindow = globalThis.window;
const originalFetch = globalThis.fetch;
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
  globalThis.fetch = originalFetch;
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

describe("standardized envelope parsing", () => {
  test("unwraps data from snake_case success envelope", async () => {
    globalThis.fetch = (async () =>
      Response.json({
        trace_id: "4bf92f3577b34da6a3ce929d0e0e4736",
        timestamp: "2026-12-20T12:00:00Z",
        message: "success",
        data: { themes: [], stickerPacks: [], fonts: [] },
      })) as unknown as typeof fetch;

    const catalog = await getCatalog();
    expect(catalog).toEqual({ themes: [], stickerPacks: [], fonts: [] });
  });

  test("throws ApiError with message and traceId from error envelope", async () => {
    globalThis.fetch = (async () =>
      Response.json(
        {
          trace_id: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          timestamp: "2026-12-20T12:00:00Z",
          message: "catalog unavailable",
        },
        { status: 503 }
      )) as unknown as typeof fetch;

    let caught: unknown;
    try {
      await getCatalog();
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ApiError);
    const apiErr = caught as ApiError;
    expect(apiErr.status).toBe(503);
    expect(apiErr.message).toBe("catalog unavailable");
    expect(apiErr.traceId).toBe("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
  });
});
