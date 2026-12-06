"use client";

import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { formatScamTypeTitle, type SharePayload } from "@/lib/share";

export function SharedVerdictCard({
  payload,
}: {
  payload: SharePayload | null;
}) {
  const { lang } = useLanguage();

  if (!payload) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <div className="obsidian-card rounded-[32px] p-8 text-center text-white card-shadow">
          <HelpCircle className="mx-auto h-10 w-10 text-neutral-300" />
          <h1 className="mt-3 text-lg font-extrabold">
            {lang === "hi"
              ? "शेयर किया गया कार्ड उपलब्ध नहीं है"
              : "Shared Verdict Link Invalid or Incomplete"}
          </h1>
          <p className="mt-2 text-sm text-neutral-300">
            {lang === "hi"
              ? "लिंक अधूरा है। आप नीचे क्लिक करके अपना कोई भी संदेश जांच सकते हैं।"
              : "This shared card link appears incomplete. You can check any message or link directly on Scam Shield."}
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-6 py-2.5 text-xs font-extrabold tracking-wider text-[#0B0B0B] uppercase"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>
              {lang === "hi"
                ? "अपना संदेश जांचें"
                : "Check Your Own Message"}
            </span>
          </Link>
        </div>
      </div>
    );
  }

  const displayLang = lang ?? payload.l ?? "en";

  const theme =
    payload.v === "scam"
      ? {
          label: displayLang === "hi" ? "धोखाधड़ी (SCAM)" : "SCAM WARNING",
          badgeBg: "bg-red-600 text-white",
          Icon: ShieldAlert,
        }
      : payload.v === "suspicious"
        ? {
            label: displayLang === "hi" ? "संदिग्ध (SUSPICIOUS)" : "SUSPICIOUS",
            badgeBg: "bg-amber-400 text-[#0B0B0B]",
            Icon: AlertTriangle,
          }
        : payload.v === "likely_safe"
          ? {
              label:
                displayLang === "hi" ? "संभवतः सुरक्षित (SAFE)" : "LIKELY SAFE",
              badgeBg: "bg-emerald-500 text-[#0B0B0B]",
              Icon: ShieldCheck,
            }
          : {
              label:
                displayLang === "hi" ? "पुष्टि संभव नहीं" : "CANNOT VERIFY",
              badgeBg: "bg-white text-[#0B0B0B]",
              Icon: HelpCircle,
            };

  const Icon = theme.Icon;

  return (
    <div className="mx-auto max-w-xl px-4 py-8 sm:py-12">
      <div className="obsidian-card rounded-[32px] p-5 text-white card-shadow sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-black uppercase ${theme.badgeBg}`}
            >
              <Icon className="h-4 w-4" />
              <span>{theme.label}</span>
            </span>
          </div>
          <span className="rounded-full bg-white px-3 py-1 text-xs font-black text-[#0B0B0B]">
            {payload.s}/100 {displayLang === "hi" ? "जोखिम" : "RISK"}
          </span>
        </div>

        <p className="mb-4 text-xs font-bold tracking-widest text-neutral-300 uppercase">
          {formatScamTypeTitle(payload.t, displayLang)}
        </p>

        {/* White Cutout Card */}
        <div className="space-y-5 rounded-[26px] bg-white p-5 text-[#0B0B0B] sm:p-6">
          <div>
            <p className="text-sm font-bold leading-relaxed sm:text-base">
              {payload.sum[displayLang]}
            </p>
            <p className="mt-1.5 text-xs text-neutral-600">
              {displayLang === "hi" ? payload.sum.en : payload.sum.hi}
            </p>
          </div>

          {payload.r.length > 0 && (
            <div>
              <h2 className="text-[11px] font-extrabold uppercase tracking-widest text-neutral-500">
                {displayLang === "hi" ? "मुख्य कारण" : "Top Reasons"}
              </h2>
              <ul className="mt-2 space-y-1.5">
                {payload.r.map((reason, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 rounded-xl bg-[#F5F5F5] px-3 py-2 text-xs font-medium text-[#0B0B0B]"
                  >
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {payload.a.length > 0 && (
            <div>
              <h2 className="text-[11px] font-extrabold uppercase tracking-widest text-neutral-500">
                {displayLang === "hi" ? "सुरक्षा कदम" : "What To Do"}
              </h2>
              <ul className="mt-2 space-y-1.5">
                {payload.a.map((step, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 rounded-xl bg-[#F5F5F5] px-3 py-2 text-xs font-semibold text-[#0B0B0B]"
                  >
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-col gap-2.5 border-t border-neutral-200 pt-4 sm:flex-row">
            <Link
              href="/"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#0C0C0C] px-4 py-2.5 text-xs font-extrabold tracking-wider text-white uppercase pill-shadow hover:scale-[1.02]"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>
                {displayLang === "hi"
                  ? "अपना संदेश जांचें"
                  : "Check Your Own Message"}
              </span>
            </Link>

            <Link
              href={`/recovery?scamType=${encodeURIComponent(payload.t)}`}
              className="inline-flex items-center justify-center rounded-full bg-red-600 px-4 py-2.5 text-xs font-extrabold tracking-wide text-white uppercase hover:bg-red-700"
            >
              {displayLang === "hi" ? "1930 रिकवरी" : "1930 Recovery"}
            </Link>
          </div>

          <p className="flex items-center justify-center gap-1.5 text-[11px] text-neutral-500">
            <Lock className="h-3 w-3" />
            <span>
              {displayLang === "hi"
                ? "यह कार्ड बिना किसी डेटाबेस के सीधे लिंक से बना है"
                : "Read-only verdict encoded in URL • Zero server storage"}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
