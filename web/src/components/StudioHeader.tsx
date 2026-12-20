"use client";

import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { useAppAuth } from "@/components/AppAuthContext";

export type StudioHeaderActive = "create" | "dashboard" | "manage" | "admin";

const HAS_CLERK = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

const BASE_PILL =
  "inline-flex min-h-11 lg:min-h-0 items-center justify-center rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors";
const ACTIVE_PILL = "bg-[#29221d] text-[#f7f3eb] hover:bg-[#3f342c]";
const SECONDARY_PILL =
  "border border-[#d9ccb8] bg-white text-[#29221d] hover:bg-[#f7f3eb]";

export function StudioHeader({ active }: { active?: StudioHeaderActive }) {
  const { isLoaded, isSignedIn, isAdmin } = useAppAuth();

  const createActive = active === "create";
  const dashboardActive = active === "dashboard" || active === "manage";
  const adminActive = active === "admin";

  return (
    <header
      data-studio-header
      className="sticky top-0 z-30 border-b border-[#e4dac8] bg-[#fcf9f2]/95 backdrop-blur-xs"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] py-2.5 sm:px-6 sm:py-3">
        <Link
          href="/"
          className="font-serif text-xl tracking-tight text-[#29221d]"
        >
          Postcard Studio
        </Link>

        <nav
          aria-label="Studio navigation"
          className="flex flex-wrap items-center gap-2"
        >
          <Link
            href="/create"
            aria-current={createActive ? "page" : undefined}
            className={`${BASE_PILL} ${createActive ? ACTIVE_PILL : SECONDARY_PILL}`}
          >
            Create
          </Link>

          <Link
            href="/dashboard"
            aria-current={active === "dashboard" ? "page" : undefined}
            className={`${BASE_PILL} ${dashboardActive ? ACTIVE_PILL : SECONDARY_PILL}`}
          >
            My Invitations
          </Link>

          {isAdmin && (
            <Link
              href="/admin"
              aria-current={adminActive ? "page" : undefined}
              className={`${BASE_PILL} ${adminActive ? ACTIVE_PILL : SECONDARY_PILL}`}
            >
              Backoffice
            </Link>
          )}

          {isLoaded && isSignedIn && HAS_CLERK && (
            <div className="ml-1 flex items-center">
              <UserButton />
            </div>
          )}

          {isLoaded && !isSignedIn && (
            <Link
              href={active === "create" ? "/sign-in?redirect_url=/create" : "/sign-in"}
              className={`${BASE_PILL} ${SECONDARY_PILL}`}
            >
              Sign In
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
