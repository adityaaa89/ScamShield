import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { PRECOMPUTED_SAMPLES } from "../src/data/precomputedSamples";
import { VerdictResponseSchema } from "../src/types/verdict";

function collectSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (entry === "__tests__" || entry === "node_modules") continue;
      files.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry)) {
      files.push(full);
    }
  }
  return files;
}

function auditEnvironmentParity(): {
  ok: boolean;
  referenced: string[];
  documented: string[];
  missingInEnvExample: string[];
} {
  const srcDir = path.resolve(process.cwd(), "src");
  const envExamplePath = path.resolve(process.cwd(), ".env.example");
  const envExampleContent = readFileSync(envExamplePath, "utf8");

  const documented = envExampleContent
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#") && line.includes("="))
    .map((line) => line.split("=")[0].trim());

  const referencedSet = new Set<string>();
  const envRegex = /process\.env\.([A-Z0-9_]+)/g;
  for (const file of collectSourceFiles(srcDir)) {
    const text = readFileSync(file, "utf8");
    let match: RegExpExecArray | null;
    while ((match = envRegex.exec(text)) !== null) {
      referencedSet.add(match[1]);
    }
  }

  const referenced = Array.from(referencedSet).sort();
  const documentedSet = new Set(documented);
  const missingInEnvExample = referenced.filter((v) => !documentedSet.has(v));

  return {
    ok: missingInEnvExample.length === 0,
    referenced,
    documented,
    missingInEnvExample,
  };
}

function validatePrecomputedSamples(): { ok: boolean; errors: string[] } {
  const errors: string[] = [];

  for (const sample of PRECOMPUTED_SAMPLES) {
    const parsed = VerdictResponseSchema.safeParse(sample.verdict);
    if (!parsed.success) {
      errors.push(`${sample.id}: Schema validation failed`);
      continue;
    }

    const v = parsed.data;
    if (v.risk_score < 0 || v.risk_score > 100) {
      errors.push(`${sample.id}: risk_score out of range (${v.risk_score})`);
    }
    if (!v.summary.en.trim() || !v.summary.hi.trim()) {
      errors.push(`${sample.id}: Empty en or hi summary`);
    }
    for (const h of v.highlights) {
      if (!sample.content.includes(h.text)) {
        errors.push(
          `${sample.id}: Highlight "${h.text}" is not an exact substring of content`,
        );
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

function parseCliArgs(argv: string[]): {
  baseUrl: string;
  offlineOnly: boolean;
} {
  let baseUrl = "http://localhost:3000";
  let offlineOnly = false;

  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--url" && argv[i + 1]) {
      baseUrl = argv[i + 1].replace(/\/+$/, "");
      i += 1;
    } else if (argv[i] === "--offline") {
      offlineOnly = true;
    }
  }

  return { baseUrl, offlineOnly };
}

async function probeEndpoint(
  baseUrl: string,
  route: string,
  init?: RequestInit,
): Promise<{ status: number; latencyMs: number; bodyText: string }> {
  const t0 = performance.now();
  const res = await fetch(`${baseUrl}${route}`, {
    ...init,
    signal: AbortSignal.timeout(12_000),
  });
  const bodyText = await res.text();
  const latencyMs = Math.round((performance.now() - t0) * 100) / 100;
  return { status: res.status, latencyMs, bodyText };
}

async function main() {
  const { baseUrl, offlineOnly } = parseCliArgs(process.argv.slice(2));
  let hasFailures = false;

  console.log("=== Scam Shield Pre-Flight Audit ===");

  // 1. Env parity check
  const envAudit = auditEnvironmentParity();
  console.log(
    `[ENV] Referenced in src/: ${envAudit.referenced.join(", ") || "none"}`,
  );
  console.log(
    `[ENV] Missing in .env.example: ${
      envAudit.missingInEnvExample.length > 0
        ? envAudit.missingInEnvExample.join(", ")
        : "none (100% parity)"
    }`,
  );
  if (!envAudit.ok) hasFailures = true;

  // 2. Precomputed sample validation
  const sampleAudit = validatePrecomputedSamples();
  console.log(
    `[SAMPLES] ${PRECOMPUTED_SAMPLES.length} precomputed samples: ${
      sampleAudit.ok ? "ALL VALID" : sampleAudit.errors.join("; ")
    }`,
  );
  if (!sampleAudit.ok) hasFailures = true;

  if (offlineOnly) {
    console.log("[HTTP] Skipped live URL checks (--offline)");
    if (hasFailures) process.exit(1);
    return;
  }

  console.log(`\n[HTTP] Probing target deployment: ${baseUrl}`);

  const pages = ["/", "/analyze", "/recovery", "/playbook", "/learn", "/about"];
  for (const page of pages) {
    const res = await probeEndpoint(baseUrl, page);
    const pass = res.status === 200;
    if (!pass) hasFailures = true;
    console.log(
      `  GET ${page.padEnd(10)} -> HTTP ${res.status} (${res.latencyMs} ms)`,
    );
  }

  // Test precomputed sample payload
  const preSample = PRECOMPUTED_SAMPLES[0];
  const preProbe = await probeEndpoint(baseUrl, "/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: preSample.type,
      content: preSample.content,
      lang: "en",
    }),
  });
  const preValid =
    preProbe.status === 200 &&
    VerdictResponseSchema.safeParse(JSON.parse(preProbe.bodyText)).success;
  if (!preValid) hasFailures = true;
  console.log(
    `  POST /api/analyze (precomputed) -> HTTP ${preProbe.status}, schema=${preValid} (${preProbe.latencyMs} ms)`,
  );

  // Test live cache behavior (two identical requests)
  const uniquePayload = JSON.stringify({
    type: "text",
    content: `Urgent KYC verification required for SBI account! Update at https://sbi-preflight-demo.example.com (${Date.now()})`,
    lang: "en",
  });

  const firstLive = await probeEndpoint(baseUrl, "/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: uniquePayload,
  });
  const firstParsed = VerdictResponseSchema.safeParse(
    JSON.parse(firstLive.bodyText),
  );
  if (firstLive.status !== 200 || !firstParsed.success) hasFailures = true;

  const secondLive = await probeEndpoint(baseUrl, "/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: uniquePayload,
  });
  const secondParsed = VerdictResponseSchema.safeParse(
    JSON.parse(secondLive.bodyText),
  );
  const cacheHit = secondParsed.success && secondParsed.data.meta?.cached === true;
  if (secondLive.status !== 200 || !secondParsed.success) hasFailures = true;

  console.log(
    `  POST /api/analyze (live 1st/2nd) -> HTTP ${firstLive.status}/${secondLive.status}, cached_on_2nd=${cacheHit} (${firstLive.latencyMs} ms / ${secondLive.latencyMs} ms)`,
  );

  // Test unusual payload shape (missing type & lang, extra fields)
  const flexProbe = await probeEndpoint(baseUrl, "/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: "Your electricity will be disconnected tonight 9:30 PM, call +91 9876543210",
      extra_field: "ignored",
    }),
  });
  const flexValid =
    flexProbe.status === 200 &&
    VerdictResponseSchema.safeParse(JSON.parse(flexProbe.bodyText)).success;
  if (!flexValid) hasFailures = true;
  console.log(
    `  POST /api/analyze (flex shape)  -> HTTP ${flexProbe.status}, schema=${flexValid} (${flexProbe.latencyMs} ms)`,
  );

  // Test invalid whitespace payload -> expect HTTP 400
  const badProbe = await probeEndpoint(baseUrl, "/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "text", content: "   " }),
  });
  if (badProbe.status !== 400) hasFailures = true;
  console.log(
    `  POST /api/analyze (whitespace)  -> HTTP ${badProbe.status} (expected 400, ${badProbe.latencyMs} ms)`,
  );

  // Test simulator & recovery endpoints
  const simProbe = await probeEndpoint(baseUrl, "/api/scenarios?level=easy");
  if (simProbe.status !== 200) hasFailures = true;
  console.log(
    `  GET /api/scenarios              -> HTTP ${simProbe.status} (${simProbe.latencyMs} ms)`,
  );

  const recProbe = await probeEndpoint(baseUrl, "/api/recovery-summary", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ incidents: ["paid_upi_bank"], amount: "5000" }),
  });
  if (recProbe.status !== 200) hasFailures = true;
  console.log(
    `  POST /api/recovery-summary      -> HTTP ${recProbe.status} (${recProbe.latencyMs} ms)`,
  );

  if (hasFailures) {
    console.error("\nPre-flight check FAILED. Review errors above.");
    process.exit(1);
  }
  console.log("\nAll pre-flight checks PASSED.");
}

main().catch((err) => {
  console.error("Pre-flight script error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
