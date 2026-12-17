import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPostcard } from "@/lib/api";
import { PostcardRevealClient } from "@/components/reveal/PostcardRevealClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const postcard = await getPostcard(slug);
    if (!postcard) {
      return {
        title: "Postcard Not Found — Postcard Studio",
        description: "This digital postcard could not be found.",
      };
    }

    const sender = postcard.content.senderName
      ? ` from ${postcard.content.senderName}`
      : "";
    const title = `${postcard.content.title}${sender}`;
    const description =
      postcard.content.message.slice(0, 160) ||
      "You have received a tactile digital postcard invitation.";

    return {
      title,
      description,
      openGraph: {
        title,
        description,
        type: "website",
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
      },
    };
  } catch {
    return {
      title: "Digital Postcard Invitation — Postcard Studio",
      description: "Open your sealed digital postcard invitation.",
    };
  }
}

export default async function PostcardRevealPage({ params }: PageProps) {
  const { slug } = await params;
  const postcard = await getPostcard(slug);
  if (!postcard) {
    notFound();
  }
  return <PostcardRevealClient postcard={postcard} />;
}
