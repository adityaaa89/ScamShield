import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { PRECOMPUTED_SAMPLES } from "../../../../data/precomputedSamples";
import { VerdictResponseSchema } from "../../../../types/verdict";
import { POST } from "../route";

function makeAnalyzeRequest(
  body: unknown,
  ip: string = "10.0.0.1",
): NextRequest {
  const payload = typeof body === "string" ? body : JSON.stringify(body);
  return new NextRequest("http://localhost:3000/api/analyze", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip,
    },
    body: payload,
  });
}

test("POST /api/analyze returns precomputed fast-path response with zero API usage", async () => {
  const sample = PRECOMPUTED_SAMPLES[0];
  const res = await POST(
    makeAnalyzeRequest(
      { type: sample.type, content: sample.content, lang: "en" },
      "10.10.1.1",
    ),
  );

  assert.equal(res.status, 200);
  const json = await res.json();
  const parsed = VerdictResponseSchema.parse(json);
  assert.equal(parsed.meta?.engine, "precomputed");
  assert.equal(parsed.verdict, "scam");
  assert.equal(parsed.scam_type, "fake_kyc_sms");
});

test("POST /api/analyze analyzes text scam, caches by SHA-256 hash, and enforces substring integrity", async () => {
  const content =
    "URGENT: Your HDFC Bank account is suspended today! Update PAN KYC immediately at https://hdfc-kyc-check.invalid/login or call +91 9811223344. OTP 492011.";

  const firstRes = await POST(
    makeAnalyzeRequest({ type: "text", content, lang: "hi" }, "10.10.1.2"),
  );
  assert.equal(firstRes.status, 200);
  const firstJson = VerdictResponseSchema.parse(await firstRes.json());
  assert.equal(firstJson.verdict, "scam");
  assert.ok(firstJson.risk_score >= 70);
  assert.equal(firstJson.meta?.cached, false);

  for (const h of firstJson.highlights) {
    assert.ok(
      content.includes(h.text),
      `Highlight "${h.text}" must be an exact substring of input`,
    );
  }

  // Second request with identical content (different masked OTP) should hit cache
  const secondContent =
    "URGENT: Your HDFC Bank account is suspended today! Update PAN KYC immediately at https://hdfc-kyc-check.invalid/login or call +91 9999888877. OTP 111222.";
  const secondRes = await POST(
    makeAnalyzeRequest(
      { type: "text", content: secondContent, lang: "en" },
      "10.10.1.3",
    ),
  );
  assert.equal(secondRes.status, 200);
  const secondJson = VerdictResponseSchema.parse(await secondRes.json());
  assert.equal(secondJson.meta?.cached, true);
});

test("POST /api/analyze detects spoofed URL input and safe transactional SMS", async () => {
  const urlRes = await POST(
    makeAnalyzeRequest(
      { type: "url", content: "https://sb1-yono-verify.xyz/login" },
      "10.10.1.4",
    ),
  );
  assert.equal(urlRes.status, 200);
  const urlJson = VerdictResponseSchema.parse(await urlRes.json());
  assert.ok(urlJson.risk_score >= 60);
  assert.ok(urlJson.signals.some((s) => s.name === "brand_spoofing"));

  const safeRes = await POST(
    makeAnalyzeRequest(
      {
        type: "text",
        content:
          "INR 2,400.00 debited from A/c XX9012 on 06-12-26 via UPI Ref 556677889900. Avl Bal: Rs.15,200.00. Visit https://www.icicibank.com for help.",
      },
      "10.10.1.5",
    ),
  );
  assert.equal(safeRes.status, 200);
  const safeJson = VerdictResponseSchema.parse(await safeRes.json());
  assert.equal(safeJson.verdict, "likely_safe");
  assert.ok(safeJson.risk_score < 25);
});

test("POST /api/analyze returns HTTP 400 on malformed JSON, invalid payload, oversized text, and invalid image", async () => {
  const malformedRes = await POST(
    makeAnalyzeRequest("{not valid json", "10.10.1.6"),
  );
  assert.equal(malformedRes.status, 400);

  const badTypeRes = await POST(
    makeAnalyzeRequest({ type: "voice", content: "hello" }, "10.10.1.6"),
  );
  assert.equal(badTypeRes.status, 400);

  const emptyContentRes = await POST(
    makeAnalyzeRequest({ type: "text", content: "   " }, "10.10.1.6"),
  );
  assert.equal(emptyContentRes.status, 400);

  const tooLongRes = await POST(
    makeAnalyzeRequest(
      { type: "text", content: "a".repeat(4001) },
      "10.10.1.6",
    ),
  );
  assert.equal(tooLongRes.status, 400);

  const badImageRes = await POST(
    makeAnalyzeRequest(
      { type: "image", content: "not-valid-base64" },
      "10.10.1.6",
    ),
  );
  assert.equal(badImageRes.status, 400);
});

test("POST /api/analyze enforces 30 req/min per-IP rate limit with HTTP 429", async () => {
  const testIp = "10.99.99.99";
  const sample = PRECOMPUTED_SAMPLES[0];

  for (let i = 0; i < 30; i += 1) {
    const res = await POST(
      makeAnalyzeRequest(
        { type: sample.type, content: sample.content },
        testIp,
      ),
    );
    assert.equal(res.status, 200, `Request ${i + 1} should succeed`);
  }

  const blockedRes = await POST(
    makeAnalyzeRequest(
      { type: sample.type, content: sample.content },
      testIp,
    ),
  );
  assert.equal(blockedRes.status, 429);
  const blockedJson = (await blockedRes.json()) as {
    error: string;
    retry_after: number;
  };
  assert.equal(blockedJson.error, "Rate limit exceeded");
  assert.equal(blockedJson.retry_after, 60);
});

test("PRECOMPUTED_SAMPLES strictly satisfy VerdictResponseSchema, bilingual summaries, substring integrity, and tactic counts", () => {
  for (const sample of PRECOMPUTED_SAMPLES) {
    const parsed = VerdictResponseSchema.parse(sample.verdict);
    assert.ok(parsed.risk_score >= 0 && parsed.risk_score <= 100);
    assert.ok(parsed.summary.en.trim().length > 0);
    assert.ok(parsed.summary.hi.trim().length > 0);

    const expectedCounts = new Map<string, number>();
    for (const h of parsed.highlights) {
      assert.ok(
        sample.content.includes(h.text),
        `${sample.id}: highlight "${h.text}" must exist in content`,
      );
      expectedCounts.set(h.tactic, (expectedCounts.get(h.tactic) ?? 0) + 1);
    }

    for (const t of parsed.tactics) {
      assert.equal(
        t.count,
        expectedCounts.get(t.name) ?? 0,
        `${sample.id}: tactic count mismatch for ${t.name}`,
      );
    }
  }
});

test("POST /api/analyze handles missing optional fields, extra fields, unusual shapes, and whitespace safely", async () => {
  const missingTypeRes = await POST(
    makeAnalyzeRequest(
      {
        content: "https://hdfc-kyc-demo.xyz/login",
        unknownField: { nested: true },
      },
      "10.10.2.1",
    ),
  );
  assert.equal(missingTypeRes.status, 200);
  const missingTypeJson = VerdictResponseSchema.parse(await missingTypeRes.json());
  assert.ok(missingTypeJson.risk_score >= 60);

  const messageAliasRes = await POST(
    makeAnalyzeRequest(
      {
        message:
          "Dear consumer, your electricity power will be disconnected tonight at 9:30 PM. Call +91 9876543210.",
        extra: "ignored",
      },
      "10.10.2.2",
    ),
  );
  assert.equal(messageAliasRes.status, 200);
  const messageAliasJson = VerdictResponseSchema.parse(
    await messageAliasRes.json(),
  );
  assert.equal(messageAliasJson.verdict, "scam");

  const urlAliasRes = await POST(
    makeAnalyzeRequest({ url: "https://sbi-kyc-demo.top/verify" }, "10.10.2.3"),
  );
  assert.equal(urlAliasRes.status, 200);
  VerdictResponseSchema.parse(await urlAliasRes.json());

  const arrayBodyRes = await POST(makeAnalyzeRequest(["bad"], "10.10.2.4"));
  assert.equal(arrayBodyRes.status, 400);
  const arrayBodyText = await arrayBodyRes.text();
  assert.ok(!arrayBodyText.includes("at "));
});

test("POST /api/analyze falls back cleanly when RDAP, Safe Browsing, Gemini, and Groq all fail", async () => {
  const originalFetch = globalThis.fetch;
  const originalGemini = process.env.GEMINI_API_KEY;
  const originalGroq = process.env.GROQ_API_KEY;
  const originalSb = process.env.SAFE_BROWSING_KEY;

  process.env.GEMINI_API_KEY = "invalid-gemini-key";
  process.env.GROQ_API_KEY = "invalid-groq-key";
  process.env.SAFE_BROWSING_KEY = "invalid-sb-key";

  globalThis.fetch = (async () => {
    throw new Error("Simulated external network timeout");
  }) as typeof fetch;

  try {
    const res = await POST(
      makeAnalyzeRequest(
        {
          type: "text",
          content:
            "URGENT: Your Axis Bank account will be blocked today. Update KYC at https://axis-kyc-timeout.xyz immediately.",
        },
        "10.10.2.5",
      ),
    );
    assert.equal(res.status, 200);
    const json = VerdictResponseSchema.parse(await res.json());
    assert.equal(json.meta?.engine, "rules_fallback");
    assert.equal(json.confidence, "low");
    assert.equal(json.verdict, "scam");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalGemini;
    if (originalGroq === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = originalGroq;
    if (originalSb === undefined) delete process.env.SAFE_BROWSING_KEY;
    else process.env.SAFE_BROWSING_KEY = originalSb;
  }
});
