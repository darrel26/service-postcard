import type { Metadata, Viewport } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { MotionProvider } from "@/components/MotionProvider";
import { ClerkAuthBridge } from "@/components/AppAuthContext";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Postcard Studio — Tactile Digital Invitations & Keepsakes",
  description:
    "Create and send tactile digital postcard invitations with wax-sealed envelopes, 3D flips, and zero-signup RSVPs.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const proxyUrl = process.env.NEXT_PUBLIC_CLERK_PROXY_URL || undefined;

  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        {publishableKey ? (
          <ClerkProvider publishableKey={publishableKey} proxyUrl={proxyUrl}>
            <ClerkAuthBridge>
              <MotionProvider>{children}</MotionProvider>
            </ClerkAuthBridge>
          </ClerkProvider>
        ) : (
          <MotionProvider>{children}</MotionProvider>
        )}
      </body>
    </html>
  );
}
