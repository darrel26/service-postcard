import type { ThemeRecipe } from "./themes";

export type PostcardMode = "personal" | "group";
export type RSVPStatus = "going" | "maybe" | "declined";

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
  theme: Partial<ThemeRecipe>;
  content: PostcardContent;
  photoUrl?: string;
  createdAt: string;
}

export interface CreatePostcardInput {
  mode: PostcardMode;
  theme: ThemeRecipe;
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
  createdAt: string;
}

export interface RSVPSummary {
  total: number;
  going: number;
  maybe: number;
  declined: number;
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

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function getApiBaseUrl(): string {
  if (typeof window === "undefined") {
    return (
      process.env.API_BASE_URL ||
      process.env.NEXT_PUBLIC_API_BASE_URL ||
      "http://localhost:8080"
    ).replace(/\/+$/, "");
  }
  return (
    process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8080"
  ).replace(/\/+$/, "");
}

async function parseResponse<T>(res: Response): Promise<T> {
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
    const msg =
      parsed &&
      typeof parsed === "object" &&
      "error" in parsed &&
      typeof (parsed as { error: unknown }).error === "string"
        ? (parsed as { error: string }).error
        : `Request failed with status ${res.status}`;
    throw new ApiError(res.status, msg);
  }
  return parsed as T;
}

export async function createPostcard(
  input: CreatePostcardInput
): Promise<CreatePostcardResponse> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/postcards`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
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

export async function getHostManage(
  slug: string,
  hostToken: string
): Promise<HostManageResponse> {
  const res = await fetch(
    `${getApiBaseUrl()}/api/v1/postcards/${encodeURIComponent(slug)}/manage`,
    {
      headers: { "X-Host-Token": hostToken },
      cache: "no-store",
    }
  );
  return parseResponse<HostManageResponse>(res);
}

export async function uploadPhoto(file: File): Promise<UploadPhotoResponse> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${getApiBaseUrl()}/api/v1/uploads`, {
    method: "POST",
    body: form,
  });
  return parseResponse<UploadPhotoResponse>(res);
}
