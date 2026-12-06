"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  HelpCircle,
  Info,
  Loader2,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";
import {
  HighlightedMessage,
  TACTIC_STYLES,
} from "@/components/analyze/HighlightedMessage";
import { RiskGauge } from "@/components/analyze/RiskGauge";
import { useLanguage } from "@/context/LanguageContext";
import { compressImageFile } from "@/lib/imageCompress";
import { encodeSharePayload, formatScamTypeTitle } from "@/lib/share";
import type { InputType, VerdictLabel, VerdictResponse } from "@/types/verdict";

const PENDING_STORAGE_KEY = "scam_shield_pending_analyze";

const PROGRESS_STEPS = [
  {
    en: "Masking sensitive digits",
    hi: "संवेदनशील अंक (OTP/कार्ड) मास्क हो रहे हैं",
  },
  {
    en: "Checking links & domain age",
    hi: "लिंक और डोमेन की उम्र (RDAP) जांची जा रही है",
  },
  {
    en: "Matching India scam playbook",
    hi: "भारतीय ठगी पैटर्न से मिलान हो रहा है",
  },
  {
    en: "Generating explanation",
    hi: "स्पष्टीकरण और सुरक्षा कदम तैयार हो रहे हैं",
  },
];

function getVerdictTheme(verdict: VerdictLabel) {
  switch (verdict) {
    case "scam":
      return {
        label: { en: "SCAM DETECTED", hi: "धोखाधड़ी (SCAM)" },
        badgeClass: "bg-red-600 text-white",
        icon: ShieldAlert,
      };
    case "suspicious":
      return {
        label: { en: "SUSPICIOUS", hi: "संदिग्ध (SUSPICIOUS)" },
        badgeClass: "bg-amber-500 text-[#0B0B0B]",
        icon: AlertTriangle,
      };
    case "likely_safe":
      return {
        label: { en: "LIKELY SAFE", hi: "संभवतः सुरक्षित (SAFE)" },
        badgeClass: "bg-emerald-500 text-[#0B0B0B]",
        icon: ShieldCheck,
      };
    case "cannot_verify":
    default:
      return {
        label: { en: "CANNOT VERIFY", hi: "पुष्टि संभव नहीं" },
        badgeClass: "bg-white text-[#0B0B0B]",
        icon: HelpCircle,
      };
  }
}

interface HealthStatus {
  ai_enabled: boolean;
  services: {
    gemini: boolean;
    groq: boolean;
    safe_browsing: boolean;
    upstash_redis: boolean;
  };
}

function AnalyzeContent() {
  const { lang } = useLanguage();
  const searchParams = useSearchParams();
  const jobParam = searchParams.get("job") ?? "";

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastHandledJobRef = useRef<string | null>(null);

  const [inputType, setInputType] = useState<InputType>("text");
  const [inputContent, setInputContent] = useState<string>("");
  const [imageName, setImageName] = useState<string>("");
  const [compressing, setCompressing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [error, setError] = useState<string>("");
  const [result, setResult] = useState<VerdictResponse | null>(null);
  const [signalsOpen, setSignalsOpen] = useState(false);
  const [checkedActions, setCheckedActions] = useState<Record<number, boolean>>(
    {},
  );
  const [copiedShare, setCopiedShare] = useState(false);
  const [health, setHealth] = useState<HealthStatus | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((d: HealthStatus) => setHealth(d))
      .catch(() => {
        // Ignore health probe error
      });
  }, []);

  const runAnalysis = useCallback(
    async (type: InputType, content: string) => {
      const trimmed = content.trim();
      if (!trimmed) {
        setError(
          lang === "hi"
            ? "जांच शुरू करने के लिए संदेश, लिंक या स्क्रीनशॉट डालें।"
            : "Please enter a message, URL, or upload a screenshot first.",
        );
        return;
      }

      setLoading(true);
      setError("");
      setResult(null);
      setActiveStep(0);
      setCheckedActions({});

      const stepTimers = [
        setTimeout(() => setActiveStep(1), 350),
        setTimeout(() => setActiveStep(2), 850),
        setTimeout(() => setActiveStep(3), 1400),
      ];

      try {
        const res = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type, content: trimmed, lang }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(
            data?.error ?? `Request failed with status ${res.status}`,
          );
        }

        setResult(data as VerdictResponse);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not complete analysis. Please try again.",
        );
      } finally {
        stepTimers.forEach(clearTimeout);
        setLoading(false);
      }
    },
    [lang],
  );

  // Re-runs whenever navigating from Home or Playbook with a new ?job= timestamp
  // (works reliably even when Next.js cacheComponents keeps the page mounted in <Activity>)
  useEffect(() => {
    const jobKey = jobParam || "__initial__";
    if (lastHandledJobRef.current === jobKey) return;

    try {
      const raw = window.sessionStorage.getItem(PENDING_STORAGE_KEY);
      if (raw) {
        lastHandledJobRef.current = jobKey;
        window.sessionStorage.removeItem(PENDING_STORAGE_KEY);
        const parsed = JSON.parse(raw) as {
          type?: InputType;
          content?: string;
        };
        if (parsed.type && parsed.content) {
          setInputType(parsed.type);
          setInputContent(parsed.content);
          void runAnalysis(parsed.type, parsed.content);
        }
      }
    } catch {
      // Ignore invalid session payload
    }
  }, [jobParam, runAnalysis]);

  async function handleImageUpload(e: ChangeEvent<HTMLInputElement>) {
    setError("");
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressing(true);
    try {
      const compressed = await compressImageFile(file);
      setInputContent(compressed.dataUrl);
      setImageName(
        `${file.name} (${Math.max(1, Math.round(compressed.sizeBytes / 1024))} KB)`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to compress screenshot",
      );
    } finally {
      setCompressing(false);
    }
  }

  function handleShareWhatsApp() {
    if (!result) return;
    const encoded = encodeSharePayload(result, lang);
    const sharePath = `/r?d=${encoded}`;
    const fullUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${sharePath}`
        : sharePath;

    const theme = getVerdictTheme(result.verdict);
    const shareText =
      lang === "hi"
        ? `Scam Shield चेतावनी: ${theme.label.hi} (${result.risk_score}/100) — ${result.summary.hi}\nजांच देखें: ${fullUrl}`
        : `Scam Shield Alert: ${theme.label.en} (${result.risk_score}/100 risk) — ${result.summary.en}\nSee details: ${fullUrl}`;

    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(fullUrl).then(() => {
        setCopiedShare(true);
        setTimeout(() => setCopiedShare(false), 2500);
      });
    }

    const waUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
  }

  function handleCopyShareLink() {
    if (!result || typeof navigator === "undefined" || !navigator.clipboard) {
      return;
    }
    const encoded = encodeSharePayload(result, lang);
    const fullUrl = `${window.location.origin}/r?d=${encoded}`;
    void navigator.clipboard.writeText(fullUrl).then(() => {
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
    });
  }

  const theme = result ? getVerdictTheme(result.verdict) : null;
  const VerdictIcon = theme?.icon ?? ShieldCheck;
  const showOfflineAiNotice =
    health !== null &&
    !health.ai_enabled &&
    (result?.meta?.engine === "rules_fallback" || inputType === "image");

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-black/15 bg-white px-4 py-1.5 text-xs font-bold text-[#0B0B0B] pill-shadow transition-transform hover:-translate-y-0.5"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{lang === "hi" ? "वापस होम" : "Back Home"}</span>
        </Link>

        {result?.meta && (
          <span className="rounded-full bg-[#0C0C0C] px-4 py-1.5 text-[11px] font-bold tracking-wide text-white uppercase">
            {result.meta.engine === "precomputed"
              ? "PRE-COMPUTED • 0 QUOTA"
              : result.meta.cached
                ? `CACHED • ${result.meta.latency_ms}ms`
                : `${result.meta.engine} • ${result.meta.latency_ms}ms`}
          </span>
        )}
      </div>

      {/* Honest AI Configuration Notice when GEMINI_API_KEY / GROQ_API_KEY are missing */}
      {showOfflineAiNotice && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div>
            <p className="font-extrabold">
              {lang === "hi"
                ? "लाइव AI और स्क्रीनशॉट विज़न बंद हैं (रूल इंजन मोड सक्रिय)"
                : "Live AI & Screenshot Vision are not configured (.env.local missing)"}
            </p>
            <p className="mt-0.5 leading-relaxed">
              {lang === "hi"
                ? "नियम-आधारित डिटेक्शन काम कर रहा है, लेकिन Gemini AI और स्क्रीनशॉट OCR के लिए प्रोजेक्ट रूट में .env.local बनाकर GEMINI_API_KEY (या GROQ_API_KEY) जोड़ें और सर्वर रीस्टार्ट करें।"
                : "Deterministic scam rules and URL checks are active, but to enable Gemini 3.8 Flash AI explanations and screenshot OCR, copy .env.example to .env.local with your GEMINI_API_KEY (and optional GROQ_API_KEY) and restart the server."}
            </p>
          </div>
        </div>
      )}

      {/* Inline Analyzer Form */}
      {!loading && !result && (
        <section className="obsidian-card rounded-[28px] p-6 text-white card-shadow sm:p-8">
          <div className="inline-flex items-center gap-2.5 rounded-full border border-white/25 bg-white/5 py-1 pl-1 pr-4">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-[#0B0B0B]">
              0.2
            </span>
            <span className="text-[11px] font-bold tracking-[0.18em] uppercase">
              {lang === "hi" ? "सीधी जांच" : "DIRECT ANALYZER"}
            </span>
          </div>

          <div className="mt-5 rounded-[24px] bg-white p-6 text-[#0B0B0B]">
            <h1 className="text-lg font-extrabold tracking-tight sm:text-xl">
              {lang === "hi"
                ? "संदिग्ध संदेश, ईमेल, लिंक या स्क्रीनशॉट जांचें"
                : "Analyze a Message, Email, Link, or Screenshot"}
            </h1>
            <div className="mt-3 flex flex-wrap gap-2">
              {(["text", "url", "email", "image"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setInputType(t);
                    setInputContent("");
                    setImageName("");
                    setError("");
                  }}
                  className={`min-h-[38px] rounded-full px-4 py-1.5 text-[11px] font-extrabold uppercase tracking-wider transition-colors ${
                    inputType === t
                      ? "bg-[#0C0C0C] text-white"
                      : "border border-neutral-300 bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                  }`}
                >
                  {t === "image" ? "screenshot" : t}
                </button>
              ))}
            </div>

            {inputType === "image" ? (
              <div className="mt-4">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleImageUpload}
                  className="hidden"
                />
                <div
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      fileInputRef.current?.click();
                    }
                  }}
                  className="flex min-h-[120px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-neutral-400 bg-[#F5F5F5] p-6 text-center hover:border-[#0B0B0B]"
                >
                  <Upload className="h-6 w-6 text-neutral-700" />
                  <p className="mt-2 text-xs font-bold text-[#0B0B0B]">
                    {compressing
                      ? "Compressing screenshot..."
                      : imageName ||
                        "Tap to upload a WhatsApp or SMS screenshot (PNG/JPG/WEBP)"}
                  </p>
                </div>
              </div>
            ) : (
              <textarea
                rows={5}
                maxLength={4000}
                value={inputContent}
                onChange={(e) => setInputContent(e.target.value)}
                placeholder={
                  inputType === "url"
                    ? "https://sbi-kyc-update.xyz/verify"
                    : lang === "hi"
                      ? "यहाँ संदेश, ईमेल या लिंक पेस्ट करें..."
                      : "Paste message text, email headers + body, or suspicious URL..."
                }
                className="mt-3 w-full rounded-2xl border border-neutral-300 bg-[#F5F5F5] p-3.5 text-sm text-[#0B0B0B] focus:border-[#0B0B0B] focus:bg-white focus:outline-none"
              />
            )}

            <button
              type="button"
              disabled={compressing}
              onClick={() => void runAnalysis(inputType, inputContent)}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0C0C0C] px-6 py-2.5 text-xs font-extrabold tracking-wider text-white uppercase pill-shadow transition-transform hover:scale-105 disabled:opacity-50"
            >
              <span>{lang === "hi" ? "जांच शुरू करें" : "Analyze Now"}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* 4-Step Animated Progress Indicator */}
      {loading && (
        <section className="obsidian-card rounded-[28px] p-6 text-white card-shadow sm:p-8">
          <div className="flex items-center gap-3">
            <Loader2 className="h-5 w-5 animate-spin text-white" />
            <h1 className="text-base font-extrabold tracking-wide uppercase">
              {lang === "hi"
                ? "Scam Shield जांच कर रहा है..."
                : "Running Scam Shield Pipeline..."}
            </h1>
          </div>

          <ol className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PROGRESS_STEPS.map((step, idx) => {
              const done = idx < activeStep;
              const current = idx === activeStep;
              return (
                <li
                  key={step.en}
                  className={`flex items-center gap-3 rounded-full border px-4 py-3 text-xs font-semibold transition-all ${
                    done
                      ? "border-white bg-white text-[#0B0B0B]"
                      : current
                        ? "border-white/70 bg-white/15 text-white"
                        : "border-white/15 bg-white/5 text-neutral-400"
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : current ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  ) : (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[10px] font-bold">
                      {idx + 1}
                    </span>
                  )}
                  <span>{step[lang]}</span>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* Error State */}
      {error && !loading && (
        <div className="rounded-3xl border border-red-300 bg-white p-5 text-sm text-red-700 card-shadow">
          <p className="font-bold">{error}</p>
          <button
            type="button"
            onClick={() => void runAnalysis(inputType, inputContent)}
            className="mt-3 rounded-full bg-[#0C0C0C] px-5 py-2 text-xs font-bold text-white"
          >
            {lang === "hi" ? "पुनः प्रयास करें" : "Retry Analysis"}
          </button>
        </div>
      )}

      {/* Result Bento Layout */}
      {result && theme && !loading && (
        <div className="space-y-6">
          {/* Dark Bento Verdict Banner */}
          <section className="obsidian-card rounded-[28px] p-6 text-white card-shadow sm:p-8">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-black tracking-wider uppercase ${theme.badgeClass}`}
                  >
                    <VerdictIcon className="h-3.5 w-3.5" />
                    <span>{theme.label[lang]}</span>
                  </span>

                  <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-bold text-white">
                    {formatScamTypeTitle(result.scam_type, lang)}
                  </span>

                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-[#0B0B0B] uppercase">
                    {result.confidence} conf
                  </span>
                </div>

                <p className="max-w-3xl text-sm font-semibold leading-relaxed text-white sm:text-base">
                  {result.summary[lang]}
                </p>
                <p className="max-w-3xl text-xs text-neutral-300">
                  {lang === "hi" ? result.summary.en : result.summary.hi}
                </p>
              </div>

              <div className="shrink-0 self-start sm:self-center">
                <RiskGauge score={result.risk_score} verdict={result.verdict} />
              </div>
            </div>
          </section>

          {/* Wide 2-Column Split on Desktop */}
          <div className="grid items-start gap-6 lg:grid-cols-12">
            {/* Left 7 cols: Evidence + Technical Signals */}
            <div className="space-y-6 lg:col-span-7">
              {inputType !== "image" && (
                <section className="rounded-[26px] bg-white p-6 text-[#0B0B0B] card-shadow">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2 rounded-full bg-[#0C0C0C] px-4 py-1.5 text-xs font-extrabold tracking-wider text-white uppercase">
                      <span>01</span>
                      <span>
                        {lang === "hi"
                          ? "पकड़ी गई मनोवैज्ञानिक चालें"
                          : "Evidence & Tactics"}
                      </span>
                    </div>

                    {result.tactics.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {result.tactics.map((t) => (
                          <span
                            key={t.name}
                            className={`rounded-full border px-3 py-0.5 text-[11px] font-bold ${
                              TACTIC_STYLES[t.name].chipClass
                            }`}
                          >
                            {TACTIC_STYLES[t.name].label[lang]} ({t.count})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-4">
                    <HighlightedMessage
                      content={inputContent}
                      highlights={result.highlights}
                      lang={lang}
                    />
                  </div>
                </section>
              )}

              {inputType === "image" && result.highlights.length > 0 && (
                <section className="rounded-[26px] bg-white p-6 text-[#0B0B0B] card-shadow">
                  <h2 className="text-sm font-extrabold uppercase tracking-wider">
                    {lang === "hi"
                      ? "स्क्रीनशॉट से पहचाने गए संकेत"
                      : "Evidence Extracted From Screenshot"}
                  </h2>
                  <div className="mt-3 space-y-2">
                    {result.highlights.map((h, i) => (
                      <div
                        key={i}
                        className={`rounded-2xl border p-3.5 text-xs ${
                          TACTIC_STYLES[h.tactic].chipClass
                        }`}
                      >
                        <p className="font-extrabold">
                          {TACTIC_STYLES[h.tactic].label[lang]}: &ldquo;{h.text}
                          &rdquo;
                        </p>
                        <p className="mt-0.5">{h.reason}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {(result.meta?.redirect_chain || result.meta?.page_snapshot) && (
                <section className="rounded-[26px] bg-white p-6 text-[#0B0B0B] card-shadow">
                  <div className="inline-flex items-center gap-2 rounded-full bg-[#0C0C0C] px-4 py-1.5 text-xs font-extrabold tracking-wider text-white uppercase">
                    <span>URL</span>
                    <span>
                      {lang === "hi"
                        ? "रीडायरेक्ट व सुरक्षित पेज प्रीव्यू"
                        : "Redirect Trace & Safe Preview"}
                    </span>
                  </div>

                  {result.meta.redirect_chain &&
                    result.meta.redirect_chain.length > 1 && (
                      <div className="mt-4 space-y-1.5">
                        <p className="text-[11px] font-extrabold tracking-widest text-neutral-500 uppercase">
                          {lang === "hi"
                            ? `रीडायरेक्ट श्रृंखला (${result.meta.redirect_chain.length - 1} हॉप)`
                            : `Redirect Chain (${result.meta.redirect_chain.length - 1} hop${result.meta.redirect_chain.length - 1 > 1 ? "s" : ""})`}
                        </p>
                        <ol className="space-y-1.5">
                          {result.meta.redirect_chain.map((hopUrl, idx) => (
                            <li
                              key={idx}
                              className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-[#F5F5F5] px-3 py-2 font-mono text-[11px] text-[#0B0B0B] break-all"
                            >
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0C0C0C] text-[10px] font-bold text-white">
                                {idx + 1}
                              </span>
                              <span>{hopUrl}</span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}

                  {result.meta.page_snapshot && (
                    <div className="mt-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] font-extrabold tracking-widest text-neutral-500 uppercase">
                          {lang === "hi"
                            ? "रिमोट पेज स्नैपशॉट (बिना साइट खोले)"
                            : "Remote Page Snapshot (Preview Without Visiting)"}
                        </p>
                        {result.meta.page_snapshot.title && (
                          <span className="truncate text-xs font-bold text-neutral-700">
                            {result.meta.page_snapshot.title}
                          </span>
                        )}
                      </div>
                      <div className="overflow-hidden rounded-2xl border border-neutral-300 bg-[#F5F5F5]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={result.meta.page_snapshot.image_url}
                          alt="Remote snapshot preview of target URL"
                          className="max-h-72 w-full object-cover object-top"
                        />
                      </div>
                      <p className="text-[11px] font-medium text-neutral-600">
                        {lang === "hi"
                          ? "यह प्रीव्यू हमारे रिमोट ब्राउज़र द्वारा कैप्चर किया गया है — आपका डिवाइस इस साइट पर नहीं गया।"
                          : "Captured remotely by Scam Shield — your device never visited this page."}
                      </p>
                    </div>
                  )}
                </section>
              )}

              <section className="obsidian-card rounded-[26px] text-white card-shadow">
                <button
                  type="button"
                  onClick={() => setSignalsOpen((prev) => !prev)}
                  className="flex w-full items-center justify-between px-6 py-4 text-left"
                  aria-expanded={signalsOpen}
                >
                  <div>
                    <h2 className="text-sm font-extrabold tracking-wide uppercase">
                      {lang === "hi"
                        ? `तकनीकी संकेत (${result.signals.length})`
                        : `Technical Signals (${result.signals.length})`}
                    </h2>
                    <p className="mt-0.5 text-xs text-neutral-300">
                      {lang === "hi"
                        ? "RDAP डोमेन उम्र, ब्रांड मिलान, Safe Browsing व नियम जांच"
                        : "RDAP domain age, brand spoofing, Safe Browsing, and rule triggers"}
                    </p>
                  </div>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#0B0B0B]">
                    {signalsOpen ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </span>
                </button>

                {signalsOpen && (
                  <div className="border-t border-white/15 px-6 py-4">
                    {result.signals.length === 0 ? (
                      <p className="text-xs text-neutral-300">
                        {lang === "hi"
                          ? "कोई तकनीकी चेतावनी संकेत नहीं मिला।"
                          : "No technical risk signals triggered."}
                      </p>
                    ) : (
                      <div className="divide-y divide-white/10">
                        {result.signals.map((sig, idx) => (
                          <div
                            key={idx}
                            className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                          >
                            <div>
                              <span className="font-mono font-bold text-white">
                                {sig.name}
                              </span>
                              <p className="text-neutral-300">
                                {String(sig.value)}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="rounded-full border border-white/25 px-2.5 py-0.5 font-mono text-[10px] uppercase text-neutral-200">
                                {sig.source}
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                                  sig.severity === "high"
                                    ? "bg-red-600 text-white"
                                    : sig.severity === "medium"
                                      ? "bg-amber-400 text-[#0B0B0B]"
                                      : "bg-white text-[#0B0B0B]"
                                }`}
                              >
                                {sig.severity}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </section>
            </div>

            {/* Right 5 cols: Action Checklist & Share/Recovery CTAs */}
            <div className="space-y-6 lg:col-span-5">
              <section className="rounded-[26px] bg-white p-6 text-[#0B0B0B] card-shadow">
                <div className="inline-flex items-center gap-2 rounded-full bg-[#0C0C0C] px-4 py-1.5 text-xs font-extrabold tracking-wider text-white uppercase">
                  <span>02</span>
                  <span>
                    {lang === "hi" ? "सुरक्षा कदम" : "Action Checklist"}
                  </span>
                </div>

                <ul className="mt-4 space-y-2.5">
                  {result.actions
                    .slice()
                    .sort((a, b) => a.priority - b.priority)
                    .map((act, idx) => {
                      const isDone = Boolean(checkedActions[idx]);
                      return (
                        <li key={idx}>
                          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-neutral-200 bg-[#F5F5F5] p-3.5 text-sm transition-colors hover:bg-neutral-200/70">
                            <input
                              type="checkbox"
                              checked={isDone}
                              onChange={() =>
                                setCheckedActions((prev) => ({
                                  ...prev,
                                  [idx]: !prev[idx],
                                }))
                              }
                              className="mt-0.5 h-4 w-4 rounded border-neutral-400 accent-[#0B0B0B]"
                            />
                            <span
                              className={
                                isDone
                                  ? "text-neutral-400 line-through"
                                  : "font-semibold text-[#0B0B0B]"
                              }
                            >
                              {act.step}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                </ul>

                <div className="mt-5 flex flex-col gap-2.5">
                  <Link
                    href={`/recovery?scamType=${encodeURIComponent(result.scam_type)}`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-red-600 px-5 py-3 text-xs font-extrabold tracking-wide text-white uppercase pill-shadow transition-colors hover:bg-red-700"
                  >
                    <AlertOctagon className="h-4 w-4" />
                    <span>
                      {lang === "hi"
                        ? "मैंने पहले ही क्लिक / भुगतान किया"
                        : "I already clicked / paid"}
                    </span>
                  </Link>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleShareWhatsApp}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-[#0C0C0C] px-4 py-2.5 text-xs font-extrabold tracking-wide text-white uppercase pill-shadow transition-transform hover:scale-[1.02]"
                    >
                      <Share2 className="h-4 w-4" />
                      <span>
                        {lang === "hi"
                          ? "WhatsApp पर शेयर"
                          : "Share on WhatsApp"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleCopyShareLink}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-neutral-300 bg-white px-4 py-2.5 text-xs font-bold text-[#0B0B0B] hover:bg-neutral-100"
                    >
                      {copiedShare ? (
                        <>
                          <Check className="h-4 w-4 text-emerald-600" />
                          <span>
                            {lang === "hi" ? "कॉपी हो गया" : "Copied!"}
                          </span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" />
                          <span>{lang === "hi" ? "लिंक" : "Copy"}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </section>

              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setError("");
                }}
                className="min-h-[44px] w-full rounded-full bg-[#0C0C0C] px-6 py-3 text-xs font-extrabold tracking-wider text-white uppercase pill-shadow hover:scale-[1.01]"
              >
                {lang === "hi" ? "दूसरा संदेश जांचें" : "Check Another Message"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AnalyzePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-neutral-600">
          Loading Scam Shield Analyzer...
        </div>
      }
    >
      <AnalyzeContent />
    </Suspense>
  );
}
