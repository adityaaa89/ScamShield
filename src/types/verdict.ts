import { z } from "zod";

export const InputTypeSchema = z.enum(["text", "url", "email", "image"]);
export type InputType = z.infer<typeof InputTypeSchema>;

export const LanguageSchema = z.enum(["en", "hi"]);
export type Language = z.infer<typeof LanguageSchema>;

export const VerdictLabelSchema = z.enum([
  "scam",
  "suspicious",
  "likely_safe",
  "cannot_verify",
]);
export type VerdictLabel = z.infer<typeof VerdictLabelSchema>;

export const ConfidenceSchema = z.enum(["high", "medium", "low"]);
export type Confidence = z.infer<typeof ConfidenceSchema>;

export const TacticNameSchema = z.enum([
  "urgency",
  "authority",
  "fear",
  "reward",
  "scarcity",
  "isolation",
]);
export type TacticName = z.infer<typeof TacticNameSchema>;

export const SeveritySchema = z.enum(["high", "medium", "low"]);
export type Severity = z.infer<typeof SeveritySchema>;

export const SignalSourceSchema = z.enum([
  "rules",
  "rdap",
  "safebrowsing",
  "url_heuristics",
  "vision",
]);
export type SignalSource = z.infer<typeof SignalSourceSchema>;

export const EngineModeSchema = z.enum([
  "hybrid",
  "rules_fallback",
  "precomputed",
]);
export type EngineMode = z.infer<typeof EngineModeSchema>;

export interface AnalyzeRequest {
  type: "text" | "url" | "email" | "image";
  content: string;
  lang?: "en" | "hi";
}

export const AnalyzeRequestSchema: z.ZodType<AnalyzeRequest> = z.object({
  type: InputTypeSchema,
  content: z.string().trim().min(1, "Content is required"),
  lang: LanguageSchema.optional(),
});

export interface VerdictHighlight {
  text: string;
  reason: string;
  tactic: TacticName;
}

export const VerdictHighlightSchema: z.ZodType<VerdictHighlight> = z.object({
  text: z.string().min(1),
  reason: z.string().min(1),
  tactic: TacticNameSchema,
});

export interface VerdictSignal {
  name: string;
  value: string | number | boolean;
  severity: Severity;
  source: SignalSource;
}

export const VerdictSignalSchema: z.ZodType<VerdictSignal> = z.object({
  name: z.string().min(1),
  value: z.union([z.string(), z.number(), z.boolean()]),
  severity: SeveritySchema,
  source: SignalSourceSchema,
});

export interface VerdictTacticCount {
  name: TacticName;
  count: number;
}

export const VerdictTacticCountSchema: z.ZodType<VerdictTacticCount> = z.object({
  name: TacticNameSchema,
  count: z.number().int().nonnegative(),
});

export interface VerdictAction {
  step: string;
  priority: number;
}

export const VerdictActionSchema: z.ZodType<VerdictAction> = z.object({
  step: z.string().min(1),
  priority: z.number().int().positive(),
});

export interface PageSnapshotMeta {
  target_url: string;
  image_url: string;
  title?: string;
}

export const PageSnapshotMetaSchema: z.ZodType<PageSnapshotMeta> = z.object({
  target_url: z.string().min(1),
  image_url: z.string().min(1),
  title: z.string().optional(),
});

export interface VerdictMeta {
  cached: boolean;
  latency_ms: number;
  engine: EngineMode;
  redirect_chain?: string[];
  page_snapshot?: PageSnapshotMeta;
}

export const VerdictMetaSchema: z.ZodType<VerdictMeta> = z.object({
  cached: z.boolean(),
  latency_ms: z.number().nonnegative(),
  engine: EngineModeSchema,
  redirect_chain: z.array(z.string()).optional(),
  page_snapshot: PageSnapshotMetaSchema.optional(),
});

export interface VerdictResponse {
  verdict: "scam" | "suspicious" | "likely_safe" | "cannot_verify";
  risk_score: number;
  confidence: "high" | "medium" | "low";
  scam_type: string;
  summary: { en: string; hi: string };
  highlights: Array<{
    text: string;
    reason: string;
    tactic: "urgency" | "authority" | "fear" | "reward" | "scarcity" | "isolation";
  }>;
  signals: Array<{
    name: string;
    value: string | number | boolean;
    severity: "high" | "medium" | "low";
    source: "rules" | "rdap" | "safebrowsing" | "url_heuristics" | "vision";
  }>;
  tactics: Array<{
    name: "urgency" | "authority" | "fear" | "reward" | "scarcity" | "isolation";
    count: number;
  }>;
  actions: Array<{ step: string; priority: number }>;
  recovery_prompt: boolean;
  meta?: {
    cached: boolean;
    latency_ms: number;
    engine: "hybrid" | "rules_fallback" | "precomputed";
    redirect_chain?: string[];
    page_snapshot?: {
      target_url: string;
      image_url: string;
      title?: string;
    };
  };
}

export const VerdictResponseSchema: z.ZodType<VerdictResponse> = z.object({
  verdict: VerdictLabelSchema,
  risk_score: z.number().min(0).max(100),
  confidence: ConfidenceSchema,
  scam_type: z.string().min(1),
  summary: z.object({
    en: z.string().min(1),
    hi: z.string().min(1),
  }),
  highlights: z.array(VerdictHighlightSchema),
  signals: z.array(VerdictSignalSchema),
  tactics: z.array(VerdictTacticCountSchema),
  actions: z.array(VerdictActionSchema),
  recovery_prompt: z.boolean(),
  meta: VerdictMetaSchema.optional(),
});
