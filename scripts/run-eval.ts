import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { POST } from "../src/app/api/analyze/route";
import { VerdictResponseSchema, type InputType, type VerdictResponse } from "../src/types/verdict";

interface EvalCase {
  id: string;
  category: "scam" | "legitimate" | "tricky";
  scam_type: string;
  type: InputType;
  expected_is_scam: boolean;
  content: string;
}

interface CaseResult {
  id: string;
  category: string;
  expected_is_scam: boolean;
  predicted_is_scam: boolean;
  verdict: string;
  risk_score: number;
  matched_scam_type: string;
  expected_scam_type: string;
  schema_valid: boolean;
  highlights_total: number;
  highlights_valid: number;
  latency_ms: number;
  correct: boolean;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
  );
  return sorted[idx];
}

async function main() {
  const datasetPath = path.resolve(process.cwd(), "eval", "dataset.json");
  const resultsPath = path.resolve(process.cwd(), "eval", "results.json");
  const dataset = JSON.parse(readFileSync(datasetPath, "utf8")) as EvalCase[];

  const caseResults: CaseResult[] = [];

  for (let i = 0; i < dataset.length; i += 1) {
    const item = dataset[i];
    // Use distinct synthetic IP per eval case so 50 cases don't hit the 30/min per-IP rate limit
    const syntheticIp = `198.51.100.${i + 1}`;

    const req = new NextRequest("http://localhost:3000/api/analyze", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": syntheticIp,
      },
      body: JSON.stringify({
        type: item.type,
        content: item.content,
        lang: "en",
      }),
    });

    const t0 = performance.now();
    const res = await POST(req);
    const elapsedMs = Math.round((performance.now() - t0) * 100) / 100;

    if (res.status !== 200) {
      throw new Error(`Case ${item.id} returned HTTP ${res.status}`);
    }

    const rawJson = await res.json();
    const parsed = VerdictResponseSchema.safeParse(rawJson);
    const schemaValid = parsed.success;
    const verdictObj: VerdictResponse = parsed.success
      ? parsed.data
      : (rawJson as VerdictResponse);

    const highlightsTotal = verdictObj.highlights.length;
    const highlightsValid = verdictObj.highlights.filter((h) =>
      item.content.includes(h.text),
    ).length;

    const predictedIsScam =
      verdictObj.verdict === "scam" || verdictObj.verdict === "suspicious";

    caseResults.push({
      id: item.id,
      category: item.category,
      expected_is_scam: item.expected_is_scam,
      predicted_is_scam: predictedIsScam,
      verdict: verdictObj.verdict,
      risk_score: verdictObj.risk_score,
      matched_scam_type: verdictObj.scam_type,
      expected_scam_type: item.scam_type,
      schema_valid: schemaValid,
      highlights_total: highlightsTotal,
      highlights_valid: highlightsValid,
      latency_ms: elapsedMs,
      correct: predictedIsScam === item.expected_is_scam,
    });
  }

  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  for (const r of caseResults) {
    if (r.expected_is_scam && r.predicted_is_scam) tp += 1;
    else if (!r.expected_is_scam && r.predicted_is_scam) fp += 1;
    else if (!r.expected_is_scam && !r.predicted_is_scam) tn += 1;
    else fn += 1;
  }

  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 =
    precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const accuracy = (tp + tn) / caseResults.length;
  const falsePositiveRate = fp + tn > 0 ? fp / (fp + tn) : 0;

  const schemaPassCount = caseResults.filter((r) => r.schema_valid).length;
  const totalHighlights = caseResults.reduce((acc, r) => acc + r.highlights_total, 0);
  const validHighlights = caseResults.reduce((acc, r) => acc + r.highlights_valid, 0);

  const latencies = caseResults.map((r) => r.latency_ms).sort((a, b) => a - b);
  const p50 = percentile(latencies, 50);
  const p95 = percentile(latencies, 95);
  const mean =
    Math.round(
      (latencies.reduce((acc, v) => acc + v, 0) / latencies.length) * 100,
    ) / 100;

  const failures = caseResults.filter((r) => !r.correct);

  const report = {
    generated_at: new Date().toISOString(),
    total_cases: caseResults.length,
    confusion_matrix: { tp, fp, tn, fn },
    metrics: {
      accuracy_pct: Math.round(accuracy * 10000) / 100,
      precision_pct: Math.round(precision * 10000) / 100,
      recall_pct: Math.round(recall * 10000) / 100,
      f1_score_pct: Math.round(f1 * 10000) / 100,
      false_positive_rate_pct: Math.round(falsePositiveRate * 10000) / 100,
      schema_compliance_pct:
        Math.round((schemaPassCount / caseResults.length) * 10000) / 100,
      highlight_substring_validity_pct:
        totalHighlights > 0
          ? Math.round((validHighlights / totalHighlights) * 10000) / 100
          : 100,
    },
    latency_ms: {
      p50,
      p95,
      mean,
    },
    failures,
    cases: caseResults,
  };

  writeFileSync(resultsPath, JSON.stringify(report, null, 2), "utf8");

  console.log("\n### Scam Shield 50-Case Evaluation Summary\n");
  console.log("| Metric | Result |");
  console.log("| --- | --- |");
  console.log(`| Total Cases | ${report.total_cases} (35 scams, 15 legitimate) |`);
  console.log(`| Accuracy | ${report.metrics.accuracy_pct}% (${tp + tn}/${report.total_cases}) |`);
  console.log(`| Precision | ${report.metrics.precision_pct}% |`);
  console.log(`| Recall | ${report.metrics.recall_pct}% |`);
  console.log(`| F1-Score | ${report.metrics.f1_score_pct}% |`);
  console.log(`| False Positive Rate | ${report.metrics.false_positive_rate_pct}% (${fp}/${fp + tn}) |`);
  console.log(`| JSON Schema Compliance | ${report.metrics.schema_compliance_pct}% (${schemaPassCount}/${report.total_cases}) |`);
  console.log(`| Highlight Substring Validity | ${report.metrics.highlight_substring_validity_pct}% (${validHighlights}/${totalHighlights}) |`);
  console.log(`| Latency p50 / p95 | ${p50} ms / ${p95} ms |`);

  if (failures.length > 0) {
    console.log("\nFailures:", JSON.stringify(failures, null, 2));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
