import { ImageResponse } from "next/og";

export const alt = "Scam Shield — Shared Safety Verdict";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#0f172a",
          color: "#f8fafc",
          padding: "64px",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "16px",
            }}
          >
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "14px",
                backgroundColor: "#10b981",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "30px",
                fontWeight: 800,
                color: "#0f172a",
              }}
            >
              S
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: "32px", fontWeight: 800 }}>
                Scam Shield
              </span>
              <span style={{ fontSize: "18px", color: "#94a3b8" }}>
                Detect • Explain • Act
              </span>
            </div>
          </div>

          <div
            style={{
              backgroundColor: "#dc2626",
              color: "#ffffff",
              padding: "12px 28px",
              borderRadius: "999px",
              fontSize: "24px",
              fontWeight: 800,
            }}
          >
            SCAM SAFETY CHECK
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "52px",
              fontWeight: 800,
              lineHeight: 1.15,
              color: "#ffffff",
            }}
          >
            Shared Scam Verdict &amp; Safety Advice
          </div>
          <div
            style={{
              fontSize: "28px",
              lineHeight: 1.4,
              color: "#cbd5e1",
            }}
          >
            Tap to view the plain-language explanation, red flags, and 1930
            recovery steps — or check your own SMS, link, or screenshot.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid #334155",
            paddingTop: "28px",
            fontSize: "22px",
            color: "#94a3b8",
          }}
        >
          <span>Zero data stored • OTPs &amp; cards masked</span>
          <span style={{ color: "#34d399", fontWeight: 700 }}>
            Helpline: 1930 • cybercrime.gov.in
          </span>
        </div>
      </div>
    ),
    {
      ...size,
    },
  );
}
