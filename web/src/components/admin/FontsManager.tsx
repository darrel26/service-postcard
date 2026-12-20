"use client";

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Plus, Trash2, Upload } from "lucide-react";
import {
  ApiError,
  adminCreateFont,
  adminDeleteFont,
  adminListFonts,
  adminUpdateFont,
  adminUploadFont,
  type CatalogFont,
  type CatalogStatus,
  type FontSource,
} from "@/lib/api";
import { useAppAuth } from "@/components/AppAuthContext";
import { useDynamicFont } from "@/lib/font-loader";

export function FontsManager() {
  const { getToken } = useAppAuth();
  const [fonts, setFonts] = useState<CatalogFont[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [source, setSource] = useState<FontSource>("google");
  const [cssFamily, setCssFamily] = useState("");
  const [weightsText, setWeightsText] = useState("400, 700");
  const [fileUrl, setFileUrl] = useState("");
  const [status, setStatus] = useState<CatalogStatus>("published");

  const previewFont = cssFamily.trim()
    ? {
        slug: slug || "preview",
        name: name || cssFamily,
        source,
        cssFamily: cssFamily.trim(),
        googleWeights: weightsText
          .split(",")
          .map((s) => Number(s.trim()))
          .filter((n) => Number.isFinite(n) && n > 0),
        fileUrl: fileUrl || undefined,
      }
    : null;
  useDynamicFont(previewFont);

  const loadFonts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const tok = await getToken();
      const list = await adminListFonts(tok);
      setFonts(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load fonts.");
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    loadFonts();
  }, [loadFonts]);

  function resetForm() {
    setEditingId(null);
    setName("");
    setSlug("");
    setSource("google");
    setCssFamily("");
    setWeightsText("400, 700");
    setFileUrl("");
    setStatus("published");
  }

  function startEdit(f: CatalogFont) {
    setEditingId(f.id);
    setName(f.name);
    setSlug(f.slug);
    setSource(f.source);
    setCssFamily(f.cssFamily);
    setWeightsText((f.googleWeights ?? [400, 700]).join(", "));
    setFileUrl(f.fileUrl || "");
    setStatus(f.status);
  }

  async function handleFontUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const tok = await getToken();
      const res = await adminUploadFont(file, tok);
      setFileUrl(res.url);
      setSource("woff2");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Font upload failed. Only valid .woff2 files up to 2 MB are allowed."
      );
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const tok = await getToken();
      const weights = weightsText
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n > 0);
      const payload = {
        slug: slug.trim().toLowerCase(),
        name: name.trim(),
        source,
        cssFamily: cssFamily.trim(),
        googleWeights: weights.length > 0 ? weights : [400, 700],
        fileUrl: source === "woff2" ? fileUrl.trim() : "",
        status,
        sortOrder: fonts.length + 1,
      };
      if (editingId) {
        await adminUpdateFont(editingId, payload, tok);
      } else {
        await adminCreateFont(payload, tok);
      }
      resetForm();
      await loadFonts();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save font.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      const tok = await getToken();
      await adminDeleteFont(id, tok);
      if (editingId === id) resetForm();
      await loadFonts();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete font.");
    }
  }

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-5 rounded-2xl border border-[#dfd4c1] bg-[#fcf9f2] p-6 space-y-4 h-fit"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl">
            {editingId ? "Edit Font" : "Add Font"}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs underline text-[#6c5b4b]"
            >
              Cancel edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block text-xs">
            <span className="text-[#6c5b4b]">Display Name *</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!editingId) {
                  setSlug(
                    e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, "-")
                      .replace(/^-|-$/g, "")
                  );
                }
              }}
              placeholder="Noto Serif JP"
              className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs">
            <span className="text-[#6c5b4b]">Slug *</span>
            <input
              type="text"
              required
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="noto-serif-jp"
              className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-sm font-mono"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block text-xs">
            <span className="text-[#6c5b4b]">Source</span>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value as FontSource)}
              className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-sm"
            >
              <option value="google">Google Fonts</option>
              <option value="woff2">Uploaded .woff2</option>
            </select>
          </label>

          <label className="block text-xs">
            <span className="text-[#6c5b4b]">Status</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as CatalogStatus)}
              className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-sm"
            >
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
          </label>
        </div>

        <label className="block text-xs">
          <span className="text-[#6c5b4b]">CSS Font Family *</span>
          <input
            type="text"
            required
            value={cssFamily}
            onChange={(e) => setCssFamily(e.target.value)}
            placeholder="Noto Serif JP"
            className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-sm"
          />
        </label>

        {source === "google" ? (
          <label className="block text-xs">
            <span className="text-[#6c5b4b]">Google Weights (comma-separated)</span>
            <input
              type="text"
              value={weightsText}
              onChange={(e) => setWeightsText(e.target.value)}
              placeholder="400, 600, 700"
              className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-sm font-mono"
            />
          </label>
        ) : (
          <div className="space-y-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-xs font-medium hover:bg-[#f7f3eb] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#8b6b4a]">
              <Upload className="h-3.5 w-3.5" />
              {uploading ? "Uploading .woff2..." : "Upload .woff2 Font (max 2 MB)"}
              <input
                type="file"
                accept=".woff2,font/woff2"
                onChange={handleFontUpload}
                disabled={uploading}
                className="sr-only"
              />
            </label>
            {fileUrl && (
              <p className="text-[11px] font-mono text-emerald-800 break-all">
                Uploaded: {fileUrl}
              </p>
            )}
          </div>
        )}

        {cssFamily && (
          <div className="rounded-xl border border-[#e5dac9] bg-white p-4">
            <p className="text-[10px] uppercase tracking-wider text-[#73563a]">
              Live Font Preview
            </p>
            <p
              className="mt-2 text-2xl"
              style={{ fontFamily: `"${cssFamily}", serif` }}
            >
              You&apos;re invited to a midnight soirée!
            </p>
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs text-red-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={saving || uploading}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#29221d] px-5 py-2.5 text-xs font-medium text-[#f7f3eb] disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          {saving ? "Saving..." : editingId ? "Update Font" : "Save Font"}
        </button>
      </form>

      <div className="lg:col-span-7 space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-[#6c5b4b]">
          Catalog Fonts ({fonts.length})
        </h2>
        {loading ? (
          <p className="text-sm text-[#6c5b4b]">Loading fonts...</p>
        ) : (
          <div className="space-y-2.5">
            {fonts.map((f) => (
              <div
                key={f.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#dfd4c1] bg-[#fcf9f2] p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm">{f.name}</span>
                    <span className="rounded-full bg-[#efe7da] px-2 py-0.5 text-[10px] uppercase">
                      {f.source}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] uppercase ${
                        f.status === "published"
                          ? "bg-emerald-100 text-emerald-800"
                          : f.status === "draft"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-stone-200 text-stone-700"
                      }`}
                    >
                      {f.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs font-mono text-[#6c5b4b]">
                    {f.cssFamily} · /{f.slug}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {confirmDeleteId === f.id ? (
                    <div
                      role="group"
                      aria-label={`Confirm deleting ${f.name}`}
                      className="flex items-center gap-1.5"
                    >
                      <button
                        type="button"
                        disabled={deletingId === f.id}
                        onClick={async () => {
                          setDeletingId(f.id);
                          try {
                            await handleDelete(f.id);
                            setConfirmDeleteId(null);
                          } finally {
                            setDeletingId(null);
                          }
                        }}
                        className="rounded-full bg-[#be123c] px-3 py-1 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                      >
                        {deletingId === f.id
                          ? "Deleting..."
                          : f.status === "published"
                            ? "Delete live font"
                            : "Confirm delete"}
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === f.id}
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-full border border-[#d9ccb8] bg-white px-3 py-1 text-xs hover:bg-[#f7f3eb]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => startEdit(f)}
                        className="rounded-full border border-[#d9ccb8] bg-white px-3 py-1 text-xs hover:bg-[#f7f3eb]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(f.id)}
                        aria-label={`Delete ${f.name}`}
                        className="rounded-full border border-rose-200 bg-white p-1.5 text-[#be123c] hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
