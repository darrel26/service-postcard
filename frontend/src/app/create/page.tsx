import type { Metadata } from "next";
import { PostcardStudio } from "@/components/studio/PostcardStudio";

export const metadata: Metadata = {
  title: "Create a Postcard — Postcard Studio",
  description:
    "Design a tactile digital postcard invitation with curated presets, wax seals, and zero-signup RSVPs.",
};

export default function CreatePage() {
  return <PostcardStudio />;
}
