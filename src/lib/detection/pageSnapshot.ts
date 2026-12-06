import type { PageSnapshotMeta } from "../../types/verdict";
import { isSafePublicHttpUrl } from "./urlAnalyzer";

const SNAPSHOT_TIMEOUT_MS = 2500;

interface MicrolinkResponse {
  status?: string;
  data?: {
    title?: string;
    screenshot?: {
      url?: string;
    };
  };
}

/**
 * Captures a remote screenshot preview of a public HTTP/HTTPS webpage via
 * Microlink's free API so users can inspect suspicious pages without visiting them.
 * Fails gracefully to undefined on timeouts, private hosts, or API limits.
 */
export async function capturePageSnapshot(
  targetUrl: string,
): Promise<PageSnapshotMeta | undefined> {
  if (process.env.DISABLE_PAGE_SNAPSHOT === "true") return undefined;
  if (!isSafePublicHttpUrl(targetUrl)) return undefined;
  if (targetUrl.toLowerCase().includes(".apk")) return undefined;

  try {
    const endpoint = `https://api.microlink.io/?url=${encodeURIComponent(
      targetUrl,
    )}&screenshot=true&meta=true`;

    const res = await fetch(endpoint, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(SNAPSHOT_TIMEOUT_MS),
    });

    if (!res.ok) return undefined;
    const json = (await res.json()) as MicrolinkResponse;
    const imageUrl = json.data?.screenshot?.url;
    if (
      json.status !== "success" ||
      typeof imageUrl !== "string" ||
      !imageUrl.startsWith("https://")
    ) {
      return undefined;
    }

    return {
      target_url: targetUrl,
      image_url: imageUrl,
      title:
        typeof json.data?.title === "string" && json.data.title.trim()
          ? json.data.title.trim().slice(0, 140)
          : undefined,
    };
  } catch {
    return undefined;
  }
}
