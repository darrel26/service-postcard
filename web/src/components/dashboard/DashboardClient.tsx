"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  ExternalLink,
  Mail,
  Plus,
  Shield,
  Users,
} from "lucide-react";
import {
  ApiError,
  getMyPostcards,
  type PostcardWithSummary,
} from "@/lib/api";
import { useAppAuth } from "@/components/AppAuthContext";
import { StudioHeader } from "@/components/StudioHeader";

export function DashboardClient() {
  const router = useRouter();
  const { isLoaded, isSignedIn, isAdmin, getToken } = useAppAuth();
  const [items, setItems] = useState<PostcardWithSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([]);
  const [batchCopied, setBatchCopied] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        router.push("/create");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router]);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      setLoading(false);
      setItems([]);
      setError(null);
      return;
    }
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const token = await getToken();
        const list = await getMyPostcards(token);
        if (active) setItems(list);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Failed to load your invitations."
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [isLoaded, isSignedIn, getToken]);

  async function copyShareLink(slug: string) {
    const shareUrl = `${window.location.origin}/p/${slug}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug((cur) => (cur === slug ? null : cur)), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }

  function toggleSelect(slug: string) {
    setSelectedSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    );
  }

  async function copySelectedLinks() {
    if (selectedSlugs.length === 0) return;
    const text = selectedSlugs
      .map((slug) => `${window.location.origin}/p/${slug}`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setBatchCopied(true);
      setTimeout(() => setBatchCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable
    }
  }

  return (
    <div className="min-h-screen bg-[#f7f3eb] text-[#29221d]">
      <StudioHeader active="dashboard" />
      <main className="px-4 py-6 sm:px-6 sm:py-12">
        <div className="mx-auto max-w-4xl space-y-6 sm:space-y-8">
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4 border-b border-[#dfd4c1] pb-5 sm:pb-6">
            <div>
              <p className="text-[11px] sm:text-xs uppercase tracking-[0.2em] text-[#73563a]">
                {isAdmin ? "Admin · All Invitations" : "Partyholder Dashboard"}
              </p>
              <h1 className="mt-1 font-serif text-2xl sm:text-3xl">Your Sent Postcards</h1>
            </div>
            <div className="flex items-center gap-2 sm:gap-2.5">
              {isAdmin && (
                <Link
                  href="/admin"
                  className="inline-flex flex-1 sm:flex-none min-h-11 lg:min-h-0 items-center justify-center gap-1.5 rounded-full border border-[#d9ccb8] bg-[#fcf9f2] px-4 py-2 text-xs font-medium hover:bg-white"
                >
                  <Shield className="h-3.5 w-3.5" />
                  Backoffice
                </Link>
              )}
              <Link
                href="/create"
                className="inline-flex flex-1 sm:flex-none min-h-11 lg:min-h-0 items-center justify-center gap-1.5 rounded-full bg-[#29221d] px-5 py-2.5 text-xs font-medium text-[#f7f3eb] hover:bg-[#3f342c]"
              >
                <Plus className="h-3.5 w-3.5" />
                New Postcard
              </Link>
            </div>
          </header>

        {!isLoaded || (isSignedIn && loading) ? (
          <div role="status" aria-live="polite" className="grid gap-4">
            <span className="sr-only">Loading invitations...</span>
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-[#dfd4c1] bg-[#fcf9f2] p-5 shadow-2xs space-y-3"
              >
                <div className="flex items-center gap-2">
                  <div className="h-4 w-16 rounded-full bg-[#e8dfd0] animate-pulse motion-reduce:animate-none" />
                  <div className="h-3 w-20 rounded-full bg-[#efe7d8] animate-pulse motion-reduce:animate-none" />
                </div>
                <div className="h-6 w-56 rounded-full bg-[#e8dfd0] animate-pulse motion-reduce:animate-none" />
                <div className="h-3.5 w-40 rounded-full bg-[#efe7d8] animate-pulse motion-reduce:animate-none" />
              </div>
            ))}
          </div>
        ) : !isSignedIn ? (
          <div className="rounded-2xl border border-[#dfd4c1] bg-[#fcf9f2] p-8 sm:p-10 text-center space-y-4">
            <Mail className="mx-auto h-8 w-8 text-[#8b6b4a]" aria-hidden="true" />
            <h2 className="font-serif text-2xl text-balance">
              Sign in to view your invitations
            </h2>
            <p className="text-sm text-[#6c5b4b] max-w-md mx-auto text-pretty">
              Sign in to manage your sent postcards, copy share links, and track
              guest RSVPs.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Link
                href="/sign-in?redirect_url=/dashboard"
                className="inline-flex min-h-11 lg:min-h-0 items-center gap-1.5 rounded-full bg-[#29221d] px-5 py-2.5 text-xs font-medium text-[#f7f3eb] transition-colors hover:bg-[#3f342c] active:scale-[0.98]"
              >
                Sign In
              </Link>
              <Link
                href="/create"
                className="inline-flex min-h-11 lg:min-h-0 items-center gap-1.5 rounded-full border border-[#d9ccb8] bg-white px-5 py-2.5 text-xs font-medium text-[#29221d] transition-colors hover:bg-[#f7f3eb] active:scale-[0.98]"
              >
                Open Postcard Studio
              </Link>
            </div>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-wax-error/30 bg-wax-error-bg p-6 text-sm text-wax-error">
            {error}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#d9ccb8] bg-[#fcf9f2] p-12 text-center space-y-4">
            <Mail className="mx-auto h-8 w-8 text-[#8b6b4a]" />
            <h2 className="font-serif text-2xl">No postcards yet</h2>
            <p className="text-sm text-[#6c5b4b] max-w-md mx-auto">
              Craft your first wax-sealed postcard invitation and track guest
              RSVPs right from this dashboard.
            </p>
            <Link
              href="/create"
              className="inline-flex min-h-11 lg:min-h-0 items-center gap-1.5 rounded-full bg-[#29221d] px-5 py-2.5 text-xs font-medium text-[#f7f3eb]"
            >
              <Plus className="h-3.5 w-3.5" />
              Open Postcard Studio
            </Link>
          </div>
        ) : (
          <div className="grid gap-4">
            {selectedSlugs.length > 0 && (
              <div
                role="region"
                aria-label="Batch actions"
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline bg-linen px-4 py-2.5 text-xs text-espresso"
              >
                <span className="font-medium">
                  {selectedSlugs.length} selected
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={copySelectedLinks}
                    className="inline-flex min-h-9 sm:min-h-0 items-center gap-1.5 rounded-full bg-espresso px-3.5 py-1.5 font-medium text-parchment hover:bg-espresso-hover"
                  >
                    {batchCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Copied links
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy Share Links
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSlugs([])}
                    className="inline-flex min-h-9 sm:min-h-0 items-center rounded-full border border-input-border bg-white px-3 py-1.5 font-medium text-espresso hover:bg-parchment"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}
            {items.map(({ postcard, summary }) => {
              const isSelected = selectedSlugs.includes(postcard.slug);
              return (
              <article
                key={postcard.id}
                className={`rounded-2xl border p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                  isSelected
                    ? "border-brass bg-white"
                    : "border-hairline bg-cotton"
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelect(postcard.slug)}
                    aria-label={`Select ${postcard.content.title}`}
                    className="mt-1.5 h-4 w-4 rounded border-input-border accent-espresso"
                  />
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-linen px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider text-umber">
                        {postcard.mode}
                      </span>
                    <span className="text-xs text-[#73563a]">
                      {new Date(postcard.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <h2 className="font-serif text-xl truncate">
                    {postcard.content.title}
                  </h2>
                  {(postcard.content.eventDate || postcard.content.location) && (
                    <p className="min-w-0 break-words text-xs text-[#6c5b4b]">
                      {[postcard.content.eventDate, postcard.content.location]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-xs tabular-nums">
                    <span className="inline-flex items-center gap-1 text-[#5d4f43]">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      {summary.total} {summary.total === 1 ? "RSVP" : "RSVPs"}
                    </span>
                    <span className="text-emerald-700">
                      {summary.going}{" "}
                      {postcard.mode === "personal" ? "accepted" : "going"}
                    </span>
                    {postcard.mode !== "personal" && (
                      <span className="text-amber-700">
                        {summary.maybe} maybe
                      </span>
                    )}
                    <span className="text-wax-error">
                      {summary.declined} declined
                    </span>
                  </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyShareLink(postcard.slug)}
                    className="inline-flex min-h-10 lg:min-h-0 items-center justify-center gap-1.5 rounded-full border border-[#d9ccb8] bg-white px-3.5 py-2 text-xs font-medium transition-colors hover:bg-[#f7f3eb] active:scale-[0.98]"
                  >
                    {copiedSlug === postcard.slug ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Share Link
                      </>
                    )}
                  </button>
                  <Link
                    href={`/p/${postcard.slug}`}
                    className="inline-flex min-h-10 lg:min-h-0 items-center justify-center gap-1 rounded-full border border-[#d9ccb8] bg-white px-3.5 py-2 text-xs font-medium transition-colors hover:bg-[#f7f3eb] active:scale-[0.98]"
                  >
                    View <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </Link>
                  <Link
                    href={`/manage/${postcard.slug}`}
                    className="col-span-2 sm:col-span-1 inline-flex min-h-10 lg:min-h-0 items-center justify-center gap-1 rounded-full bg-espresso px-4 py-2 text-xs font-medium text-parchment transition-colors hover:bg-espresso-hover active:scale-[0.98]"
                  >
                    Manage RSVPs
                  </Link>
                </div>
              </article>
              );
            })}
          </div>
        )}
      </div>
      </main>
    </div>
  );
}
