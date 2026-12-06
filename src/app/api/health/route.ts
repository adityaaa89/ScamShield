import { NextResponse } from "next/server";

function isConfiguredSecret(val: string | undefined): boolean {
  const trimmed = val?.trim();
  if (!trimmed) return false;
  return !/^your_/i.test(trimmed);
}

function isConfiguredHttpsUrl(val: string | undefined): boolean {
  const trimmed = val?.trim();
  if (!trimmed || /^your_/i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export async function GET() {
  const gemini = isConfiguredSecret(process.env.GEMINI_API_KEY);
  const groq = isConfiguredSecret(process.env.GROQ_API_KEY);
  const safeBrowsing = isConfiguredSecret(process.env.SAFE_BROWSING_KEY);
  const redis =
    isConfiguredHttpsUrl(process.env.UPSTASH_REDIS_REST_URL) &&
    isConfiguredSecret(process.env.UPSTASH_REDIS_REST_TOKEN);

  return NextResponse.json({
    ok: true,
    ai_enabled: gemini || groq,
    services: {
      gemini,
      groq,
      safe_browsing: safeBrowsing,
      upstash_redis: redis,
    },
  });
}
