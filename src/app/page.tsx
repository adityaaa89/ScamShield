"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  Link2,
  Lock,
  MessageSquareText,
  Search,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { PRECOMPUTED_SAMPLES } from "@/data/precomputedSamples";
import { compressImageFile } from "@/lib/imageCompress";
import type { InputType } from "@/types/verdict";

type TabKey = "message" | "url" | "image";

export const PENDING_ANALYZE_STORAGE_KEY = "scam_shield_pending_analyze";

const WORKFLOW_STEPS = [
  {
    num: "1.",
    title: { en: "Mask PII First", hi: "पहले डेटा मास्क" },
    desc: {
      en: "OTPs, 12–19 digit cards, Aadhaar-like numbers, and +91 phone digits are redacted in memory before hashing or AI.",
      hi: "AI कॉल से पहले OTP, कार्ड नंबर, आधार और मोबाइल नंबर मेमोरी में मास्क कर दिए जाते हैं।",
    },
  },
  {
    num: "2.",
    title: { en: "50 Brands & RDAP", hi: "50 ब्रांड व RDAP" },
    desc: {
      en: "Checks homoglyph lookalikes against 50 Indian banks, UPI apps, and govt portals plus live RDAP domain age.",
      hi: "50 भारतीय बैंकों, UPI और सरकारी साइटों से नकली डोमेन और नई रजिस्ट्रेशन उम्र की जांच करता है।",
    },
  },
  {
    num: "3.",
    title: { en: "India Playbook", hi: "इंडिया प्लेबुक" },
    desc: {
      en: "Matches Hinglish triggers, AnyDesk lures, Digital Arrest scripts, and 10 India-specific fraud playbooks.",
      hi: "हिंग्लिश धमकी, AnyDesk, डिजिटल अरेस्ट और 10 भारतीय ठगी पैटर्न से मिलान करता है।",
    },
  },
  {
    num: "4.",
    title: { en: "Tactic Tagging", hi: "चाल की पहचान" },
    desc: {
      en: "Highlights exact verbatim words triggering Urgency, Authority, Fear, Reward, Scarcity, or Isolation.",
      hi: "संदेश में मौजूद Urgency, Authority, Fear, Reward और Isolation शब्दों को सीधे हाइलाइट करता है।",
    },
  },
  {
    num: "5.",
    title: { en: "1930 Recovery", hi: "1930 रिकवरी" },
    desc: {
      en: "Gives victims an ordered Golden Hour checklist and a copy-ready complaint for cybercrime.gov.in.",
      hi: "ठगी होने पर प्राथमिकता वाले गोल्डन-आवर कदम और cybercrime.gov.in के लिए शिकायत टेक्स्ट देता है।",
    },
  },
  {
    num: "6.",
    title: { en: "Zero Storage", hi: "जीरो स्टोरेज" },
    desc: {
      en: "No user database. WhatsApp share cards (/r) encode the read-only verdict inside the link itself.",
      hi: "कोई यूज़र डेटाबेस नहीं। WhatsApp शेयर कार्ड सीधे लिंक के भीतर सुरक्षित रहता है।",
    },
  },
];

// Show 4 distinct scam types + 1 genuine safe message inside the hero card
const HERO_SAMPLE_CHIPS = [
  PRECOMPUTED_SAMPLES[0], // Fake SBI KYC SMS
  PRECOMPUTED_SAMPLES[1], // Digital Arrest Notice
  PRECOMPUTED_SAMPLES[2], // WhatsApp Task Job Scam
  PRECOMPUTED_SAMPLES[3], // Electricity Cut Threat
  PRECOMPUTED_SAMPLES[5], // Genuine Bank Alert (Safe)
];

export default function HomePage() {
  const router = useRouter();
  const { lang } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messageInputRef = useRef<HTMLTextAreaElement | null>(null);
  const urlInputRef = useRef<HTMLInputElement | null>(null);
  const analyzerCardRef = useRef<HTMLDivElement | null>(null);

  const [activeTab, setActiveTab] = useState<TabKey>("message");
  const [isEmailMode, setIsEmailMode] = useState(false);
  const [textContent, setTextContent] = useState("");
  const [urlContent, setUrlContent] = useState("");
  const [quickQuery, setQuickQuery] = useState("");
  const [imagePreview, setImagePreview] = useState<string>("");
  const [imageInfo, setImageInfo] = useState<{
    name: string;
    sizeKb: number;
  } | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [carouselOffset, setCarouselOffset] = useState(0);

  function submitToAnalyze(type: InputType, content: string) {
    const trimmed = content.trim();
    if (!trimmed) {
      setErrorMsg(
        lang === "hi"
          ? "जांच शुरू करने के लिए संदेश, लिंक या स्क्रीनशॉट डालें।"
          : "Please paste a message, link, or upload a screenshot first.",
      );
      return;
    }

    try {
      window.sessionStorage.setItem(
        PENDING_ANALYZE_STORAGE_KEY,
        JSON.stringify({ type, content: trimmed, lang }),
      );
    } catch {
      // Ignore storage error
    }
    router.push(`/analyze?job=${Date.now()}`);
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg("");

    if (activeTab === "message") {
      submitToAnalyze(isEmailMode ? "email" : "text", textContent);
    } else if (activeTab === "url") {
      submitToAnalyze("url", urlContent);
    } else {
      submitToAnalyze("image", imagePreview);
    }
  }

  function focusPrimaryInput(targetTab: TabKey) {
    setActiveTab(targetTab);
    setErrorMsg("");
    analyzerCardRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
    requestAnimationFrame(() => {
      if (targetTab === "message") {
        messageInputRef.current?.focus();
      } else if (targetTab === "url") {
        urlInputRef.current?.focus();
      }
    });
  }

  function handleQuickBarSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = quickQuery.trim();
    if (!trimmed) {
      focusPrimaryInput(activeTab === "image" ? "message" : activeTab);
      return;
    }
    const looksLikeUrl = /^(?:https?|hxxps?):\/\/\S+$/i.test(trimmed);
    submitToAnalyze(looksLikeUrl ? "url" : "text", trimmed);
  }

  async function handleImageChange(e: ChangeEvent<HTMLInputElement>) {
    setErrorMsg("");
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setErrorMsg(
        lang === "hi"
          ? "कृपया केवल PNG, JPG या WEBP इमेज चुनें।"
          : "Please choose a PNG, JPG, or WEBP image file.",
      );
      return;
    }

    setCompressing(true);
    try {
      const compressed = await compressImageFile(file);
      setImagePreview(compressed.dataUrl);
      setImageInfo({
        name: file.name,
        sizeKb: Math.max(1, Math.round(compressed.sizeBytes / 1024)),
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Unable to compress this screenshot.",
      );
      setImagePreview("");
      setImageInfo(null);
    } finally {
      setCompressing(false);
    }
  }

  function handleSampleClick(sampleId: string) {
    const sample = PRECOMPUTED_SAMPLES.find((s) => s.id === sampleId);
    if (!sample) return;

    setErrorMsg("");
    if (sample.type === "url") {
      setActiveTab("url");
      setUrlContent(sample.content);
    } else {
      setActiveTab("message");
      setIsEmailMode(sample.type === "email");
      setTextContent(sample.content);
    }

    submitToAnalyze(sample.type, sample.content);
  }

  const visibleSamples = Array.from({ length: 3 }, (_, idx) => {
    const index = (carouselOffset + idx) % PRECOMPUTED_SAMPLES.length;
    return PRECOMPUTED_SAMPLES[index];
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:space-y-8 sm:px-6 lg:px-8">
      {/* Top Quick-Check Strip (subtle white pill so it does not compete with dark hero) */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <form
          onSubmit={handleQuickBarSubmit}
          className="flex min-h-[46px] flex-1 items-center gap-2 rounded-full border border-black/15 bg-white px-4 py-1.5 text-[#0B0B0B] pill-shadow transition-colors focus-within:border-[#0B0B0B]"
        >
          <Search className="h-4 w-4 shrink-0 text-neutral-600" />
          <input
            type="text"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            placeholder={
              lang === "hi"
                ? "त्वरित जांच: संदिग्ध लिंक या SMS पेस्ट कर Enter दबाएं..."
                : "Quick jump: paste any suspicious link or SMS and press Enter..."
            }
            className="w-full bg-transparent text-xs text-[#0B0B0B] placeholder:text-neutral-600 focus:outline-none sm:text-sm"
          />
          <button
            type="button"
            onClick={() => {
              if (quickQuery.trim()) setUrlContent(quickQuery.trim());
              focusPrimaryInput("url");
            }}
            aria-label={lang === "hi" ? "URL मोड चुनें" : "Switch to URL check"}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-[#0B0B0B]"
          >
            <Link2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              focusPrimaryInput("image");
              fileInputRef.current?.click();
            }}
            aria-label={
              lang === "hi" ? "स्क्रीनशॉट अपलोड करें" : "Upload screenshot"
            }
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-[#0B0B0B]"
          >
            <Camera className="h-4 w-4" />
          </button>
        </form>

        <div className="inline-flex min-h-[46px] shrink-0 items-center justify-center rounded-full bg-[#0C0C0C] px-6 py-2 text-[11px] font-extrabold tracking-[0.22em] text-white uppercase pill-shadow">
          {lang === "hi" ? "भारत साइबर सुरक्षा • 1930" : "INDIA SCAM DEFENSE • 1930"}
        </div>
      </div>

      {/* Main Obsidian Bento Hero */}
      <section className="obsidian-card rounded-[28px] p-5 text-white card-shadow sm:p-8 lg:p-10">
        <div className="grid items-stretch gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left Column: Brand & Privacy Hierarchy */}
          <div className="flex flex-col justify-between gap-8 py-1 lg:col-span-5">
            <div className="space-y-6">
              <div className="inline-flex items-center gap-3 self-start rounded-full border border-white/30 bg-white/10 py-1 pl-1 pr-5">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-xs font-extrabold text-[#0B0B0B]">
                  0.1
                </span>
                <span className="text-[11px] font-bold tracking-[0.16em] text-white uppercase">
                  {lang === "hi"
                    ? "पहचान • व्याख्या • रिकवरी"
                    : "DETECT • EXPLAIN • ACT"}
                </span>
              </div>

              <div className="select-none space-y-3">
                <h1 className="text-5xl font-black leading-[0.9] tracking-tighter text-white uppercase sm:text-6xl xl:text-7xl">
                  SCAM
                  <br />
                  SHIELD
                </h1>
                <div className="inline-block rounded-full border border-white/45 bg-white/15 px-4 py-1 text-[11px] font-extrabold tracking-[0.2em] text-white uppercase">
                  {lang === "hi" ? "कोई डेटा सेव नहीं" : "ZERO DATA STORED"}
                </div>
              </div>

              <p className="max-w-lg text-sm leading-relaxed text-neutral-200">
                {lang === "hi"
                  ? "संदिग्ध SMS, WhatsApp संदेश, लिंक या स्क्रीनशॉट जांचें। जानें कौन-सी मनोवैज्ञानिक चाल चली गई है और 1930 गोल्डन-आवर मदद पाएं।"
                  : "Paste any suspicious SMS, WhatsApp forward, URL, email, or screenshot. See the exact manipulation tactics used and get 1930 Golden Hour triage."}
              </p>
            </div>

            {/* Bottom-left pill status bar */}
            <div className="flex flex-wrap items-center gap-3 border-t border-white/15 pt-5">
              <div
                className="relative flex h-6 w-44 items-center rounded-full border-2 border-white px-2"
                aria-hidden="true"
              >
                <div className="h-0.5 w-full rounded-full bg-white/80" />
                <div className="absolute right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-white">
                  <div className="h-2.5 w-2.5 rounded-full bg-[#0B0B0B]" />
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-200">
                <Lock className="h-3.5 w-3.5 text-emerald-400" />
                <span>
                  {lang === "hi"
                    ? "OTP व कार्ड नंबर मास्क होते हैं"
                    : "OTPs & Cards Masked in Memory"}
                </span>
              </span>
            </div>
          </div>

          {/* Right Column: Analyzer Cutout Card */}
          <div ref={analyzerCardRef} className="lg:col-span-7">
            <div className="flex h-full flex-col justify-between rounded-[24px] bg-white p-5 text-[#0B0B0B] card-shadow sm:p-7">
              <div>
                {/* Pill Tabs (>= 44px touch targets) */}
                <div className="flex flex-wrap gap-2" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "message"}
                    onClick={() => {
                      setActiveTab("message");
                      setErrorMsg("");
                    }}
                    className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 py-2 text-[11px] font-extrabold tracking-wider uppercase transition-all ${
                      activeTab === "message"
                        ? "bg-[#0C0C0C] text-white pill-shadow"
                        : "border border-neutral-300 bg-neutral-100 text-[#0B0B0B] hover:bg-neutral-200"
                    }`}
                  >
                    <MessageSquareText className="h-3.5 w-3.5" />
                    <span>{lang === "hi" ? "संदेश / ईमेल" : "MESSAGE"}</span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "url"}
                    onClick={() => {
                      setActiveTab("url");
                      setErrorMsg("");
                    }}
                    className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 py-2 text-[11px] font-extrabold tracking-wider uppercase transition-all ${
                      activeTab === "url"
                        ? "bg-[#0C0C0C] text-white pill-shadow"
                        : "border border-neutral-300 bg-neutral-100 text-[#0B0B0B] hover:bg-neutral-200"
                    }`}
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>{lang === "hi" ? "लिंक / URL" : "CHECK URL"}</span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "image"}
                    onClick={() => {
                      setActiveTab("image");
                      setErrorMsg("");
                    }}
                    className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 py-2 text-[11px] font-extrabold tracking-wider uppercase transition-all ${
                      activeTab === "image"
                        ? "bg-[#0C0C0C] text-white pill-shadow"
                        : "border border-neutral-300 bg-neutral-100 text-[#0B0B0B] hover:bg-neutral-200"
                    }`}
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>{lang === "hi" ? "स्क्रीनशॉट" : "SCREENSHOT"}</span>
                  </button>
                </div>

                <form onSubmit={handleFormSubmit} className="mt-4 space-y-4">
                  <h2 className="text-lg font-extrabold tracking-tight text-[#0B0B0B] sm:text-xl">
                    {activeTab === "message"
                      ? lang === "hi"
                        ? "यह संदेश असली है या ठगी?"
                        : "Is this message real or a scam?"
                      : activeTab === "url"
                        ? lang === "hi"
                          ? "संदिग्ध लिंक बिना खोले जांचें"
                          : "Inspect a suspicious link safely"
                        : lang === "hi"
                          ? "WhatsApp या SMS स्क्रीनशॉट अपलोड करें"
                          : "Upload a chat or SMS screenshot"}
                  </h2>

                  {activeTab === "message" && (
                    <div>
                      <textarea
                        ref={messageInputRef}
                        rows={5}
                        maxLength={4000}
                        value={textContent}
                        onChange={(e) => setTextContent(e.target.value)}
                        placeholder={
                          lang === "hi"
                            ? "यहाँ SMS, WhatsApp या ईमेल पेस्ट करें (अंग्रेजी, हिंदी, हिंग्लिश)..."
                            : "Paste suspicious SMS, WhatsApp forward, or email text..."
                        }
                        className="w-full rounded-2xl border border-neutral-300 bg-[#F5F5F5] p-3.5 text-sm text-[#0B0B0B] placeholder:text-neutral-600 focus:border-[#0B0B0B] focus:bg-white focus:outline-none"
                      />
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-700">
                        <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 font-semibold">
                          <input
                            type="checkbox"
                            checked={isEmailMode}
                            onChange={(e) => setIsEmailMode(e.target.checked)}
                            className="h-4 w-4 rounded border-neutral-400 accent-[#0B0B0B]"
                          />
                          <span>
                            {lang === "hi"
                              ? "ईमेल हेडर (From:) शामिल है"
                              : "Includes Email Headers (From:)"}
                          </span>
                        </label>
                        <span className="font-mono font-semibold text-neutral-700">
                          {textContent.length} / 4000
                        </span>
                      </div>
                    </div>
                  )}

                  {activeTab === "url" && (
                    <div>
                      <input
                        ref={urlInputRef}
                        type="text"
                        maxLength={4000}
                        value={urlContent}
                        onChange={(e) => setUrlContent(e.target.value)}
                        placeholder="https://sbi-kyc-update.xyz/verify or bit.ly/..."
                        className="w-full rounded-2xl border border-neutral-300 bg-[#F5F5F5] px-4 py-3.5 text-sm text-[#0B0B0B] placeholder:text-neutral-600 focus:border-[#0B0B0B] focus:bg-white focus:outline-none"
                      />
                      <p className="mt-2 text-xs font-medium text-neutral-700">
                        {lang === "hi"
                          ? "50 भारतीय ब्रांड्स, RDAP डोमेन उम्र और Safe Browsing जांचता है।"
                          : "Checks 50 Indian brand lookalikes, RDAP domain age, and Google Safe Browsing."}
                      </p>
                    </div>
                  )}

                  {activeTab === "image" && (
                    <div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleImageChange}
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
                        className="flex min-h-[120px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-neutral-400 bg-[#F5F5F5] px-4 py-7 text-center transition-colors hover:border-[#0B0B0B]"
                      >
                        <Upload className="h-6 w-6 text-neutral-700" />
                        <p className="mt-2 text-xs font-bold text-[#0B0B0B]">
                          {compressing
                            ? lang === "hi"
                              ? "कंप्रेस हो रहा है..."
                              : "Compressing under 2.5 MB..."
                            : lang === "hi"
                              ? "स्क्रीनशॉट चुनने के लिए टैप करें (PNG/JPG/WEBP)"
                              : "Tap to select screenshot (auto-compressed < 2.5 MB)"}
                        </p>
                      </div>

                      {imagePreview && (
                        <div className="mt-2.5 flex items-center gap-3 rounded-2xl border border-neutral-300 bg-[#F5F5F5] p-2.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={imagePreview}
                            alt="Screenshot preview"
                            className="h-14 w-auto rounded-lg border border-neutral-300 bg-white object-contain"
                          />
                          <div className="min-w-0 flex-1 text-xs">
                            <p className="truncate font-bold text-[#0B0B0B]">
                              {imageInfo?.name ?? "Screenshot"}
                            </p>
                            <p className="font-medium text-neutral-700">
                              {imageInfo?.sizeKb ?? 0} KB
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setImagePreview("");
                              setImageInfo(null);
                            }}
                            className="min-h-[36px] rounded-full border border-neutral-300 bg-white px-3 py-1 text-xs font-bold text-[#0B0B0B] hover:bg-neutral-100"
                          >
                            {lang === "hi" ? "हटाएं" : "Clear"}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {errorMsg && (
                    <div className="flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-800">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {/* 5 Sample Chips (4 scams + 1 genuine bank OTP/alert) & Submit */}
                  <div className="flex flex-col gap-4 border-t border-neutral-200 pt-4 sm:flex-row sm:items-end sm:justify-between">
                    <div className="flex-1">
                      <p className="text-[11px] font-extrabold tracking-widest text-neutral-700 uppercase">
                        {lang === "hi"
                          ? "त्वरित उदाहरण (0 कोटा):"
                          : "Instant Samples (Zero Quota):"}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {HERO_SAMPLE_CHIPS.map((sample) => {
                          const isSafe =
                            sample.verdict.verdict === "likely_safe";
                          return (
                            <button
                              key={sample.id}
                              type="button"
                              onClick={() => handleSampleClick(sample.id)}
                              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
                                isSafe
                                  ? "border-emerald-400 bg-emerald-50 text-emerald-950 hover:bg-emerald-700 hover:text-white"
                                  : "border-neutral-300 bg-[#F5F5F5] text-[#0B0B0B] hover:bg-[#0B0B0B] hover:text-white"
                              }`}
                            >
                              {isSafe && (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              )}
                              <span>{sample.label[lang]}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={compressing}
                      aria-label={lang === "hi" ? "अभी जांचें" : "Analyze Now"}
                      className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-full bg-[#0C0C0C] px-7 py-3 text-xs font-extrabold tracking-wider text-white uppercase pill-shadow transition-transform hover:scale-[1.03] disabled:opacity-50"
                    >
                      <span>{lang === "hi" ? "जांचें" : "Analyze"}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Secondary Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/recovery"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-black/15 bg-white px-4 py-2 text-xs font-bold text-red-700 pill-shadow transition-transform hover:-translate-y-0.5"
          >
            <ShieldAlert className="h-4 w-4" />
            <span>{lang === "hi" ? "1930 रिकवरी" : "1930 Recovery"}</span>
          </Link>
          <Link
            href="/learn"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-black/15 bg-white px-4 py-2 text-xs font-bold text-[#0B0B0B] pill-shadow transition-transform hover:-translate-y-0.5"
          >
            <Gamepad2 className="h-4 w-4" />
            <span>{lang === "hi" ? "सिम्युलेटर" : "Simulator"}</span>
          </Link>
          <Link
            href="/about"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-black/15 bg-white px-4 py-2 text-xs font-bold text-[#0B0B0B] pill-shadow transition-transform hover:-translate-y-0.5"
          >
            <Lock className="h-4 w-4" />
            <span>{lang === "hi" ? "गोपनीयता" : "Privacy"}</span>
          </Link>
        </div>

        <Link
          href="/playbook"
          className="inline-flex min-h-[42px] items-center gap-2.5 rounded-full border border-black/15 bg-white py-1.5 pl-4 pr-1.5 text-xs font-bold text-[#0B0B0B] pill-shadow transition-transform hover:-translate-y-0.5"
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span>{lang === "hi" ? "प्लेबुक देखें" : "View Playbook"}</span>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0C0C0C] text-white">
            <ChevronRight className="h-4 w-4" />
          </span>
        </Link>
      </div>

      {/* 6-Step Numbered Pill Bento Grid */}
      <section className="obsidian-card rounded-[28px] p-6 text-white card-shadow sm:p-8">
        <div className="grid gap-5 md:grid-cols-3 md:gap-6">
          {WORKFLOW_STEPS.slice(0, 3).map((step, i) => (
            <div
              key={step.num}
              className={`flex flex-col gap-3 ${
                i > 0 ? "md:border-l md:border-white/20 md:pl-6" : ""
              }`}
            >
              <div className="inline-flex min-h-[40px] items-center gap-2.5 rounded-full bg-white px-3.5 py-1.5 text-[#0B0B0B]">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0C0C0C] text-[11px] font-extrabold text-white">
                  {step.num}
                </span>
                <span className="text-xs font-extrabold tracking-tight sm:text-sm">
                  {step.title[lang]}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-neutral-200">
                {step.desc[lang]}
              </p>
            </div>
          ))}
        </div>

        <div className="my-6 h-[1px] w-full bg-white/15" />

        <div className="grid gap-5 md:grid-cols-3 md:gap-6">
          {WORKFLOW_STEPS.slice(3, 6).map((step, i) => (
            <div
              key={step.num}
              className={`flex flex-col gap-3 ${
                i > 0 ? "md:border-l md:border-white/20 md:pl-6" : ""
              }`}
            >
              <div className="inline-flex min-h-[40px] items-center gap-2.5 rounded-full bg-white px-3.5 py-1.5 text-[#0B0B0B]">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0C0C0C] text-[11px] font-extrabold text-white">
                  {step.num}
                </span>
                <span className="text-xs font-extrabold tracking-tight sm:text-sm">
                  {step.title[lang]}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-neutral-200">
                {step.desc[lang]}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-5">
          <span className="inline-flex min-h-[36px] items-center rounded-full bg-white px-4 py-1.5 text-xs font-bold text-[#0B0B0B]">
            {lang === "hi"
              ? "स्रोत: Scam Shield हाइब्रिड रूल + AI इंजन"
              : "Source: Scam Shield Hybrid Rule + AI Engine"}
          </span>

          <Link
            href="/about"
            className="inline-flex min-h-[40px] items-center text-xs font-bold text-neutral-200 underline underline-offset-4 hover:text-white"
          >
            {lang === "hi" ? "आर्किटेक्चर पढ़ें →" : "Read architecture →"}
          </Link>
        </div>
      </section>

      {/* Bottom Sample Carousel Strip */}
      <section className="flex items-center gap-3">
        <button
          type="button"
          onClick={() =>
            setCarouselOffset(
              (prev) =>
                (prev - 1 + PRECOMPUTED_SAMPLES.length) %
                PRECOMPUTED_SAMPLES.length,
            )
          }
          aria-label="Previous samples"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-black/15 bg-white text-[#0B0B0B] pill-shadow transition-transform hover:scale-105"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="grid flex-1 gap-4 md:grid-cols-3">
          {visibleSamples.map((sample) => {
            const isSafe = sample.verdict.verdict === "likely_safe";
            return (
              <button
                key={sample.id}
                type="button"
                onClick={() => handleSampleClick(sample.id)}
                className="group obsidian-card flex min-h-[140px] flex-col justify-between rounded-[22px] p-5 text-left text-white pill-shadow transition-transform hover:-translate-y-1"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                      isSafe
                        ? "bg-emerald-500 text-[#0B0B0B]"
                        : "bg-red-600 text-white"
                    }`}
                  >
                    {isSafe ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <ShieldCheck className="h-3 w-3" />
                    )}
                    <span>
                      {isSafe ? "SAFE" : `${sample.verdict.risk_score}/100`}
                    </span>
                  </span>
                  <span className="text-[10px] font-bold tracking-wider text-neutral-300 uppercase">
                    {sample.type}
                  </span>
                </div>

                <div className="mt-3">
                  <p className="text-sm font-bold text-white group-hover:underline">
                    {sample.label[lang]}
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-neutral-200">
                    {sample.content}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() =>
            setCarouselOffset(
              (prev) => (prev + 1) % PRECOMPUTED_SAMPLES.length,
            )
          }
          aria-label="Next samples"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-black/15 bg-white text-[#0B0B0B] pill-shadow transition-transform hover:scale-105"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </section>
    </div>
  );
}
