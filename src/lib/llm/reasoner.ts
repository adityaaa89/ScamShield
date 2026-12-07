import { Type, type Schema } from "@google/genai";
import playbookData from "../../data/playbook.json";
import {
  VerdictResponseSchema,
  type InputType,
  type Language,
  type TacticName,
  type VerdictHighlight,
  type VerdictLabel,
  type VerdictResponse,
  type VerdictSignal,
  type VerdictTacticCount,
} from "../../types/verdict";
import { maskSensitiveData } from "../detection/masker";
import { evaluateRules, type PlaybookEntry, type RuleEngineResult } from "../detection/ruleEngine";
import { analyzeUrls } from "../detection/urlAnalyzer";

const PLAYBOOK = playbookData as PlaybookEntry[];

const GEMINI_PRIMARY_MODEL = "gemini-2.5-flash";
const GEMINI_WAVE2_MODELS = [
  "gemini-2.5-flash",
  "gemini-3.6-flash",
  "gemini-3.1-flash-lite",
];
const GEMINI_WAVE3_MODELS = ["gemini-3.5-flash", "gemini-3.8-flash"];
const GROQ_TEXT_MODELS = [
  "openai/gpt-oss-20b",
  "qwen/qwen3.8-27b",
  "llama-3.3-70b-versatile",
];
const TEXT_TIMEOUT_MS = 8000;
const VISION_PRIMARY_TIMEOUT_MS = 22000;
const VISION_BACKUP_TIMEOUT_MS = 15000;

export interface ParsedImageInput {
  mimeType: string;
  base64Data: string;
  byteLength: number;
}

export interface ReasonerInput {
  type: InputType;
  originalContent: string;
  maskedContent: string;
  lang: Language;
  ruleResult: RuleEngineResult;
  parsedImage?: ParsedImageInput;
}

interface RawLlmOutput {
  verdict?: VerdictLabel;
  risk_score?: number;
  confidence?: "high" | "medium" | "low";
  scam_type?: string;
  summary?: { en?: string; hi?: string };
  highlights?: Array<{ text?: string; reason?: string; tactic?: TacticName }>;
  signals?: VerdictSignal[];
  tactics?: VerdictTacticCount[];
  actions?: Array<{ step?: string; priority?: number }>;
  recovery_prompt?: boolean;
  extracted_text?: string;
}

const GEMINI_VERDICT_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    verdict: {
      type: Type.STRING,
      enum: ["scam", "suspicious", "likely_safe", "cannot_verify"],
    },
    risk_score: { type: Type.NUMBER },
    confidence: {
      type: Type.STRING,
      enum: ["high", "medium", "low"],
    },
    scam_type: { type: Type.STRING },
    extracted_text: {
      type: Type.STRING,
      description:
        "For image inputs only: verbatim OCR transcription of visible text in the screenshot.",
    },
    summary: {
      type: Type.OBJECT,
      properties: {
        en: { type: Type.STRING },
        hi: { type: Type.STRING },
      },
      required: ["en", "hi"],
    },
    highlights: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          text: { type: Type.STRING },
          reason: { type: Type.STRING },
          tactic: {
            type: Type.STRING,
            enum: [
              "urgency",
              "authority",
              "fear",
              "reward",
              "scarcity",
              "isolation",
            ],
          },
        },
        required: ["text", "reason", "tactic"],
      },
    },
    actions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          step: { type: Type.STRING },
          priority: { type: Type.INTEGER },
        },
        required: ["step", "priority"],
      },
    },
    recovery_prompt: { type: Type.BOOLEAN },
  },
  required: [
    "verdict",
    "risk_score",
    "confidence",
    "scam_type",
    "summary",
    "highlights",
    "actions",
    "recovery_prompt",
  ],
};

export function parseBase64Image(content: string): ParsedImageInput | null {
  const trimmed = content.trim();
  let mimeType = "image/png";
  let base64Data = trimmed;

  const dataUrlMatch = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i.exec(
    trimmed,
  );
  if (dataUrlMatch) {
    mimeType =
      dataUrlMatch[1].toLowerCase() === "image/jpg"
        ? "image/jpeg"
        : dataUrlMatch[1].toLowerCase();
    base64Data = dataUrlMatch[2].replace(/\s+/g, "");
  } else if (/^data:/i.test(trimmed)) {
    return null;
  } else {
    base64Data = trimmed.replace(/\s+/g, "");
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64Data) || base64Data.length < 32) {
      return null;
    }
  }

  const buffer = Buffer.from(base64Data, "base64");
  if (buffer.byteLength === 0 || buffer.byteLength > 4 * 1024 * 1024) {
    return null;
  }

  return { mimeType, base64Data, byteLength: buffer.byteLength };
}

function findPlaybookEntry(scamType: string): PlaybookEntry | undefined {
  return PLAYBOOK.find((p) => p.id === scamType);
}

function buildSystemPrompt(): string {
  return [
    "You are Scam Shield, an India-focused scam detection analyst.",
    "Analyze the user's message, URL, email, or screenshot alongside the deterministic signals and Indian scam playbook context.",
    "STRICT RULES:",
    "1. Explain risk clearly in plain English (summary.en) and natural Hindi (summary.hi).",
    "2. Every highlight.text MUST be an EXACT, case-sensitive verbatim substring copied directly from the input text (or from your extracted_text for screenshots). Never paraphrase or alter casing/punctuation in highlight.text.",
    "3. For text/url/email inputs, respect the deterministic baseScore: keep risk_score within [baseScore - 15, baseScore + 15] clamped to 0..100. For image/screenshot inputs, score 0..100 accurately from visual and OCR evidence.",
    "4. Use verdict \"cannot_verify\" when the content is too short, vague, or ambiguous rather than guessing.",
    "5. Do not flag genuine Indian bank debit/credit alerts or legitimate OTP SMS messages without suspicious links or callbacks as scams.",
    "6. Return valid JSON matching the exact schema.",
  ].join("\n");
}

function buildUserPrompt(
  type: InputType,
  maskedContent: string,
  lang: Language,
  ruleResult: RuleEngineResult,
): string {
  const playbookEntry = findPlaybookEntry(ruleResult.matchedScamType);
  const playbookContext = playbookEntry
    ? {
        id: playbookEntry.id,
        title: playbookEntry.title.en,
        red_flags: playbookEntry.red_flags.en,
        recommended_actions: playbookEntry.actions.map((a) => a.step.en),
      }
    : null;

  return JSON.stringify(
    {
      input_type: type,
      preferred_action_language: lang,
      base_score: type === "image" ? null : ruleResult.baseScore,
      allowed_score_range:
        type === "image"
          ? [0, 100]
          : [
              Math.max(0, ruleResult.baseScore - 15),
              Math.min(100, ruleResult.baseScore + 15),
            ],
      matched_scam_type: ruleResult.matchedScamType,
      deterministic_signals: ruleResult.signals,
      candidate_highlights: ruleResult.candidateHighlights,
      playbook_context: playbookContext,
      content:
        type === "image"
          ? "[Screenshot attached inline. REQUIRED: transcribe all visible text verbatim into extracted_text (including sender email/domain, body, and button/link labels), then score 0-100 independently based on phishing/scam evidence.]"
          : maskedContent,
    },
    null,
    2,
  );
}

function computeTacticsFromHighlights(
  highlights: VerdictHighlight[],
): VerdictTacticCount[] {
  const counts = new Map<TacticName, number>();
  for (const h of highlights) {
    counts.set(h.tactic, (counts.get(h.tactic) ?? 0) + 1);
  }
  return Array.from(counts.entries()).map(([name, count]) => ({
    name,
    count,
  }));
}

function normalizeVerdictLabel(
  proposed: VerdictLabel | undefined,
  clampedScore: number,
  isAmbiguous: boolean,
): VerdictLabel {
  if (clampedScore >= 70) return "scam";
  if (clampedScore >= 40) {
    return proposed === "scam" ? "scam" : "suspicious";
  }
  if (proposed === "cannot_verify" || isAmbiguous) {
    return "cannot_verify";
  }
  return "likely_safe";
}

function buildDefaultActions(
  scamType: string,
  verdict: VerdictLabel,
  lang: Language,
): Array<{ step: string; priority: number }> {
  const entry = findPlaybookEntry(scamType);
  if (entry && (verdict === "scam" || verdict === "suspicious")) {
    return entry.actions.map((a) => ({
      step: a.step[lang] ?? a.step.en,
      priority: a.priority,
    }));
  }

  if (verdict === "scam" || verdict === "suspicious") {
    return lang === "hi"
      ? [
          { step: "किसी भी अनजान लिंक पर क्लिक न करें और न ही OTP/UPI PIN साझा करें।", priority: 1 },
          { step: "सीधे आधिकारिक ऐप या वेबसाइट पर जाकर जानकारी की पुष्टि करें।", priority: 2 },
          { step: "संदिग्ध नंबर या लिंक की रिपोर्ट cybercrime.gov.in या 1930 पर करें।", priority: 3 },
        ]
      : [
          { step: "Do not click any unverified links or share OTP, PIN, or card details.", priority: 1 },
          { step: "Verify directly inside the official app or website.", priority: 2 },
          { step: "Block the sender and report suspicious activity at cybercrime.gov.in or 1930.", priority: 3 },
        ];
  }

  if (verdict === "cannot_verify") {
    return lang === "hi"
      ? [
          { step: "पूरी पुष्टि के लिए पूरा संदेश, भेजने वाले का नंबर या लिंक साझा करें।", priority: 1 },
          { step: "जब तक स्रोत सत्यापित न हो, कोई भुगतान या OTP साझा न करें।", priority: 2 },
        ]
      : [
          { step: "Paste the full message, sender header, or URL for a higher-confidence check.", priority: 1 },
          { step: "Avoid making payments or sharing sensitive info until verified independently.", priority: 2 },
        ];
  }

  return lang === "hi"
    ? [
        { step: "यदि यह लेनदेन आपने नहीं किया है, तो तुरंत अपने बैंक या 1930 पर संपर्क करें।", priority: 1 },
      ]
    : [
        { step: "Verify the transaction inside your official app; call 1930 if unauthorized.", priority: 1 },
      ];
}

export function buildRulesFallbackVerdict(
  input: ReasonerInput,
  startedAt: number,
): VerdictResponse {
  const { type, originalContent, lang, ruleResult } = input;
  const trimmed = originalContent.trim();
  const isVeryShortAmbiguous =
    type !== "image" &&
    trimmed.length < 18 &&
    ruleResult.signals.length === 0;

  const riskScore = ruleResult.baseScore;
  const verdict: VerdictLabel =
    type === "image"
      ? "cannot_verify"
      : isVeryShortAmbiguous
        ? "cannot_verify"
        : riskScore >= 70
          ? "scam"
          : riskScore >= 40
            ? "suspicious"
            : "likely_safe";

  const scamType =
    verdict === "likely_safe" && ruleResult.matchedScamType === "unknown"
      ? "none"
      : ruleResult.matchedScamType;

  const playbookEntry = findPlaybookEntry(scamType);

  let summaryEn: string;
  let summaryHi: string;

  if (type === "image") {
    summaryEn =
      "Vision analysis is temporarily unavailable to read this screenshot. Please paste the message text or link directly so our rule engine can inspect it.";
    summaryHi =
      "अभी इस स्क्रीनशॉट को पढ़ने के लिए विज़न सेवा उपलब्ध नहीं है। कृपया संदेश का टेक्स्ट या लिंक सीधे पेस्ट करें।";
  } else if (verdict === "cannot_verify") {
    summaryEn =
      "There is not enough context to verify whether this content is safe or a scam. Paste the complete message or URL for an accurate check.";
    summaryHi =
      "यह संदेश सुरक्षित है या ठगी, इसकी पुष्टि करने के लिए पर्याप्त जानकारी नहीं है। सटीक जांच के लिए पूरा संदेश या लिंक पेस्ट करें।";
  } else if (playbookEntry && (verdict === "scam" || verdict === "suspicious")) {
    summaryEn = playbookEntry.summary.en;
    summaryHi = playbookEntry.summary.hi;
  } else if (verdict === "scam" || verdict === "suspicious") {
    summaryEn =
      "Multiple scam indicators were detected by our deterministic rules (such as suspicious links, urgency pressure, or credential requests). Verify independently before acting.";
    summaryHi =
      "हमारी जांच में संदिग्ध संकेत मिले हैं (जैसे नकली लिंक, जल्दबाजी का दबाव या गोपनीय जानकारी की मांग)। कोई भी कदम उठाने से पहले आधिकारिक स्रोत से पुष्टि करें।";
  } else {
    summaryEn =
      "No known Indian scam patterns or suspicious links were detected by the rule engine. Stay cautious if anything feels unexpected.";
    summaryHi =
      "इसमें कोई ज्ञात भारतीय ठगी पैटर्न या संदिग्ध लिंक नहीं मिला। फिर भी यदि कुछ असामान्य लगे तो सावधानी बरतें।";
  }

  const highlights = ruleResult.candidateHighlights.filter(
    (h) => h.text.length > 0 && originalContent.includes(h.text),
  );
  const tactics = computeTacticsFromHighlights(highlights);

  const response: VerdictResponse = {
    verdict,
    risk_score: riskScore,
    confidence: "low",
    scam_type: scamType,
    summary: { en: summaryEn, hi: summaryHi },
    highlights,
    signals: ruleResult.signals,
    tactics,
    actions: buildDefaultActions(scamType, verdict, lang),
    recovery_prompt: verdict === "scam" || verdict === "suspicious",
    meta: {
      cached: false,
      latency_ms: Math.max(1, Date.now() - startedAt),
      engine: "rules_fallback",
    },
  };

  return VerdictResponseSchema.parse(response);
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out`)), timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function formatErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

async function callGeminiModel(
  model: string,
  input: ReasonerInput,
  timeoutMs: number = input.type === "image"
    ? VISION_PRIMARY_TIMEOUT_MS
    : TEXT_TIMEOUT_MS,
): Promise<RawLlmOutput> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY missing");
  }

  const userPrompt = buildUserPrompt(
    input.type,
    input.maskedContent,
    input.lang,
    input.ruleResult,
  );

  const contents =
    input.type === "image" && input.parsedImage
      ? [
          {
            role: "user" as const,
            parts: [
              { text: userPrompt },
              {
                inlineData: {
                  mimeType: input.parsedImage.mimeType,
                  data: input.parsedImage.base64Data,
                },
              },
            ],
          },
        ]
      : [{ role: "user" as const, parts: [{ text: userPrompt }] }];

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  // Direct REST fetch avoids @google/genai's hidden 5-attempt backoff sleeps
  const res = await withTimeout(
    fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: buildSystemPrompt() }] },
        contents,
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: GEMINI_VERDICT_SCHEMA,
          temperature: 0.1,
          ...(model.includes("flash")
            ? { thinkingConfig: { thinkingBudget: 0 } }
            : {}),
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    }),
    timeoutMs,
    `Gemini (${model})`,
  );

  if (!res.ok) {
    let detail = "";
    try {
      const errBody = (await res.json()) as {
        error?: { message?: string; status?: string };
      };
      detail = errBody.error?.message
        ? `: ${errBody.error.message.slice(0, 180)}`
        : "";
    } catch {
      // Ignore non-JSON error body
    }
    const err = new Error(`HTTP ${res.status}${detail}`) as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }

  const payload = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const rawText = payload.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? "")
    .join("")
    .trim();
  if (!rawText) {
    throw new Error(`Empty response from ${model}`);
  }
  return JSON.parse(rawText) as RawLlmOutput;
}

async function callGroqFallback(input: ReasonerInput): Promise<RawLlmOutput> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GROQ_API_KEY missing");
  }

  const isImage = input.type === "image" && Boolean(input.parsedImage);
  const configuredVisionModel = process.env.GROQ_VISION_MODEL?.trim();
  if (isImage && !configuredVisionModel) {
    throw new Error("Groq vision model unavailable");
  }

  const timeoutMs = isImage ? VISION_BACKUP_TIMEOUT_MS : TEXT_TIMEOUT_MS;
  const modelsToTry = isImage
    ? [configuredVisionModel!]
    : GROQ_TEXT_MODELS;

  const userPrompt = `${buildUserPrompt(
    input.type,
    input.maskedContent,
    input.lang,
    input.ruleResult,
  )}\n\nReturn ONLY a JSON object with keys: verdict, risk_score, confidence, scam_type, ${isImage ? "extracted_text, " : ""}summary {en, hi}, highlights [{text, reason, tactic}], actions [{step, priority}], recovery_prompt.`;

  const userContent =
    isImage && input.parsedImage
      ? [
          { type: "text", text: userPrompt },
          {
            type: "image_url",
            image_url: {
              url: `data:${input.parsedImage.mimeType};base64,${input.parsedImage.base64Data}`,
            },
          },
        ]
      : userPrompt;

  let lastError: unknown;
  for (const model of modelsToTry) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.1,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: buildSystemPrompt() },
            { role: "user", content: userContent },
          ],
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!res.ok) {
        throw new Error(`Groq (${model}) HTTP ${res.status}`);
      }

      const payload = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = payload.choices?.[0]?.message?.content?.trim();
      if (!content) {
        throw new Error(`Empty Groq (${model}) response`);
      }

      return JSON.parse(content) as RawLlmOutput;
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("All Groq fallback models failed");
}

async function postValidateLlmOutput(
  raw: RawLlmOutput,
  input: ReasonerInput,
  startedAt: number,
): Promise<VerdictResponse> {
  let effectiveRuleResult = input.ruleResult;
  let sourceText = input.originalContent;

  // For screenshot inputs, extract OCR text and run deterministic URL + rule checks on it
  if (input.type === "image") {
    const ocrText =
      typeof raw.extracted_text === "string" ? raw.extracted_text.trim() : "";
    sourceText = ocrText;
    if (ocrText.length > 0) {
      const { masked } = maskSensitiveData(ocrText);
      const urlRes = await analyzeUrls(masked);
      effectiveRuleResult = evaluateRules(ocrText, urlRes, "image");
      effectiveRuleResult.signals.unshift({
        name: "vision_ocr_extracted",
        value: true,
        severity: "low",
        source: "vision",
      });
    } else {
      effectiveRuleResult = {
        ...input.ruleResult,
        signals: [
          ...input.ruleResult.signals,
          {
            name: "vision_no_text_detected",
            value: true,
            severity: "low",
            source: "vision",
          },
        ],
      };
    }
  }

  const baseScore = effectiveRuleResult.baseScore;
  const minAllowed = Math.max(0, baseScore - 15);
  // For image inputs, deterministic text rules serve as a floor only — never cap
  // a Vision-detected phishing/scam screenshot (e.g. PayPal, global brands, QR traps) to 15.
  const maxAllowed =
    input.type === "image" ? 100 : Math.min(100, baseScore + 15);
  const proposedScore =
    typeof raw.risk_score === "number" && Number.isFinite(raw.risk_score)
      ? raw.risk_score
      : baseScore;
  let clampedScore = Math.round(
    Math.max(minAllowed, Math.min(maxAllowed, proposedScore)),
  );

  if (input.type === "image") {
    if (raw.verdict === "scam" && clampedScore < 70) {
      clampedScore = Math.max(75, baseScore);
    } else if (raw.verdict === "suspicious" && clampedScore < 40) {
      clampedScore = Math.max(50, baseScore);
    }
  }

  const isAmbiguous =
    (input.type === "image" && sourceText.length < 8) ||
    (input.type !== "image" &&
      input.originalContent.trim().length < 15 &&
      effectiveRuleResult.signals.length === 0);

  const verdict = normalizeVerdictLabel(
    raw.verdict,
    clampedScore,
    isAmbiguous,
  );

  // Substring Integrity: keep only exact case-sensitive substrings of sourceText
  const validHighlights: VerdictHighlight[] = [];
  const seen = new Set<string>();
  for (const h of raw.highlights ?? []) {
    if (
      typeof h?.text === "string" &&
      h.text.trim().length > 0 &&
      typeof h.reason === "string" &&
      h.reason.trim().length > 0 &&
      h.tactic &&
      sourceText.includes(h.text)
    ) {
      const key = `${h.text}::${h.tactic}`;
      if (!seen.has(key)) {
        seen.add(key);
        validHighlights.push({
          text: h.text,
          reason: h.reason.trim(),
          tactic: h.tactic,
        });
      }
    }
  }

  // Merge deterministic candidate highlights if LLM returned none on a risky message
  if (validHighlights.length === 0 && (verdict === "scam" || verdict === "suspicious")) {
    for (const ch of effectiveRuleResult.candidateHighlights) {
      if (sourceText.includes(ch.text)) {
        const key = `${ch.text}::${ch.tactic}`;
        if (!seen.has(key)) {
          seen.add(key);
          validHighlights.push(ch);
        }
      }
    }
  }

  const tactics = computeTacticsFromHighlights(validHighlights);
  const scamType =
    raw.scam_type?.trim() ||
    (verdict === "likely_safe" &&
    effectiveRuleResult.matchedScamType === "unknown"
      ? "none"
      : effectiveRuleResult.matchedScamType);

  const actions =
    Array.isArray(raw.actions) && raw.actions.length > 0
      ? raw.actions
          .filter((a) => typeof a?.step === "string" && a.step.trim().length > 0)
          .map((a, idx) => ({
            step: a.step!.trim(),
            priority:
              typeof a.priority === "number" && a.priority > 0
                ? Math.round(a.priority)
                : idx + 1,
          }))
      : buildDefaultActions(scamType, verdict, input.lang);

  const candidate: VerdictResponse = {
    verdict,
    risk_score: clampedScore,
    confidence:
      verdict === "cannot_verify"
        ? "low"
        : raw.confidence === "high" ||
            raw.confidence === "medium" ||
            raw.confidence === "low"
          ? raw.confidence
          : "medium",
    scam_type: scamType,
    summary: {
      en:
        raw.summary?.en?.trim() ||
        "Analysis complete. Review the signals and recommended actions below.",
      hi:
        raw.summary?.hi?.trim() ||
        "जांच पूरी हो गई है। कृपया नीचे दिए गए संकेत और सुरक्षा कदम देखें।",
    },
    highlights: validHighlights,
    signals: effectiveRuleResult.signals,
    tactics,
    actions:
      actions.length > 0
        ? actions
        : buildDefaultActions(scamType, verdict, input.lang),
    recovery_prompt:
      typeof raw.recovery_prompt === "boolean"
        ? raw.recovery_prompt
        : verdict === "scam" || verdict === "suspicious",
    meta: {
      cached: false,
      latency_ms: Math.max(1, Date.now() - startedAt),
      engine: "hybrid",
    },
  };

  return VerdictResponseSchema.parse(candidate);
}

async function tryGeminiWaves(
  input: ReasonerInput,
  startedAt: number,
): Promise<VerdictResponse | null> {
  const primaryTimeout =
    input.type === "image" ? VISION_PRIMARY_TIMEOUT_MS : TEXT_TIMEOUT_MS;
  const backupTimeout =
    input.type === "image" ? VISION_BACKUP_TIMEOUT_MS : TEXT_TIMEOUT_MS;

  // Wave 1: fast primary single call
  try {
    const raw = await callGeminiModel(
      GEMINI_PRIMARY_MODEL,
      input,
      primaryTimeout,
    );
    return await postValidateLlmOutput(raw, input, startedAt);
  } catch (err) {
    const status = (err as { status?: number })?.status;
    console.warn(
      `[ScamShield] Gemini ${GEMINI_PRIMARY_MODEL} failed (${input.type}): ${formatErrorMessage(err)}`,
    );
    if (status === 400 || status === 401 || status === 403) {
      // Key/payload rejection won't improve across backup Gemini models; allow Groq fallback
      return null;
    }
  }

  // Wave 2: parallel race across healthy Flash backups + clean primary retry
  try {
    return await Promise.any(
      GEMINI_WAVE2_MODELS.map(async (model) => {
        try {
          const raw = await callGeminiModel(model, input, backupTimeout);
          return await postValidateLlmOutput(raw, input, startedAt);
        } catch (err) {
          console.warn(
            `[ScamShield] Gemini backup ${model} failed (${input.type}): ${formatErrorMessage(err)}`,
          );
          throw err;
        }
      }),
    );
  } catch {
    // All Wave 2 models failed; try Wave 3 sequentially
  }

  // Wave 3: remaining backup models
  for (const model of GEMINI_WAVE3_MODELS) {
    try {
      const raw = await callGeminiModel(model, input, backupTimeout);
      return await postValidateLlmOutput(raw, input, startedAt);
    } catch (err) {
      console.warn(
        `[ScamShield] Gemini ${model} failed (${input.type}): ${formatErrorMessage(err)}`,
      );
    }
  }

  return null;
}

/**
 * Generates a validated VerdictResponse using direct REST Gemini calls
 * (Wave 1: `gemini-2.5-flash`; Wave 2 parallel backup race: `gemini-2.5-flash` retry +
 * `gemini-3.6-flash` + `gemini-3.1-flash-lite`; Wave 3: `gemini-3.5-flash` /
 * `gemini-3.8-flash`) with Groq text fallback and deterministic ruleEngine fallback.
 */
export async function reasonVerdict(
  input: ReasonerInput,
  startedAt: number = Date.now(),
): Promise<VerdictResponse> {
  const hasGeminiKey = Boolean(
    process.env.GEMINI_API_KEY?.trim() &&
      !/^your_/i.test(process.env.GEMINI_API_KEY.trim()),
  );
  const hasGroqKey = Boolean(
    process.env.GROQ_API_KEY?.trim() &&
      !/^your_/i.test(process.env.GROQ_API_KEY.trim()),
  );

  if (hasGeminiKey) {
    const geminiVerdict = await tryGeminiWaves(input, startedAt);
    if (geminiVerdict) return geminiVerdict;
  }

  if (hasGroqKey) {
    try {
      const raw = await callGroqFallback(input);
      return await postValidateLlmOutput(raw, input, startedAt);
    } catch (err) {
      console.warn(
        `[ScamShield] Groq fallback failed (${input.type}): ${formatErrorMessage(err)}`,
      );
    }
  }

  return buildRulesFallbackVerdict(input, startedAt);
}
