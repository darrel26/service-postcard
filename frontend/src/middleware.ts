import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const HAS_CLERK = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY
);

const isPartyholderRoute = createRouteMatcher(["/dashboard(.*)"]);
const isManageRoute = createRouteMatcher(["/manage(.*)"]);
const isAdminRoute = createRouteMatcher(["/admin(.*)"]);

function extractRole(sessionClaims: Record<string, unknown> | null | undefined): string {
  if (!sessionClaims) return "partyholder";
  const topRole = sessionClaims.role;
  if (typeof topRole === "string" && topRole.toLowerCase() === "admin") {
    return "admin";
  }
  const pubMeta = sessionClaims.public_metadata as Record<string, unknown> | undefined;
  if (pubMeta && typeof pubMeta.role === "string" && pubMeta.role.toLowerCase() === "admin") {
    return "admin";
  }
  const meta = sessionClaims.metadata as Record<string, unknown> | undefined;
  if (meta && typeof meta.role === "string" && meta.role.toLowerCase() === "admin") {
    return "admin";
  }
  return "partyholder";
}

const middleware = HAS_CLERK
  ? clerkMiddleware(async (auth, req) => {
      if (isAdminRoute(req)) {
        const { userId, sessionClaims, redirectToSignIn } = await auth();
        if (!userId) {
          return redirectToSignIn({ returnBackUrl: req.url });
        }
        if (extractRole(sessionClaims as Record<string, unknown>) !== "admin") {
          return new NextResponse("Forbidden: Admin access required", {
            status: 403,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        }
        return NextResponse.next();
      }

      if (isPartyholderRoute(req)) {
        await auth.protect();
        return NextResponse.next();
      }

      // Allow legacy ?token= links on /manage/[slug] without Clerk sign-in;
      // otherwise require authentication for signed-in partyholder/admin management.
      if (isManageRoute(req) && !req.nextUrl.searchParams.has("token")) {
        await auth.protect();
        return NextResponse.next();
      }

      return NextResponse.next();
    })
  : function keylessMiddleware() {
      return NextResponse.next();
    };

export default middleware;

export const config = {
  matcher: [
    "/((?!_next|__clerk|healthz|readyz|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
