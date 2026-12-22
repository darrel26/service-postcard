export type PostcardMode = "personal" | "group";
export type RSVPStatus = "going" | "maybe" | "declined";
export type CatalogStatus = "draft" | "published" | "archived";
export type FontSource = "google" | "woff2";
export type LivingPhotoMode = "" | "video" | "fallback";

export interface PostcardContent {
  title: string;
  message: string;
  senderName: string;
  recipientName?: string;
  eventDate?: string;
  location?: string;
}

export interface PostcardRecord {
  id: string;
  slug: string;
  mode: PostcardMode;
  theme: Record<string, unknown>;
  content: PostcardContent;
  photoUrl?: string;
  videoUrl?: string;
  videoDownloadUrl?: string;
  livingPhotoMode?: LivingPhotoMode;
  revealScene?: Record<string, unknown>;
  ownerUserId?: string;
  createdAt: string;
}

export interface CreatePostcardInput {
  mode: PostcardMode;
  theme: Record<string, unknown>;
  content: PostcardContent;
  photoUrl?: string;
}

export interface CreatePostcardResponse {
  postcard: PostcardRecord;
  slug: string;
  hostToken: string;
}

export interface RSVPRecord {
  id: string;
  postcardId: string;
  guestName: string;
  status: RSVPStatus;
  note?: string;
  editToken?: string;
  createdAt: string;
}

export interface RSVPSummary {
  total: number;
  going: number;
  maybe: number;
  declined: number;
}

export interface PostcardWithSummary {
  postcard: PostcardRecord;
  summary: RSVPSummary;
}

export interface HostManageResponse {
  postcard: PostcardRecord;
  summary: RSVPSummary;
  rsvps: RSVPRecord[];
}

export interface UploadPhotoResponse {
  url: string;
  contentType: string;
  width: number;
  height: number;
}

export interface UploadAssetResponse {
  url: string;
  contentType: string;
}

export interface CatalogFont {
  id: string;
  slug: string;
  name: string;
  source: FontSource;
  cssFamily: string;
  googleWeights: number[];
  fileUrl?: string;
  status: CatalogStatus;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CatalogSticker {
  id: string;
  packId: string;
  label: string;
  imageUrl: string;
  width: number;
  height: number;
  defaultScale: number;
  defaultTiltDeg: number;
  sortOrder: number;
  createdAt?: string;
}

export interface CatalogStickerPack {
  id: string;
  slug: string;
  name: string;
  description?: string;
  coverUrl?: string;
  status: CatalogStatus;
  sortOrder: number;
  stickers: CatalogSticker[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CatalogThemeWorld {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  status: CatalogStatus;
  sortOrder: number;
  config: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
}

export interface CatalogResponse {
  themes: CatalogThemeWorld[];
  stickerPacks: CatalogStickerPack[];
  fonts: CatalogFont[];
}

export interface ApiEnvelope<T = unknown> {
  trace_id: string;
  timestamp: string;
  message: string;
  data?: T;
}

export class ApiError extends Error {
  status: number;
  traceId?: string;
  constructor(status: number, message: string, traceId?: string) {
    super(message);
    this.status = status;
    this.traceId = traceId;
  }
}

const SAME_ORIGIN_SENTINEL = "same-origin";

export function getApiBaseUrl(): string {
  const publicBase = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  const isSameOrigin =
    publicBase?.toLowerCase() === SAME_ORIGIN_SENTINEL;

  if (typeof window === "undefined") {
    const serverBase = process.env.API_BASE_URL?.trim();
    if (serverBase) {
      return serverBase.replace(/\/+$/, "");
    }
    if (publicBase && !isSameOrigin) {
      return publicBase.replace(/\/+$/, "");
    }
    return "http://localhost:8080";
  }

  if (isSameOrigin) {
    return "";
  }
  return (publicBase || "http://localhost:8080").replace(/\/+$/, "");
}

function authHeaders(
  authToken?: string | null,
  extra?: Record<string, string>
): Record<string, string> {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  if (authToken) {
    headers["Authorization"] = `Bearer ${authToken}`;
  }
  return headers;
}

async function parseResponse<T>(res: Response): Promise<T> {
  if (res.status === 204) {
    return undefined as T;
  }
  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }
  if (!res.ok) {
    const obj =
      parsed && typeof parsed === "object"
        ? (parsed as Record<string, unknown>)
        : null;
    const msg =
      obj && typeof obj.message === "string" && obj.message.length > 0
        ? obj.message
        : obj && typeof obj.error === "string" && obj.error.length > 0
          ? obj.error
          : `Request failed with status ${res.status}`;
    const traceId =
      obj && typeof obj.trace_id === "string" && obj.trace_id.length > 0
        ? obj.trace_id
        : res.headers.get("X-Trace-Id") || undefined;
    throw new ApiError(res.status, msg, traceId);
  }
  if (
    parsed &&
    typeof parsed === "object" &&
    "trace_id" in parsed &&
    "message" in parsed
  ) {
    return (parsed as ApiEnvelope<T>).data as T;
  }
  return parsed as T;
}

// --- Public Catalog & Postcards ---

export async function getCatalog(): Promise<CatalogResponse> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/catalog`, {
    cache: "no-store",
  });
  return parseResponse<CatalogResponse>(res);
}

export async function createPostcard(
  input: CreatePostcardInput,
  authToken?: string | null
): Promise<CreatePostcardResponse> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/postcards`, {
    method: "POST",
    headers: authHeaders(authToken, { "Content-Type": "application/json" }),
    body: JSON.stringify(input),
  });
  return parseResponse<CreatePostcardResponse>(res);
}

export async function getPostcard(slug: string): Promise<PostcardRecord | null> {
  const res = await fetch(
    `${getApiBaseUrl()}/api/v1/postcards/${encodeURIComponent(slug)}`,
    { cache: "no-store" }
  );
  if (res.status === 404) {
    return null;
  }
  return parseResponse<PostcardRecord>(res);
}

export async function submitRSVP(
  slug: string,
  payload: { guestName: string; status: RSVPStatus; note?: string }
): Promise<RSVPRecord> {
  const res = await fetch(
    `${getApiBaseUrl()}/api/v1/postcards/${encodeURIComponent(slug)}/rsvps`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
  return parseResponse<RSVPRecord>(res);
}

export async function updateRSVP(
  slug: string,
  rsvpId: string,
  editToken: string,
  payload: { guestName: string; status: RSVPStatus; note?: string }
): Promise<RSVPRecord> {
  const res = await fetch(
    `${getApiBaseUrl()}/api/v1/postcards/${encodeURIComponent(slug)}/rsvps/${encodeURIComponent(rsvpId)}`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "X-RSVP-Edit-Token": editToken,
      },
      body: JSON.stringify(payload),
    }
  );
  return parseResponse<RSVPRecord>(res);
}

export async function getHostManage(
  slug: string,
  options: { hostToken?: string; authToken?: string | null }
): Promise<HostManageResponse> {
  const headers = authHeaders(options.authToken);
  if (options.hostToken) {
    headers["X-Host-Token"] = options.hostToken;
  }
  const res = await fetch(
    `${getApiBaseUrl()}/api/v1/postcards/${encodeURIComponent(slug)}/manage`,
    {
      headers,
      cache: "no-store",
    }
  );
  return parseResponse<HostManageResponse>(res);
}

export async function getMyPostcards(
  authToken: string | null
): Promise<PostcardWithSummary[]> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/me/postcards`, {
    headers: authHeaders(authToken),
    cache: "no-store",
  });
  const data = await parseResponse<{ postcards: PostcardWithSummary[] }>(res);
  return data.postcards ?? [];
}

export async function uploadPhoto(
  file: File,
  authToken?: string | null
): Promise<UploadPhotoResponse> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${getApiBaseUrl()}/api/v1/uploads`, {
    method: "POST",
    headers: authHeaders(authToken),
    body: form,
  });
  return parseResponse<UploadPhotoResponse>(res);
}

// --- Admin Backoffice API ---

export async function adminListFonts(
  authToken: string | null
): Promise<CatalogFont[]> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/fonts`, {
    headers: authHeaders(authToken),
    cache: "no-store",
  });
  const data = await parseResponse<{ fonts: CatalogFont[] }>(res);
  return data.fonts ?? [];
}

export async function adminCreateFont(
  payload: Omit<CatalogFont, "id" | "createdAt" | "updatedAt">,
  authToken: string | null
): Promise<CatalogFont> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/fonts`, {
    method: "POST",
    headers: authHeaders(authToken, { "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  return parseResponse<CatalogFont>(res);
}

export async function adminUpdateFont(
  id: string,
  payload: Omit<CatalogFont, "id" | "createdAt" | "updatedAt">,
  authToken: string | null
): Promise<CatalogFont> {
  const res = await fetch(
    `${getApiBaseUrl()}/api/v1/admin/fonts/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      headers: authHeaders(authToken, { "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }
  );
  return parseResponse<CatalogFont>(res);
}

export async function adminDeleteFont(
  id: string,
  authToken: string | null
): Promise<void> {
  const res = await fetch(
    `${getApiBaseUrl()}/api/v1/admin/fonts/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: authHeaders(authToken),
    }
  );
  return parseResponse<void>(res);
}

export async function adminListStickerPacks(
  authToken: string | null
): Promise<CatalogStickerPack[]> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/sticker-packs`, {
    headers: authHeaders(authToken),
    cache: "no-store",
  });
  const data = await parseResponse<{ stickerPacks: CatalogStickerPack[] }>(res);
  return data.stickerPacks ?? [];
}

export async function adminCreateStickerPack(
  payload: Omit<CatalogStickerPack, "id" | "stickers" | "createdAt" | "updatedAt">,
  authToken: string | null
): Promise<CatalogStickerPack> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/sticker-packs`, {
    method: "POST",
    headers: authHeaders(authToken, { "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  return parseResponse<CatalogStickerPack>(res);
}

export async function adminUpdateStickerPack(
  id: string,
  payload: Omit<CatalogStickerPack, "id" | "stickers" | "createdAt" | "updatedAt">,
  authToken: string | null
): Promise<CatalogStickerPack> {
  const res = await fetch(
    `${getApiBaseUrl()}/api/v1/admin/sticker-packs/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      headers: authHeaders(authToken, { "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }
  );
  return parseResponse<CatalogStickerPack>(res);
}

export async function adminDeleteStickerPack(
  id: string,
  authToken: string | null
): Promise<void> {
  const res = await fetch(
    `${getApiBaseUrl()}/api/v1/admin/sticker-packs/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: authHeaders(authToken),
    }
  );
  return parseResponse<void>(res);
}

export async function adminCreateSticker(
  packId: string,
  payload: Omit<CatalogSticker, "id" | "packId" | "createdAt">,
  authToken: string | null
): Promise<CatalogSticker> {
  const res = await fetch(
    `${getApiBaseUrl()}/api/v1/admin/sticker-packs/${encodeURIComponent(packId)}/stickers`,
    {
      method: "POST",
      headers: authHeaders(authToken, { "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }
  );
  return parseResponse<CatalogSticker>(res);
}

export async function adminUpdateSticker(
  id: string,
  payload: Omit<CatalogSticker, "id" | "packId" | "createdAt">,
  authToken: string | null
): Promise<CatalogSticker> {
  const res = await fetch(
    `${getApiBaseUrl()}/api/v1/admin/stickers/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      headers: authHeaders(authToken, { "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }
  );
  return parseResponse<CatalogSticker>(res);
}

export async function adminDeleteSticker(
  id: string,
  authToken: string | null
): Promise<void> {
  const res = await fetch(
    `${getApiBaseUrl()}/api/v1/admin/stickers/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: authHeaders(authToken),
    }
  );
  return parseResponse<void>(res);
}

export async function adminListThemes(
  authToken: string | null
): Promise<CatalogThemeWorld[]> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/themes`, {
    headers: authHeaders(authToken),
    cache: "no-store",
  });
  const data = await parseResponse<{ themes: CatalogThemeWorld[] }>(res);
  return data.themes ?? [];
}

export async function adminCreateTheme(
  payload: Omit<CatalogThemeWorld, "id" | "createdAt" | "updatedAt">,
  authToken: string | null
): Promise<CatalogThemeWorld> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/themes`, {
    method: "POST",
    headers: authHeaders(authToken, { "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  return parseResponse<CatalogThemeWorld>(res);
}

export async function adminUpdateTheme(
  id: string,
  payload: Omit<CatalogThemeWorld, "id" | "createdAt" | "updatedAt">,
  authToken: string | null
): Promise<CatalogThemeWorld> {
  const res = await fetch(
    `${getApiBaseUrl()}/api/v1/admin/themes/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      headers: authHeaders(authToken, { "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }
  );
  return parseResponse<CatalogThemeWorld>(res);
}

export async function adminDeleteTheme(
  id: string,
  authToken: string | null
): Promise<void> {
  const res = await fetch(
    `${getApiBaseUrl()}/api/v1/admin/themes/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: authHeaders(authToken),
    }
  );
  return parseResponse<void>(res);
}

export async function adminUploadImage(
  file: File,
  authToken: string | null
): Promise<UploadPhotoResponse> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/uploads/image`, {
    method: "POST",
    headers: authHeaders(authToken),
    body: form,
  });
  return parseResponse<UploadPhotoResponse>(res);
}

export async function adminUploadFont(
  file: File,
  authToken: string | null
): Promise<UploadAssetResponse> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/uploads/font`, {
    method: "POST",
    headers: authHeaders(authToken),
    body: form,
  });
  return parseResponse<UploadAssetResponse>(res);
}

export async function adminUploadAudio(
  file: File,
  authToken: string | null
): Promise<UploadAssetResponse> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/uploads/audio`, {
    method: "POST",
    headers: authHeaders(authToken),
    body: form,
  });
  return parseResponse<UploadAssetResponse>(res);
}

export async function adminUploadVideo(
  file: File,
  authToken: string | null
): Promise<UploadAssetResponse> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/uploads/video`, {
    method: "POST",
    headers: authHeaders(authToken),
    body: form,
  });
  return parseResponse<UploadAssetResponse>(res);
}

export async function adminGetPostcard(
  slug: string,
  authToken: string | null
): Promise<PostcardRecord> {
  const res = await fetch(
    `${getApiBaseUrl()}/api/v1/admin/postcards/${encodeURIComponent(slug)}`,
    {
      headers: authHeaders(authToken),
      cache: "no-store",
    }
  );
  return parseResponse<PostcardRecord>(res);
}

export async function adminUpdatePostcardLivingPhoto(
  slug: string,
  input: {
    livingPhotoMode: LivingPhotoMode;
    videoUrl?: string;
    videoDownloadUrl?: string;
  },
  authToken: string | null
): Promise<PostcardRecord> {
  const res = await fetch(
    `${getApiBaseUrl()}/api/v1/admin/postcards/${encodeURIComponent(slug)}/living-photo`,
    {
      method: "PUT",
      headers: authHeaders(authToken, { "Content-Type": "application/json" }),
      body: JSON.stringify(input),
    }
  );
  return parseResponse<PostcardRecord>(res);
}
