import { z } from "zod";
import {
  LanguageSchema,
  VerdictLabelSchema,
  type Language,
  type VerdictResponse,
} from "@/types/verdict";

export const SharePayloadSchema = z.object({
  v: VerdictLabelSchema,
  s: z.number().min(0).max(100),
  t: z.string().min(1),
  sum: z.object({
    en: z.string().min(1),
    hi: z.string().min(1),
  }),
  r: z.array(z.string()).max(3),
  a: z.array(z.string()).max(3),
  l: LanguageSchema.optional(),
});

export type SharePayload = z.infer<typeof SharePayloadSchema>;

function toBase64Url(str: string): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(str, "utf8")
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");
  }
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(encoded: string): string {
  const normalized = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(padLen);

  if (typeof Buffer !== "undefined") {
    return Buffer.from(padded, "base64").toString("utf8");
  }
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeSharePayload(
  verdict: VerdictResponse,
  lang: Language = "en",
): string {
  const reasonsFromHighlights = verdict.highlights
    .slice(0, 3)
    .map((h) => h.reason);

  const reasons =
    reasonsFromHighlights.length > 0
      ? reasonsFromHighlights
      : verdict.signals
          .filter((s) => s.severity === "high" || s.severity === "medium")
          .slice(0, 3)
          .map((s) => `${s.name.replace(/_/g, " ")}: ${String(s.value)}`);

  const payload: SharePayload = {
    v: verdict.verdict,
    s: Math.round(verdict.risk_score),
    t: verdict.scam_type,
    sum: verdict.summary,
    r: reasons.slice(0, 3),
    a: verdict.actions.slice(0, 3).map((a) => a.step),
    l: lang,
  };

  return toBase64Url(JSON.stringify(payload));
}

export function decodeSharePayload(encoded: string): SharePayload | null {
  if (!encoded || encoded.length > 8000) return null;
  try {
    const jsonStr = fromBase64Url(encoded);
    const parsed = JSON.parse(jsonStr);
    const result = SharePayloadSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function formatScamTypeTitle(
  scamType: string,
  lang: Language = "en",
): string {
  const labels: Record<string, { en: string; hi: string }> = {
    fake_kyc_sms: { en: "Fake KYC SMS", hi: "फर्जी KYC SMS" },
    upi_collect_refund: { en: "UPI Collect / Refund Fraud", hi: "UPI रिफंड ठगी" },
    digital_arrest: { en: "Digital Arrest Scam", hi: "डिजिटल अरेस्ट ठगी" },
    courier_customs_fraud: { en: "Courier / Customs Fraud", hi: "फर्जी कूरियर / कस्टम" },
    part_time_task_job: { en: "Part-Time Task Job Scam", hi: "पार्ट-टाइम जॉब ठगी" },
    electricity_bill_threat: { en: "Electricity Bill Threat", hi: "बिजली बिल धमकी" },
    lottery_prize_scam: { en: "Lottery / KBC Prize Scam", hi: "लॉटरी / इनाम ठगी" },
    loan_app_harassment: { en: "Fake Loan App / APK", hi: "फर्जी लोन ऐप" },
    fake_customer_care: { en: "Fake Customer Care", hi: "फर्जी कस्टमर केयर" },
    investment_trading_group: { en: "Fake Trading / IPO Group", hi: "फर्जी ट्रेडिंग ग्रुप" },
    none: { en: "Legitimate / No Scam Pattern", hi: "सामान्य संदेश" },
    unknown: { en: "Unclassified Message", hi: "अवर्गीकृत संदेश" },
  };
  const entry = labels[scamType];
  if (entry) return entry[lang];
  return scamType.replace(/_/g, " ");
}
