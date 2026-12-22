"use client";

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Plus, Trash2, Upload } from "lucide-react";
import {
  ApiError,
  adminCreateSticker,
  adminCreateStickerPack,
  adminDeleteSticker,
  adminDeleteStickerPack,
  adminListStickerPacks,
  adminUpdateSticker,
  adminUpdateStickerPack,
  adminUploadImage,
  type CatalogStatus,
  type CatalogSticker,
  type CatalogStickerPack,
} from "@/lib/api";
import { useAppAuth } from "@/components/AppAuthContext";

export function StickerPacksManager() {
  const { getToken } = useAppAuth();
  const [packs, setPacks] = useState<CatalogStickerPack[]>([]);
  const [selectedPackId, setSelectedPackId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeletePackId, setConfirmDeletePackId] = useState<string | null>(null);
  const [confirmDeleteStickerId, setConfirmDeleteStickerId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [uploadingStickers, setUploadingStickers] = useState(false);

  // Pack form
  const [editingPackId, setEditingPackId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<CatalogStatus>("published");

  const loadPacks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const tok = await getToken();
      const list = await adminListStickerPacks(tok);
      setPacks(list);
      setSelectedPackId((cur) =>
        cur && list.some((p) => p.id === cur) ? cur : list[0]?.id ?? null
      );
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to load sticker packs."
      );
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    loadPacks();
  }, [loadPacks]);

  function resetPackForm() {
    setEditingPackId(null);
    setName("");
    setSlug("");
    setDescription("");
    setStatus("published");
  }

  function startEditPack(pack: CatalogStickerPack) {
    setEditingPackId(pack.id);
    setName(pack.name);
    setSlug(pack.slug);
    setDescription(pack.description || "");
    setStatus(pack.status);
  }

  async function handleSavePack(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const tok = await getToken();
      const payload = {
        slug: slug.trim().toLowerCase(),
        name: name.trim(),
        description: description.trim(),
        coverUrl: "",
        status,
        sortOrder: packs.length + 1,
      };
      if (editingPackId) {
        await adminUpdateStickerPack(editingPackId, payload, tok);
      } else {
        const created = await adminCreateStickerPack(payload, tok);
        setSelectedPackId(created.id);
      }
      resetPackForm();
      await loadPacks();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to save sticker pack."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePack(id: string) {
    try {
      const tok = await getToken();
      await adminDeleteStickerPack(id, tok);
      if (editingPackId === id) resetPackForm();
      await loadPacks();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to delete pack."
      );
    }
  }

  async function handleMultiStickerUpload(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0 || !selectedPackId) return;
    setUploadingStickers(true);
    setError(null);
    try {
      const tok = await getToken();
      const currentPack = packs.find((p) => p.id === selectedPackId);
      let order = (currentPack?.stickers.length ?? 0) + 1;
      for (const file of files) {
        const uploaded = await adminUploadImage(file, tok);
        const baseLabel = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
        await adminCreateSticker(
          selectedPackId,
          {
            label: baseLabel.slice(0, 60) || `Sticker ${order}`,
            imageUrl: uploaded.url,
            width: uploaded.width,
            height: uploaded.height,
            defaultScale: 1,
            defaultTiltDeg: 0,
            sortOrder: order++,
          },
          tok
        );
      }
      await loadPacks();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Sticker upload failed. Use transparent PNG or WebP images under 5 MB."
      );
    } finally {
      setUploadingStickers(false);
      e.target.value = "";
    }
  }

  async function handleUpdateStickerMeta(
    stk: CatalogSticker,
    patch: Partial<Pick<CatalogSticker, "label" | "defaultScale" | "defaultTiltDeg">>
  ) {
    try {
      const tok = await getToken();
      await adminUpdateSticker(
        stk.id,
        {
          label: patch.label ?? stk.label,
          imageUrl: stk.imageUrl,
          width: stk.width,
          height: stk.height,
          defaultScale: patch.defaultScale ?? stk.defaultScale,
          defaultTiltDeg: patch.defaultTiltDeg ?? stk.defaultTiltDeg,
          sortOrder: stk.sortOrder,
        },
        tok
      );
      await loadPacks();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to update sticker."
      );
    }
  }

  async function handleDeleteSticker(id: string) {
    try {
      const tok = await getToken();
      await adminDeleteSticker(id, tok);
      await loadPacks();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to delete sticker."
      );
    }
  }

  const activePack = packs.find((p) => p.id === selectedPackId) ?? null;

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      {/* Left: Pack CRUD + List */}
      <div className="lg:col-span-5 space-y-6">
        <form
          onSubmit={handleSavePack}
          className="rounded-2xl border border-[#dfd4c1] bg-[#fcf9f2] p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl">
              {editingPackId ? "Edit Sticker Pack" : "New Sticker Pack"}
            </h2>
            {editingPackId && (
              <button
                type="button"
                onClick={resetPackForm}
                className="text-xs underline text-[#6c5b4b]"
              >
                Cancel
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs">
              <span className="text-[#6c5b4b]">Pack Name *</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!editingPackId) {
                    setSlug(
                      e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, "-")
                        .replace(/^-|-$/g, "")
                    );
                  }
                }}
                placeholder="Hong Kong Neon"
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
                placeholder="hong-kong-neon"
                className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-sm font-mono"
              />
            </label>
          </div>

          <label className="block text-xs">
            <span className="text-[#6c5b4b]">Description</span>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Glowing neon signs, dim sum, and trams"
              className="mt-1 w-full rounded-lg border border-[#d9ccb8] bg-white px-3 py-2 text-sm"
            />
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

          {error && (
            <p role="alert" className="text-xs text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#29221d] px-5 py-2.5 text-xs font-medium text-[#f7f3eb] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {saving ? "Saving..." : editingPackId ? "Update Pack" : "Create Pack"}
          </button>
        </form>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-[#6c5b4b]">
            All Packs ({packs.length})
          </h3>
          {loading ? (
            <p className="text-xs text-[#6c5b4b]">Loading...</p>
          ) : (
            packs.map((pack) => {
              const selected = selectedPackId === pack.id;
              return (
                <div
                  key={pack.id}
                  className={`rounded-xl border p-3.5 flex items-center justify-between gap-2 transition-colors ${
                    selected
                      ? "border-[#29221d] bg-white"
                      : "border-[#dfd4c1] bg-[#fcf9f2] hover:bg-white"
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSelectedPackId(pack.id)}
                    className="flex-1 min-w-0 text-left cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8b6b4a]"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm truncate">
                        {pack.name}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] uppercase ${
                          pack.status === "published"
                            ? "bg-emerald-100 text-emerald-800"
                            : pack.status === "draft"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-stone-200 text-stone-700"
                        }`}
                      >
                        {pack.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#6c5b4b] truncate">
                      {pack.stickers.length} stickers · /{pack.slug}
                    </p>
                  </button>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {confirmDeletePackId === pack.id ? (
                      <div
                        role="group"
                        aria-label={`Confirm deleting ${pack.name}`}
                        className="flex items-center gap-1"
                      >
                        <button
                          type="button"
                          disabled={deletingId === pack.id}
                          onClick={async () => {
                            setDeletingId(pack.id);
                            try {
                              await handleDeletePack(pack.id);
                              setConfirmDeletePackId(null);
                            } finally {
                              setDeletingId(null);
                            }
                          }}
                          className="rounded-full bg-[#be123c] px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90 disabled:opacity-50"
                        >
                          {deletingId === pack.id
                            ? "Deleting..."
                            : pack.status === "published"
                              ? "Delete live pack"
                              : "Confirm"}
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === pack.id}
                          onClick={() => setConfirmDeletePackId(null)}
                          className="rounded-full border border-[#d9ccb8] bg-white px-2.5 py-1 text-[11px]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => startEditPack(pack)}
                          className="rounded-full border border-[#d9ccb8] px-2.5 py-1 text-[11px]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${pack.name} sticker pack`}
                          onClick={() => setConfirmDeletePackId(pack.id)}
                          className="rounded-full border border-rose-200 p-1.5 text-[#be123c] hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Stickers inside selected pack */}
      <div className="lg:col-span-7 rounded-2xl border border-[#dfd4c1] bg-[#fcf9f2] p-6 space-y-5 h-fit">
        {!activePack ? (
          <p className="text-sm text-[#6c5b4b]">
            Create or select a sticker pack on the left to upload transparent
            PNG/WebP stickers.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5dac9] pb-4">
              <div>
                <h2 className="font-serif text-xl">{activePack.name}</h2>
                <p className="text-xs text-[#6c5b4b]">
                  {activePack.description || "Upload transparent PNG/WebP stickers (alpha preserved)."}
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#29221d] px-4 py-2 text-xs font-medium text-[#f7f3eb] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#8b6b4a]">
                <Upload className="h-3.5 w-3.5" />
                {uploadingStickers ? "Uploading..." : "Upload Stickers"}
                <input
                  type="file"
                  multiple
                  accept="image/png,image/webp,image/jpeg"
                  onChange={handleMultiStickerUpload}
                  disabled={uploadingStickers}
                  className="sr-only"
                />
              </label>
            </div>

            {activePack.stickers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#d9ccb8] bg-white p-10 text-center text-xs text-[#6c5b4b]">
                No stickers in this pack yet. Click &ldquo;Upload Stickers&rdquo; to
                add multiple transparent images at once.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                {activePack.stickers.map((stk) => (
                  <div
                    key={stk.id}
                    className="flex items-center gap-3 rounded-xl border border-[#e5dac9] bg-white p-3"
                  >
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-[#f3ede2] p-1.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={stk.imageUrl}
                        alt={stk.label}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <input
                        type="text"
                        defaultValue={stk.label}
                        onBlur={(e) => {
                          const next = e.target.value.trim();
                          if (next && next !== stk.label) {
                            handleUpdateStickerMeta(stk, { label: next });
                          }
                        }}
                        className="w-full rounded border border-[#dfd4c1] px-2 py-1 text-xs font-medium"
                      />
                      <div className="flex items-center gap-2 text-[11px] text-[#6c5b4b]">
                        <label className="flex items-center gap-1">
                          Scale
                          <input
                            type="number"
                            step="0.1"
                            min="0.4"
                            max="2.2"
                            defaultValue={stk.defaultScale}
                            onBlur={(e) =>
                              handleUpdateStickerMeta(stk, {
                                defaultScale: Number(e.target.value) || 1,
                              })
                            }
                            className="w-14 rounded border border-[#dfd4c1] px-1.5 py-0.5 text-[11px]"
                          />
                        </label>
                        <label className="flex items-center gap-1">
                          Tilt°
                          <input
                            type="number"
                            step="1"
                            min="-45"
                            max="45"
                            defaultValue={stk.defaultTiltDeg}
                            onBlur={(e) =>
                              handleUpdateStickerMeta(stk, {
                                defaultTiltDeg: Number(e.target.value) || 0,
                              })
                            }
                            className="w-14 rounded border border-[#dfd4c1] px-1.5 py-0.5 text-[11px]"
                          />
                        </label>
                      </div>
                    </div>
                    {confirmDeleteStickerId === stk.id ? (
                      <div
                        role="group"
                        aria-label={`Confirm deleting ${stk.label}`}
                        className="flex flex-col items-end gap-1 shrink-0"
                      >
                        <button
                          type="button"
                          disabled={deletingId === stk.id}
                          onClick={async () => {
                            setDeletingId(stk.id);
                            try {
                              await handleDeleteSticker(stk.id);
                              setConfirmDeleteStickerId(null);
                            } finally {
                              setDeletingId(null);
                            }
                          }}
                          className="rounded-full bg-[#be123c] px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90 disabled:opacity-50"
                        >
                          {deletingId === stk.id ? "..." : "Delete"}
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === stk.id}
                          onClick={() => setConfirmDeleteStickerId(null)}
                          className="rounded-full border border-[#d9ccb8] bg-white px-2 py-0.5 text-[10px]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteStickerId(stk.id)}
                        aria-label={`Delete ${stk.label}`}
                        className="rounded-full p-1.5 text-[#be123c] hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
