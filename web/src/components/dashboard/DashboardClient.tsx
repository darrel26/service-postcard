"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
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
  const { isLoaded, isSignedIn, isAdmin, getToken } = useAppAuth();
  const [items, setItems] = useState<PostcardWithSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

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

  return (
    <div className="min-h-screen bg-[#f7f3eb] text-[#29221d]">
      <StudioHeader active="dashboard" />
      <main className="px-6 py-12">
        <div className="mx-auto max-w-4xl space-y-8">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#dfd4c1] pb-6">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-[#73563a]">
                {isAdmin ? "Admin · All Invitations" : "Partyholder Dashboard"}
              </p>
              <h1 className="mt-1 font-serif text-3xl">Your Sent Postcards</h1>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {isAdmin && (
                <Link
                  href="/admin"
                  className="inline-flex min-h-11 sm:min-h-0 items-center gap-1.5 rounded-full border border-[#d9ccb8] bg-[#fcf9f2] px-4 py-2 text-xs font-medium hover:bg-white"
                >
                  <Shield className="h-3.5 w-3.5" />
                  Backoffice
                </Link>
              )}
              <Link
                href="/create"
                className="inline-flex min-h-11 sm:min-h-0 items-center gap-1.5 rounded-full bg-[#29221d] px-5 py-2.5 text-xs font-medium text-[#f7f3eb] hover:bg-[#3f342c]"
              >
                <Plus className="h-3.5 w-3.5" />
                New Postcard
              </Link>
            </div>
          </header>

        {!isLoaded ? (
          <p className="text-sm text-[#6c5b4b]">Loading invitations...</p>
        ) : !isSignedIn ? (
          <div className="rounded-2xl border border-[#dfd4c1] bg-[#fcf9f2] p-10 text-center space-y-4">
            <Mail className="mx-auto h-8 w-8 text-[#8b6b4a]" aria-hidden="true" />
            <h2 className="font-serif text-2xl">
              Sign in to view your invitations
            </h2>
            <p className="text-sm text-[#6c5b4b] max-w-md mx-auto">
              Sign in to manage your sent postcards, copy share links, and track
              guest RSVPs.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Link
                href="/sign-in?redirect_url=/dashboard"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#29221d] px-5 py-2.5 text-xs font-medium text-[#f7f3eb] hover:bg-[#3f342c]"
              >
                Sign In
              </Link>
              <Link
                href="/create"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#d9ccb8] bg-white px-5 py-2.5 text-xs font-medium text-[#29221d] hover:bg-[#f7f3eb]"
              >
                Open Postcard Studio
              </Link>
            </div>
          </div>
        ) : loading ? (
          <p className="text-sm text-[#6c5b4b]">Loading invitations...</p>
        ) : error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-[#be123c]">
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
              className="inline-flex items-center gap-1.5 rounded-full bg-[#29221d] px-5 py-2.5 text-xs font-medium text-[#f7f3eb]"
            >
              <Plus className="h-3.5 w-3.5" />
              Open Postcard Studio
            </Link>
          </div>
        ) : (
          <div className="grid gap-4">
            {items.map(({ postcard, summary }) => (
              <article
                key={postcard.id}
                className="rounded-2xl border border-[#dfd4c1] bg-[#fcf9f2] p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#efe7da] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#6c5b4b]">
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
                    <p className="text-xs text-[#6c5b4b]">
                      {[postcard.content.eventDate, postcard.content.location]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                    <span className="inline-flex items-center gap-1 text-[#5d4f43]">
                      <Users className="h-3.5 w-3.5" />
                      {summary.total} RSVPs
                    </span>
                    <span className="text-emerald-700">
                      {summary.going} going
                    </span>
                    <span className="text-amber-700">
                      {summary.maybe} maybe
                    </span>
                    <span className="text-rose-700">
                      {summary.declined} declined
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyShareLink(postcard.slug)}
                    className="inline-flex min-h-11 sm:min-h-0 items-center gap-1.5 rounded-full border border-[#d9ccb8] bg-white px-3.5 py-2 text-xs font-medium hover:bg-[#f7f3eb]"
                  >
                    {copiedSlug === postcard.slug ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-700" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Share Link
                      </>
                    )}
                  </button>
                  <Link
                    href={`/p/${postcard.slug}`}
                    className="inline-flex min-h-11 sm:min-h-0 items-center gap-1 rounded-full border border-[#d9ccb8] bg-white px-3.5 py-2 text-xs font-medium hover:bg-[#f7f3eb]"
                  >
                    View <ExternalLink className="h-3 w-3" />
                  </Link>
                  <Link
                    href={`/manage/${postcard.slug}`}
                    className="inline-flex min-h-11 sm:min-h-0 items-center gap-1 rounded-full bg-[#29221d] px-4 py-2 text-xs font-medium text-[#f7f3eb] hover:bg-[#3f342c]"
                  >
                    Manage RSVPs
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
      </main>
    </div>
  );
}
