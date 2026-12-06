import { Suspense } from "react";
import type { Metadata } from "next";
import { SharedVerdictCard } from "@/components/share/SharedVerdictCard";
import { decodeSharePayload, formatScamTypeTitle } from "@/lib/share";

interface SharedPageProps {
  searchParams: Promise<{ d?: string }>;
}

export async function generateMetadata({
  searchParams,
}: SharedPageProps): Promise<Metadata> {
  const { d } = await searchParams;
  const payload = d ? decodeSharePayload(d) : null;

  if (!payload) {
    return {
      title: "Shared Verdict — Scam Shield",
      description:
        "View a Scam Shield safety check or check your own suspicious SMS, link, or screenshot.",
    };
  }

  const label =
    payload.v === "scam"
      ? "SCAM ALERT"
      : payload.v === "suspicious"
        ? "SUSPICIOUS"
        : payload.v === "likely_safe"
          ? "LIKELY SAFE"
          : "CANNOT VERIFY";

  const scamTitle = formatScamTypeTitle(payload.t, "en");

  return {
    title: `Scam Shield: ${label} (${payload.s}/100) — ${scamTitle}`,
    description: payload.sum.en,
    openGraph: {
      title: `Scam Shield: ${label} (${payload.s}/100) — ${scamTitle}`,
      description: payload.sum.en,
    },
  };
}

async function SharedVerdictContent({ searchParams }: SharedPageProps) {
  const { d } = await searchParams;
  const payload = d ? decodeSharePayload(d) : null;
  return <SharedVerdictCard payload={payload} />;
}

export default function SharedVerdictPage(props: SharedPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-xl px-4 py-12 text-center text-sm text-slate-500">
          Loading shared verdict...
        </div>
      }
    >
      <SharedVerdictContent searchParams={props.searchParams} />
    </Suspense>
  );
}
