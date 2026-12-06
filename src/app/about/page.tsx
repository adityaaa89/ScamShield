"use client";

import Link from "next/link";
import {
  AlertTriangle,
  Cpu,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

export default function AboutPage() {
  const { lang } = useLanguage();

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Dark Bento Header */}
      <section className="obsidian-card rounded-[32px] p-6 text-white card-shadow sm:p-8">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/5 py-1 pl-1 pr-4">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[11px] font-black text-[#0B0B0B]">
            00
          </span>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-[0.18em] uppercase">
            <ShieldCheck className="h-3.5 w-3.5" />
            {lang === "hi"
              ? "पारदर्शिता और तकनीक"
              : "ARCHITECTURE & TRANSPARENCY"}
          </span>
        </div>

        <h1 className="mt-4 text-3xl font-black tracking-tight uppercase sm:text-4xl">
          {lang === "hi"
            ? "Scam Shield कैसे काम करता है"
            : "How Scam Shield Works"}
        </h1>
        <p className="mt-2 max-w-3xl text-xs leading-relaxed text-neutral-300 sm:text-sm">
          {lang === "hi"
            ? "Scam Shield भारतीय डिजिटल धोखाधड़ी के लिए बनाया गया एक हाइब्रिड (Deterministic + AI) सुरक्षा प्लेटफॉर्म है, जो बिना कोई व्यक्तिगत डेटा स्टोर किए काम करता है।"
            : "Scam Shield combines deterministic Indian scam heuristics, live URL/RDAP checks, and constrained AI reasoning to detect, explain, and help victims recover from fraud — with zero user database."}
        </p>
      </section>

      {/* White Cutout Card: 4-Stage Pipeline */}
      <section className="mt-6 rounded-[28px] bg-white p-6 text-[#0B0B0B] card-shadow">
        <h2 className="flex items-center gap-2 text-sm font-black tracking-wider uppercase">
          <Layers className="h-4 w-4" />
          <span>
            {lang === "hi"
              ? "1. हाइब्रिड डिटेक्शन पाइपलाइन"
              : "1. Hybrid Deterministic + AI Pipeline"}
          </span>
        </h2>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {[
            {
              num: "01",
              title: { en: "In-Memory Masking", hi: "मेमोरी में मास्किंग" },
              body: {
                en: "Before hashing or calling any LLM, 4–8 digit OTPs, 12–19 digit card numbers, 12-digit Aadhaar-like numbers, and +91 phone numbers are redacted while preserving suspicious URLs.",
                hi: "किसी भी बाहरी AI कॉल से पहले 4–8 अंकों के OTP, 12–19 अंकों के कार्ड नंबर, आधार जैसी संख्याएं और +91 मोबाइल नंबर मास्क कर दिए जाते हैं।",
              },
            },
            {
              num: "02",
              title: { en: "Parallel Checks", hi: "समानांतर जांच" },
              body: {
                en: "URL Analyzer checks homoglyph spoofing against 50 Indian brands, RDAP domain age (<30 days), and Google Safe Browsing, while the Rule Engine checks 10 India scam playbooks & Hinglish triggers.",
                hi: "URL एनालाइज़र 50 भारतीय ब्रांड्स के नकली डोमेन, RDAP डोमेन उम्र (<30 दिन) और Safe Browsing जांचता है; रूल इंजन हिंग्लिश व 10 भारतीय ठगी पैटर्न मिलाता है।",
              },
            },
            {
              num: "03",
              title: { en: "Bounded AI Reasoning", hi: "बाध्य AI व्याख्या" },
              body: {
                en: "Gemini 3.8 Flash (with 3.6 Flash & Groq Llama 3.3 fallback) writes plain English & Hindi summaries, clamped within [baseScore − 15, baseScore + 15].",
                hi: "AI जोखिम स्कोर को केवल नियम इंजन के आधार स्कोर से ±15 अंक के भीतर ही समायोजित कर सकता है, और हिंदी व अंग्रेजी में व्याख्या लिखता है।",
              },
            },
            {
              num: "04",
              title: { en: "Zero Hallucinated Quotes", hi: "सटीक प्रमाण जांच" },
              body: {
                en: "Every highlight returned by the LLM is verified server-side against exact substring presence in the source text; mismatches are dropped automatically.",
                hi: "सर्वर हर हाइलाइट की जांच `sourceText.includes(text)` से करता है ताकि कोई भी मनगढ़ंत शब्द उपयोगकर्ता को न दिखे।",
              },
            },
          ].map((item) => (
            <div
              key={item.num}
              className="rounded-2xl border border-neutral-200 bg-[#F5F5F5] p-4"
            >
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0C0C0C] text-[10px] font-black text-white">
                  {item.num}
                </span>
                <p className="text-xs font-extrabold uppercase tracking-wide">
                  {item.title[lang]}
                </p>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-neutral-700">
                {item.body[lang]}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Two-Column Privacy & Limitations */}
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <section className="obsidian-card rounded-[28px] p-6 text-white card-shadow">
          <h2 className="flex items-center gap-2 text-sm font-extrabold tracking-wider uppercase">
            <Lock className="h-4 w-4 text-emerald-400" />
            <span>
              {lang === "hi"
                ? "2. गोपनीयता व नो-डेटाबेस"
                : "2. Privacy & Zero Database"}
            </span>
          </h2>
          <ul className="mt-3 space-y-2 text-xs leading-relaxed text-neutral-300">
            <li>
              •{" "}
              {lang === "hi"
                ? "कोई यूज़र अकाउंट, लॉगिन या स्थायी डेटाबेस नहीं है।"
                : "No user accounts, sign-ups, or persistent database of user messages."}
            </li>
            <li>
              •{" "}
              {lang === "hi"
                ? "संदेश मास्क किए गए SHA-256 हैश के रूप में केवल 24 घंटे कैश होते हैं।"
                : "Content is masked in memory and cached only as a SHA-256 hash-keyed verdict for 24 hours."}
            </li>
            <li>
              •{" "}
              {lang === "hi"
                ? "WhatsApp शेयर कार्ड का पूरा डेटा सीधे URL (?d=) में एन्कोड होता है।"
                : "Shared WhatsApp cards (/r?d=...) store their summary right inside the URL."}
            </li>
          </ul>
        </section>

        <section className="rounded-[28px] bg-white p-6 text-[#0B0B0B] card-shadow">
          <h2 className="flex items-center gap-2 text-sm font-extrabold tracking-wider uppercase">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <span>
              {lang === "hi" ? "3. ज्ञात सीमाएं" : "3. Known Limitations"}
            </span>
          </h2>
          <ul className="mt-3 space-y-2 text-xs leading-relaxed text-neutral-700">
            <li>
              •{" "}
              {lang === "hi"
                ? "कुछ डोमेन RDAP पंजीकरण तिथि नहीं देते — हम उसे 'unknown' मानते हैं, सुरक्षित नहीं।"
                : "Some TLDs omit RDAP registration dates; missing RDAP responses are treated as 'unknown', never safe."}
            </li>
            <li>
              •{" "}
              {lang === "hi"
                ? "ब्रांड-नए फिशिंग लिंक Google Safe Browsing में तुरंत नहीं होते।"
                : "Zero-hour phishing links may not yet appear in Google Safe Browsing."}
            </li>
            <li>
              •{" "}
              {lang === "hi"
                ? "अस्पष्ट संदेशों पर हम गलत फैसला देने के बजाय 'CANNOT VERIFY' दिखाते हैं।"
                : "Short or ambiguous inputs return 'CANNOT VERIFY' rather than guessing."}
            </li>
          </ul>
        </section>
      </div>

      {/* Tech Stack */}
      <section className="mt-6 rounded-[28px] bg-white p-6 text-[#0B0B0B] card-shadow">
        <h2 className="flex items-center gap-2 text-sm font-black tracking-wider uppercase">
          <Cpu className="h-4 w-4" />
          <span>{lang === "hi" ? "4. तकनीकी स्टैक" : "4. Free-Tier Stack"}</span>
        </h2>
        <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold">
          {[
            "Next.js App Router + TypeScript",
            "Tailwind CSS",
            "Zod Schema Validation",
            "Gemini 3.8 Flash / 3.6 Flash (@google/genai)",
            "Groq Llama 3.3 70B Fallback",
            "Upstash Redis (24h Cache & Rate Limit)",
            "Public RDAP + Google Safe Browsing",
          ].map((tech) => (
            <span
              key={tech}
              className="rounded-full border border-neutral-300 bg-[#F5F5F5] px-3.5 py-1.5 text-[#0B0B0B]"
            >
              {tech}
            </span>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0C0C0C] px-5 py-2.5 text-xs font-extrabold tracking-wider text-white uppercase pill-shadow"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{lang === "hi" ? "संदेश जांचें" : "Try the Analyzer"}</span>
          </Link>
          <Link
            href="/learn"
            className="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-5 py-2.5 text-xs font-bold text-[#0B0B0B] hover:bg-neutral-100"
          >
            <span>{lang === "hi" ? "सिम्युलेटर खेलें" : "Play the Simulator"}</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
