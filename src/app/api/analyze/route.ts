import { NextRequest, NextResponse } from "next/server";
import { findPrecomputedSample } from "@/data/precomputedSamples";
import {
  checkRateLimit,
  getCachedVerdict,
  setCachedVerdict,
} from "@/lib/cache/redis";
import { hashContent, maskSensitiveData } from "@/lib/detection/masker";
import { evaluateRules, type RuleEngineResult } from "@/lib/detection/ruleEngine";
import { capturePageSnapshot } from "@/lib/detection/pageSnapshot";
import { analyzeUrls } from "@/lib/detection/urlAnalyzer";
import {
  buildRulesFallbackVerdict,
  parseBase64Image,
  reasonVerdict,
} from "@/lib/llm/reasoner";
import {
  AnalyzeRequestSchema,
  VerdictResponseSchema,
  type InputType,
} from "@/types/verdict";

export const maxDuration = 60;

const MAX_TEXT_LENGTH = 4000;

function extractClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

function inferInputType(content: string, preferredHint?: string): InputType {
  const trimmed = content.trim();
  if (preferredHint === "url") return "url";
  if (/^data:image\//i.test(trimmed)) return "image";
  if (/^(?:https?|hxxps?):\/\/\S+$/i.test(trimmed)) return "url";
  if (/^from:\s+/im.test(trimmed) && /\S+@\S+\.\S+/.test(trimmed)) return "email";
  return "text";
}

/**
 * Normalizes standard { type, content, lang } payloads as well as
 * edge-case shapes (missing optional type/lang, extra unknown fields,
 * or { text } / { message } / { url } aliases).
 */
function normalizeRawAnalyzeBody(rawBody: unknown): unknown {
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return rawBody;
  }

  const record = rawBody as Record<string, unknown>;
  const contentCandidate =
    typeof record.content === "string"
      ? record.content
      : typeof record.text === "string"
        ? record.text
        : typeof record.message === "string"
          ? record.message
          : typeof record.url === "string"
            ? record.url
            : record.content;

  const rawType = record.type;
  const resolvedType =
    rawType === undefined || rawType === null
      ? typeof contentCandidate === "string"
        ? inferInputType(
            contentCandidate,
            typeof record.url === "string" && !record.text && !record.message
              ? "url"
              : undefined,
          )
        : rawType
      : rawType;

  const resolvedLang =
    record.lang === null || record.lang === "" ? undefined : record.lang;

  return {
    type: resolvedType,
    content: contentCandidate,
    lang: resolvedLang,
  };
}

export async function POST(request: NextRequest) {
  const startedAt = Date.now();

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body" },
      { status: 400 },
    );
  }

  const normalizedBody = normalizeRawAnalyzeBody(rawBody);
  const parsedInput = AnalyzeRequestSchema.safeParse(normalizedBody);
  if (!parsedInput.success) {
    return NextResponse.json(
      {
        error: "Invalid request payload",
      },
      { status: 400 },
    );
  }

  const { type, content } = parsedInput.data;
  const lang = parsedInput.data.lang ?? "en";

  if (type !== "image" && content.length > MAX_TEXT_LENGTH) {
    return NextResponse.json(
      {
        error: `Content exceeds maximum length of ${MAX_TEXT_LENGTH} characters`,
      },
      { status: 400 },
    );
  }

  const parsedImage = type === "image" ? parseBase64Image(content) : undefined;
  if (type === "image" && !parsedImage) {
    return NextResponse.json(
      { error: "Invalid image payload or exceeds 4 MB limit" },
      { status: 400 },
    );
  }

  const clientIp = extractClientIp(request);

  // 1. Per-IP rate limit (30 req/min)
  const ipRate = await checkRateLimit(clientIp, {
    countIp: true,
    countDaily: false,
  });
  if (!ipRate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded", retry_after: ipRate.retryAfter },
      { status: 429 },
    );
  }

  // 2. Pre-computed fast path (zero API quota)
  if (type !== "image") {
    const precomputed = findPrecomputedSample(type, content);
    if (precomputed) {
      return NextResponse.json(
        VerdictResponseSchema.parse({
          ...precomputed,
          meta: {
            cached: false,
            latency_ms: Math.max(1, Date.now() - startedAt),
            engine: "precomputed",
          },
        }),
        { status: 200 },
      );
    }
  }

  // 3. Mask sensitive PII before hashing, caching, or LLM calls
  const maskedResult =
    type === "image"
      ? { masked: "[IMAGE_PAYLOAD]", redactedCount: 0 }
      : maskSensitiveData(content);

  const cacheHash =
    type === "image" && parsedImage
      ? hashContent("image", parsedImage.base64Data)
      : hashContent(type, maskedResult.masked);

  // 4. 24h Redis / in-memory verdict cache check
  const cachedVerdict = await getCachedVerdict(cacheHash);
  if (cachedVerdict) {
    return NextResponse.json(
      VerdictResponseSchema.parse({
        ...cachedVerdict,
        meta: {
          cached: true,
          latency_ms: Math.max(1, Date.now() - startedAt),
          engine: cachedVerdict.meta?.engine ?? "hybrid",
        },
      }),
      { status: 200 },
    );
  }

  // 5. Global daily cap before invoking external checks / LLM
  const dailyRate = await checkRateLimit(clientIp, {
    countIp: false,
    countDaily: true,
  });
  if (!dailyRate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded", retry_after: dailyRate.retryAfter },
      { status: 429 },
    );
  }

  // 6. Deterministic checks + LLM reasoning with guaranteed fallback
  let ruleResult: RuleEngineResult = {
    baseScore: 0,
    matchedScamType: "unknown",
    signals: [],
    candidateHighlights: [],
    tactics: [],
  };

  try {
    let redirectChain: string[] | undefined;
    let snapshotTargetUrl: string | undefined;

    if (type !== "image") {
      const urlAnalysis = await analyzeUrls(maskedResult.masked);
      ruleResult = evaluateRules(content, urlAnalysis, type);

      const primaryUrl = urlAnalysis.urls[0];
      if (primaryUrl) {
        if (primaryUrl.redirectChain.length > 1) {
          redirectChain = primaryUrl.redirectChain;
        }
        if (
          type === "url" ||
          (!primaryUrl.isOfficialDomain && !primaryUrl.isApkLink)
        ) {
          snapshotTargetUrl = primaryUrl.finalUrl;
        }
      }
    }

    const [verdict, pageSnapshot] = await Promise.all([
      reasonVerdict(
        {
          type,
          originalContent: content,
          maskedContent: maskedResult.masked,
          lang,
          ruleResult,
          parsedImage: parsedImage ?? undefined,
        },
        startedAt,
      ),
      snapshotTargetUrl
        ? capturePageSnapshot(snapshotTargetUrl)
        : Promise.resolve(undefined),
    ]);

    const enrichedVerdict = {
      ...verdict,
      meta: verdict.meta
        ? {
            ...verdict.meta,
            ...(redirectChain ? { redirect_chain: redirectChain } : {}),
            ...(pageSnapshot ? { page_snapshot: pageSnapshot } : {}),
          }
        : undefined,
    };

    const validated = VerdictResponseSchema.parse(enrichedVerdict);
    // Never cache temporary image Vision fallback failures
    if (validated.meta?.engine === "hybrid" || type !== "image") {
      await setCachedVerdict(cacheHash, validated);
    }

    return NextResponse.json(validated, { status: 200 });
  } catch {
    const safeFallback = buildRulesFallbackVerdict(
      {
        type,
        originalContent: content,
        maskedContent: maskedResult.masked,
        lang,
        ruleResult,
        parsedImage: parsedImage ?? undefined,
      },
      startedAt,
    );
    return NextResponse.json(safeFallback, { status: 200 });
  }
}
