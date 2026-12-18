import { ImageResponse } from "next/og";
import { getPostcard } from "@/lib/api";
import { normalizeThemeSnapshot } from "@/lib/themes";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let title = "You've received a postcard";
  let sender = "Postcard Studio";
  let subtitle = "Tap to break the wax seal and read your invitation";
  let bg = "#efe7da";
  let cardBg = "#fcf9f2";
  let textColor = "#2b2119";
  let accentColor = "#a8382b";
  let airMailLabel = "AIR MAIL";
  let correspondenceLabel = "POSTCARD INVITATION";

  try {
    const postcard = await getPostcard(slug);
    if (postcard) {
      const snap = normalizeThemeSnapshot(postcard.theme);
      title = postcard.content.title || title;
      sender = postcard.content.senderName
        ? `From ${postcard.content.senderName}`
        : sender;
      subtitle =
        [postcard.content.eventDate, postcard.content.location]
          .filter(Boolean)
          .join(" · ") || subtitle;
      bg = snap.surface.deskBg;
      cardBg = snap.surface.cardBg;
      textColor = snap.surface.textPrimary;
      accentColor = snap.surface.accentColor;
      airMailLabel = snap.labels.airMail || airMailLabel;
      correspondenceLabel = snap.labels.correspondence || correspondenceLabel;
    }
  } catch {
    // Use fallback stationery styling if API is unreachable
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: bg,
          padding: "56px",
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            backgroundColor: cardBg,
            border: `4px solid ${accentColor}`,
            borderRadius: "24px",
            padding: "52px",
            color: textColor,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: 22,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: accentColor,
            }}
          >
            <span>{correspondenceLabel}</span>
            <span>{airMailLabel}</span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.1 }}>
              {title}
            </div>
            <div style={{ fontSize: 28, opacity: 0.78 }}>{subtitle}</div>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: 26,
              borderTop: `2px solid ${accentColor}`,
              paddingTop: "24px",
            }}
          >
            <span>{sender}</span>
            <span style={{ color: accentColor }}>Open Sealed Envelope →</span>
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
