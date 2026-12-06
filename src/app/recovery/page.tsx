"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Loader2,
  PhoneCall,
  ShieldAlert,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import recoveryData from "@/data/recovery.json";
import { formatScamTypeTitle } from "@/lib/share";

const SCAM_TYPE_INCIDENT_DEFAULTS: Record<string, string[]> = {
  fake_kyc_sms: ["clicked_link", "entered_password"],
  upi_collect_refund: ["paid_upi_bank"],
  digital_arrest: ["paid_upi_bank"],
  courier_customs_fraud: ["clicked_link", "shared_otp_card"],
  part_time_task_job: ["paid_upi_bank"],
  electricity_bill_threat: ["gave_remote_access"],
  lottery_prize_scam: ["paid_upi_bank"],
  loan_app_harassment: ["installed_apk"],
  fake_customer_care: ["gave_remote_access", "shared_otp_card"],
  investment_trading_group: ["installed_apk", "paid_upi_bank"],
};

const TIME_WINDOWS = [
  { value: "< 15 mins", en: "< 15 mins (Critical)", hi: "< 15 मिनट (अत्यंत महत्वपूर्ण)" },
  { value: "15–60 mins", en: "15–60 mins (Golden Hour)", hi: "15–60 मिनट (गोल्डन आवर)" },
  { value: "1–24 hours", en: "1–24 hours", hi: "1–24 घंटे" },
  { value: "> 24 hours", en: "> 24 hours", hi: "24 घंटे से अधिक" },
];

function RecoveryContent() {
  const { lang } = useLanguage();
  const searchParams = useSearchParams();
  const initialScamType = searchParams.get("scamType") ?? "";

  const [selectedIncidents, setSelectedIncidents] = useState<string[]>([
    "paid_upi_bank",
  ]);
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [amount, setAmount] = useState("");
  const [timeElapsed, setTimeElapsed] = useState("15–60 mins");
  const [suspectDetails, setSuspectDetails] = useState("");
  const [summaryText, setSummaryText] = useState("");
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [summaryError, setSummaryError] = useState("");

  useEffect(() => {
    if (initialScamType && SCAM_TYPE_INCIDENT_DEFAULTS[initialScamType]) {
      setSelectedIncidents(SCAM_TYPE_INCIDENT_DEFAULTS[initialScamType]);
    }
  }, [initialScamType]);

  function toggleIncident(id: string) {
    setSelectedIncidents((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  const orderedSteps = useMemo(() => {
    if (selectedIncidents.length === 0) return [];
    const selectedSet = new Set(selectedIncidents);
    return recoveryData.steps
      .filter((step) => step.applies_to.some((inc) => selectedSet.has(inc)))
      .sort((a, b) => a.priority - b.priority);
  }, [selectedIncidents]);

  async function handleGenerateSummary() {
    if (selectedIncidents.length === 0) {
      setSummaryError(
        lang === "hi"
          ? "कृपया कम से कम एक घटना चुनें।"
          : "Please select at least one incident above.",
      );
      return;
    }

    setGenerating(true);
    setSummaryError("");
    try {
      const res = await fetch("/api/recovery-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          incidents: selectedIncidents,
          amount,
          time: timeElapsed,
          details: suspectDetails,
          scamType: initialScamType || undefined,
          lang,
        }),
      });
      const data = (await res.json()) as { summary?: string; error?: string };
      if (!res.ok || !data.summary) {
        throw new Error(data.error ?? "Unable to generate complaint summary");
      }
      setSummaryText(data.summary);
    } catch (err) {
      setSummaryError(
        err instanceof Error ? err.message : "Failed to generate summary",
      );
    } finally {
      setGenerating(false);
    }
  }

  function handleCopySummary() {
    if (!summaryText || typeof navigator === "undefined" || !navigator.clipboard) {
      return;
    }
    void navigator.clipboard.writeText(summaryText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Urgent Obsidian Hero */}
      <section className="obsidian-card rounded-[32px] p-6 text-white card-shadow sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-red-600 px-3.5 py-1 text-xs font-black tracking-wider text-white uppercase">
              <AlertOctagon className="h-3.5 w-3.5" />
              <span>
                {lang === "hi" ? "आपातकालीन रिकवरी मोड" : "URGENT RECOVERY MODE"}
              </span>
            </div>
            <h1 className="mt-3 text-2xl font-black tracking-tight text-white uppercase sm:text-3xl">
              {lang === "hi"
                ? "धोखाधड़ी हो गई? पहले 60 मिनट सबसे महत्वपूर्ण हैं"
                : "Act Within the Golden Hour"}
            </h1>
            {initialScamType && (
              <p className="mt-1 text-xs font-semibold text-neutral-300">
                {lang === "hi"
                  ? `प्री-फिल्ड श्रेणी: ${formatScamTypeTitle(initialScamType, lang)}`
                  : `Pre-filled from your check: ${formatScamTypeTitle(initialScamType, lang)}`}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <a
              href="tel:1930"
              className="inline-flex items-center gap-2 rounded-full bg-red-600 px-5 py-3 text-xs font-black tracking-wider text-white uppercase pill-shadow transition-transform hover:scale-105"
            >
              <PhoneCall className="h-4 w-4" />
              <span>{lang === "hi" ? "1930 पर कॉल करें" : "Call 1930 Now"}</span>
            </a>
            <a
              href="https://cybercrime.gov.in"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-3 text-xs font-extrabold tracking-wider text-[#0B0B0B] uppercase pill-shadow hover:bg-neutral-100"
            >
              <span>cybercrime.gov.in</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Left: Incident Picker + Complaint Form */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-[28px] bg-white p-5 text-[#0B0B0B] card-shadow sm:p-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#0C0C0C] px-4 py-1.5 text-xs font-extrabold tracking-wider text-white uppercase">
              <span>01</span>
              <span>{lang === "hi" ? "क्या हुआ?" : "What Happened?"}</span>
            </div>

            <div className="mt-4 space-y-2">
              {recoveryData.incidents.map((inc) => {
                const selected = selectedIncidents.includes(inc.id);
                return (
                  <label
                    key={inc.id}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3 text-xs font-semibold transition-all sm:text-sm ${
                      selected
                        ? "border-[#0B0B0B] bg-[#0C0C0C] text-white"
                        : "border-neutral-200 bg-[#F5F5F5] text-[#0B0B0B] hover:bg-neutral-200/70"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleIncident(inc.id)}
                        className="h-4 w-4 rounded border-neutral-400 accent-red-600"
                      />
                      <span>{inc.label[lang]}</span>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                        inc.severity === "critical"
                          ? "bg-red-600 text-white"
                          : inc.severity === "high"
                            ? "bg-amber-400 text-[#0B0B0B]"
                            : selected
                              ? "bg-white text-[#0B0B0B]"
                              : "bg-neutral-300 text-[#0B0B0B]"
                      }`}
                    >
                      {inc.severity}
                    </span>
                  </label>
                );
              })}
            </div>
          </section>

          <section className="rounded-[28px] bg-white p-5 text-[#0B0B0B] card-shadow sm:p-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#0C0C0C] px-4 py-1.5 text-xs font-extrabold tracking-wider text-white uppercase">
              <FileText className="h-3.5 w-3.5" />
              <span>
                {lang === "hi"
                  ? "NCRP शिकायत सारांश"
                  : "NCRP Complaint Summary"}
              </span>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-neutral-600">
                  {lang === "hi" ? "नुकसान की राशि (₹)" : "Amount Lost (₹)"}
                </label>
                <input
                  type="text"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="e.g., 15,000"
                  className="w-full rounded-2xl border border-neutral-300 bg-[#F5F5F5] px-3.5 py-2.5 text-sm text-[#0B0B0B] focus:border-[#0B0B0B] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-neutral-600">
                  {lang === "hi" ? "कितना समय बीता?" : "Time Elapsed"}
                </label>
                <select
                  value={timeElapsed}
                  onChange={(e) => setTimeElapsed(e.target.value)}
                  className="w-full rounded-2xl border border-neutral-300 bg-[#F5F5F5] px-3.5 py-2.5 text-sm text-[#0B0B0B] focus:border-[#0B0B0B] focus:bg-white focus:outline-none"
                >
                  {TIME_WINDOWS.map((tw) => (
                    <option key={tw.value} value={tw.value}>
                      {tw[lang]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-neutral-600">
                  {lang === "hi"
                    ? "संदिग्ध फोन नंबर / UPI ID / लिंक"
                    : "Suspect Phone / UPI ID / URL"}
                </label>
                <textarea
                  rows={2}
                  value={suspectDetails}
                  onChange={(e) => setSuspectDetails(e.target.value)}
                  placeholder={
                    lang === "hi"
                      ? "जैसे: fraud@ybl या +91 98XXXXXXXX"
                      : "e.g., fraud@ybl, +91 98XXXXXXXX, or fake link"
                  }
                  className="w-full rounded-2xl border border-neutral-300 bg-[#F5F5F5] px-3.5 py-2.5 text-sm text-[#0B0B0B] focus:border-[#0B0B0B] focus:bg-white focus:outline-none"
                />
              </div>

              {summaryError && (
                <p className="text-xs font-bold text-red-600">{summaryError}</p>
              )}

              <button
                type="button"
                onClick={() => void handleGenerateSummary()}
                disabled={generating}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0C0C0C] px-5 py-3 text-xs font-extrabold tracking-wider text-white uppercase pill-shadow transition-transform hover:scale-[1.02] disabled:opacity-50"
              >
                {generating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>
                      {lang === "hi" ? "तैयार हो रहा है..." : "Generating..."}
                    </span>
                  </>
                ) : (
                  <span>
                    {lang === "hi"
                      ? "cybercrime.gov.in सारांश बनाएं"
                      : "Generate Complaint Summary"}
                  </span>
                )}
              </button>

              {summaryText && (
                <div className="rounded-2xl border border-neutral-300 bg-[#F5F5F5] p-3.5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-700">
                      {lang === "hi"
                        ? "कॉपी-रेडी शिकायत टेक्स्ट"
                        : "Copy-Ready Complaint"}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySummary}
                      className="inline-flex items-center gap-1 rounded-full bg-[#0C0C0C] px-3 py-1 text-[11px] font-bold text-white"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          <span>{lang === "hi" ? "कॉपी हो गया" : "Copied"}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>{lang === "hi" ? "कॉपी करें" : "Copy"}</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#0B0B0B]">
                    {summaryText}
                  </pre>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Right: Ordered Golden Hour Plan + Warnings + Helplines */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-[28px] bg-white p-5 text-[#0B0B0B] card-shadow sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#0C0C0C] px-4 py-1.5 text-xs font-extrabold tracking-wider text-white uppercase">
                <span>02</span>
                <span>
                  {lang === "hi"
                    ? "गोल्डन-आवर एक्शन प्लान"
                    : "Ordered Golden Hour Action Plan"}
                </span>
              </div>
              <span className="rounded-full bg-[#F0F0F0] px-3 py-1 text-xs font-extrabold text-[#0B0B0B]">
                {orderedSteps.length} {lang === "hi" ? "कदम" : "steps"}
              </span>
            </div>

            {orderedSteps.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-500">
                {lang === "hi"
                  ? "अपने अनुसार सुरक्षा कदम देखने के लिए बाईं ओर कम से कम एक घटना चुनें।"
                  : "Select at least one incident on the left to see your ordered recovery checklist."}
              </p>
            ) : (
              <ol className="mt-4 space-y-3">
                {orderedSteps.map((step, index) => {
                  const done = Boolean(checkedSteps[step.id]);
                  const isFirst = index === 0;
                  return (
                    <li
                      key={step.id}
                      className={`rounded-2xl border p-4 transition-colors ${
                        done
                          ? "border-neutral-200 bg-neutral-100"
                          : isFirst
                            ? "border-red-400 bg-red-50/70"
                            : "border-neutral-200 bg-[#F9F9F9]"
                      }`}
                    >
                      <label className="flex cursor-pointer items-start gap-3">
                        <input
                          type="checkbox"
                          checked={done}
                          onChange={() =>
                            setCheckedSteps((prev) => ({
                              ...prev,
                              [step.id]: !prev[step.id],
                            }))
                          }
                          className="mt-1 h-4 w-4 rounded border-neutral-400 accent-[#0B0B0B]"
                        />
                        <div className="flex-1">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                              isFirst
                                ? "bg-red-600 text-white"
                                : "bg-[#0C0C0C] text-white"
                            }`}
                          >
                            <Clock className="h-3 w-3" />
                            <span>
                              {isFirst
                                ? lang === "hi"
                                  ? `सबसे पहले करें — ${step.time_window.hi}`
                                  : `DO THIS FIRST — ${step.time_window.en}`
                                : step.time_window[lang]}
                            </span>
                          </span>

                          <p
                            className={`mt-2 text-sm font-extrabold ${
                              done
                                ? "text-neutral-400 line-through"
                                : "text-[#0B0B0B]"
                            }`}
                          >
                            {index + 1}. {step.title[lang]}
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-neutral-600">
                            {step.why[lang]}
                          </p>

                          {step.official_link && (
                            <a
                              href={step.official_link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-2 inline-flex items-center gap-1 text-xs font-extrabold text-red-700 hover:underline"
                            >
                              <span>{step.official_link}</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </label>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          {/* Warning against fake recovery agents */}
          <section className="obsidian-card rounded-[28px] p-5 text-white card-shadow sm:p-6">
            <h2 className="flex items-center gap-2 text-xs font-extrabold tracking-wider text-amber-400 uppercase">
              <ShieldAlert className="h-4 w-4" />
              <span>
                {lang === "hi"
                  ? "फर्जी 'रिकवरी एजेंट्स' से सावधान रहें"
                  : "Beware of Fake 'Cyber Recovery Agents'"}
              </span>
            </h2>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-neutral-200">
              {recoveryData.warnings.map((w, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>{w[lang]}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Official Helplines */}
          <section className="rounded-[28px] bg-white p-5 text-[#0B0B0B] card-shadow sm:p-6">
            <h2 className="text-xs font-extrabold tracking-widest text-neutral-500 uppercase">
              {lang === "hi"
                ? "आधिकारिक भारतीय हेल्पलाइन और पोर्टल"
                : "Verified Official Indian Helplines"}
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {recoveryData.helplines.map((h) => (
                <div
                  key={h.id}
                  className="rounded-2xl border border-neutral-200 bg-[#F5F5F5] p-3.5"
                >
                  <p className="text-xs font-extrabold text-[#0B0B0B]">
                    {h.name}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-neutral-600">
                    {h.description[lang]}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {"number" in h && h.number && (
                      <a
                        href={`tel:${h.number}`}
                        className="inline-flex items-center gap-1 rounded-full bg-red-600 px-3 py-1 text-[11px] font-extrabold text-white hover:bg-red-700"
                      >
                        <PhoneCall className="h-3 w-3" />
                        <span>{h.number}</span>
                      </a>
                    )}
                    <a
                      href={h.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-[#0C0C0C] px-3 py-1 text-[11px] font-bold text-white"
                    >
                      <span>{h.url.replace("https://", "")}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default function RecoveryPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 text-center text-sm text-neutral-600">
          Loading Golden Hour Recovery Mode...
        </div>
      }
    >
      <RecoveryContent />
    </Suspense>
  );
}
