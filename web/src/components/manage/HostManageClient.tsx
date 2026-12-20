"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  HelpCircle,
  Lock,
  XCircle,
} from "lucide-react";
import { ApiError, getHostManage, type HostManageResponse } from "@/lib/api";
import { useAppAuth } from "@/components/AppAuthContext";
import { StudioHeader } from "@/components/StudioHeader";

export function HostManageClient({
  slug,
  token,
}: {
  slug: string;
  token: string;
}) {
  const { isLoaded, isSignedIn, getToken } = useAppAuth();
  const [effectiveToken, setEffectiveToken] = useState(token);
  const [data, setData] = useState<HostManageResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [unauthorized, setUnauthorized] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Support #token=... fragments (never sent to servers) and immediately strip
  // legacy ?token= / #token= secrets from the browser address bar and history.
  useEffect(() => {
    if (typeof window === "undefined") return;
    let resolved = token;
    if (!resolved && window.location.hash) {
      const hashParams = new URLSearchParams(window.location.hash.slice(1));
      const hashToken = hashParams.get("token")?.trim();
      if (hashToken) {
        resolved = hashToken;
      }
    }
    if (resolved && resolved !== effectiveToken) {
      setEffectiveToken(resolved);
    }
    if (
      window.location.search.includes("token=") ||
      window.location.hash.includes("token=")
    ) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [token, effectiveToken]);

  useEffect(() => {
    if (!isLoaded) return;
    let active = true;
    async function load() {
      setLoading(true);
      setUnauthorized(false);
      setError(null);
      try {
        const authToken = isSignedIn ? await getToken() : null;
        if (!effectiveToken && !authToken) {
          if (active) {
            setUnauthorized(true);
            setLoading(false);
          }
          return;
        }
        const res = await getHostManage(slug, {
          hostToken: effectiveToken || undefined,
          authToken,
        });
        if (active) {
          setData(res);
        }
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          setUnauthorized(true);
        } else {
          setError(
            err instanceof ApiError
              ? err.message
              : "Failed to load host dashboard."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [slug, effectiveToken, isLoaded, isSignedIn, getToken]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f7f3eb] text-[#29221d] flex flex-col">
        <StudioHeader active="manage" />
        <main className="flex flex-1 items-center justify-center px-6">
          <p className="text-sm text-[#6c5b4b]">Loading host responses...</p>
        </main>
      </div>
    );
  }

  if (unauthorized) {
    return (
      <div className="min-h-screen bg-[#f7f3eb] text-[#29221d] flex flex-col">
        <StudioHeader active="manage" />
        <main className="flex flex-1 items-center justify-center px-6">
          <div className="max-w-md rounded-2xl border border-red-200 bg-[#fcf9f2] p-8 text-center shadow-sm space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-700">
              <Lock className="h-5 w-5" />
            </div>
            <h1 className="font-serif text-2xl">Unauthorized Host Access</h1>
            <p className="text-sm text-[#6c5b4b]">
              Sign in as the postcard owner (or admin), or open the private legacy
              management link generated when the postcard was published.
            </p>
            <div className="flex items-center justify-center gap-3">
              <Link
                href="/sign-in"
                className="inline-flex rounded-full bg-[#29221d] px-5 py-2.5 text-xs font-medium text-[#f7f3eb]"
              >
                Sign In
              </Link>
              <Link
                href="/"
                className="inline-flex rounded-full border border-[#d9ccb8] px-5 py-2.5 text-xs font-medium text-[#29221d]"
              >
                Return Home
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#f7f3eb] text-[#29221d] flex flex-col">
        <StudioHeader active="manage" />
        <main className="flex flex-1 items-center justify-center px-6">
          <div className="max-w-md rounded-2xl border border-[#dfd4c1] bg-[#fcf9f2] p-8 text-center space-y-3">
            <h1 className="font-serif text-2xl">Unable to Load Dashboard</h1>
            <p className="text-sm text-[#6c5b4b]">{error || "Postcard not found."}</p>
          </div>
        </main>
      </div>
    );
  }

  const { postcard, summary, rsvps } = data;

  return (
    <div className="min-h-screen bg-[#f7f3eb] text-[#29221d]">
      <StudioHeader active="manage" />
      <main className="px-6 py-12">
        <div className="mx-auto max-w-3xl space-y-8">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#dfd4c1] pb-6">
            <div>
              {isSignedIn && (
                <Link
                  href="/dashboard"
                  className="mb-2 inline-flex items-center gap-1 text-xs text-[#6c5b4b] hover:text-[#29221d]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Dashboard
                </Link>
              )}
              <p className="text-xs uppercase tracking-[0.2em] text-[#73563a]">
                Host Dashboard · {postcard.mode} mode
              </p>
              <h1 className="mt-1 font-serif text-3xl">
                {postcard.content.title}
              </h1>
              {(postcard.content.eventDate || postcard.content.location) && (
                <p className="mt-1 text-sm text-[#6c5b4b]">
                  {[postcard.content.eventDate, postcard.content.location]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            </div>
            <Link
              href={`/p/${postcard.slug}`}
              className="inline-flex min-h-11 sm:min-h-0 items-center gap-1.5 rounded-full border border-[#d9ccb8] bg-[#fcf9f2] px-4 py-2 text-xs font-medium hover:bg-white"
            >
              View Postcard <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </header>

        {/* Summary stats */}
        <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-[#dfd4c1] bg-[#fcf9f2] p-4">
            <p className="text-xs uppercase tracking-wider text-[#6c5b4b]">
              Total
            </p>
            <p className="mt-1 font-serif text-3xl">{summary.total}</p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
            <p className="text-xs uppercase tracking-wider text-emerald-800">
              Going
            </p>
            <p className="mt-1 font-serif text-3xl text-emerald-900">
              {summary.going}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
            <p className="text-xs uppercase tracking-wider text-amber-800">
              Maybe
            </p>
            <p className="mt-1 font-serif text-3xl text-amber-900">
              {summary.maybe}
            </p>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4">
            <p className="text-xs uppercase tracking-wider text-rose-800">
              Declined
            </p>
            <p className="mt-1 font-serif text-3xl text-rose-900">
              {summary.declined}
            </p>
          </div>
        </section>

        {/* Guest responses list */}
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-[#6c5b4b]">
            Guest Responses ({rsvps.length})
          </h2>

          {rsvps.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#d9ccb8] bg-[#fcf9f2] p-8 text-center text-sm text-[#6c5b4b]">
              No responses yet. Share your postcard link to start collecting
              replies!
            </div>
          ) : (
            <ul className="space-y-3">
              {rsvps.map((r) => (
                <li
                  key={r.id}
                  className="rounded-xl border border-[#dfd4c1] bg-[#fcf9f2] p-4 shadow-2xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {r.status === "going" && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                      )}
                      {r.status === "maybe" && (
                        <HelpCircle className="h-4 w-4 text-amber-700" />
                      )}
                      {r.status === "declined" && (
                        <XCircle className="h-4 w-4 text-rose-700" />
                      )}
                      <span className="font-medium">{r.guestName}</span>
                      <span className="rounded-full bg-[#efe7da] px-2.5 py-0.5 text-[11px] uppercase tracking-wider text-[#5d4f43]">
                        {r.status}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#73563a]">
                      <Clock className="h-3 w-3" />
                      {new Date(r.createdAt).toLocaleString()}
                    </span>
                  </div>
                  {r.note && (
                    <p className="mt-2 border-l-2 border-[#d9ccb8] pl-3 text-sm text-[#5d4f43]">
                      {r.note}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      </main>
    </div>
  );
}
