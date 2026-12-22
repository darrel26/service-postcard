"use client";

import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { useAppAuth } from "@/components/AppAuthContext";

export type StudioHeaderActive = "create" | "dashboard" | "manage" | "admin";

const HAS_CLERK = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

const TAB_BASE =
  "flex-1 sm:flex-none inline-flex min-h-10 sm:min-h-0 items-center justify-center border-b-2 sm:py-1 text-xs font-medium transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8b6b4a]";
const TAB_ACTIVE = "border-[#29221d] text-[#29221d]";
const TAB_IDLE = "border-transparent text-[#5d4f43] hover:text-[#29221d]";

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
      <div className="mx-auto flex max-w-7xl flex-col sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-2.5">
        <div className="flex items-center justify-between px-[max(0.875rem,env(safe-area-inset-left))] pr-[max(0.875rem,env(safe-area-inset-right))] pt-2.5 pb-2 sm:contents">
          <Link
            href="/"
            className="font-serif text-lg tracking-tight text-[#29221d] sm:order-1 sm:text-xl"
          >
            Postcard Studio
          </Link>

          <div className="flex shrink-0 items-center sm:order-3">
            {isLoaded && isSignedIn && HAS_CLERK && <UserButton />}
            {isLoaded && !isSignedIn && (
              <Link
                href={active === "create" ? "/sign-in?redirect_url=/create" : "/sign-in"}
                className="inline-flex items-center justify-center rounded-full border border-[#d9ccb8] bg-white px-3 py-1 text-xs font-medium text-[#29221d] transition-colors hover:bg-[#f7f3eb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8b6b4a]"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>

        <nav
          aria-label="Studio navigation"
          className="flex items-center justify-around border-t border-[#ece3d5] px-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:order-2 sm:gap-5 sm:border-t-0 sm:px-0"
        >
          <Link
            href="/create"
            aria-current={createActive ? "page" : undefined}
            className={`${TAB_BASE} ${createActive ? TAB_ACTIVE : TAB_IDLE}`}
          >
            Create
          </Link>

          <Link
            href="/dashboard"
            aria-current={active === "dashboard" ? "page" : undefined}
            className={`${TAB_BASE} ${dashboardActive ? TAB_ACTIVE : TAB_IDLE}`}
          >
            Invitations
          </Link>

          {isAdmin && (
            <Link
              href="/admin"
              aria-current={adminActive ? "page" : undefined}
              className={`${TAB_BASE} ${adminActive ? TAB_ACTIVE : TAB_IDLE}`}
            >
              Admin
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
