import type { Metadata } from "next";
import { HostManageClient } from "@/components/manage/HostManageClient";

export const metadata: Metadata = {
  title: "Host Management — Postcard Studio",
  description: "Private response summary and guest notes for your postcard.",
  robots: { index: false, follow: false },
};

export default async function HostManagePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { slug } = await params;
  const { token } = await searchParams;
  return <HostManageClient slug={slug} token={token || ""} />;
}
