"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Search,
  ShieldCheck,
} from "lucide-react";
import { TACTIC_STYLES } from "@/components/analyze/HighlightedMessage";
import { useLanguage } from "@/context/LanguageContext";
import playbookData from "@/data/playbook.json";
import type { PlaybookEntry } from "@/lib/detection/ruleEngine";
import type { TacticName } from "@/types/verdict";

const PLAYBOOK = playbookData as PlaybookEntry[];
const ALL_TACTICS: TacticName[] = [
  "urgency",
  "authority",
  "fear",
  "reward",
  "scarcity",
  "isolation",
];

function PlaybookContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const focusedScamType = searchParams.get("scamType") ?? "";

  const { lang, setLang } = useLanguage();
  const [query, setQuery] = useState("");
  const [tacticFilter, setTacticFilter] = useState<TacticName | "all">("all");

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PLAYBOOK.filter((entry) => {
      if (
        tacticFilter !== "all" &&
        !entry.primary_tactics.includes(tacticFilter)
      ) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        entry.id,
        entry.title.en,
        entry.title.hi,
        entry.summary.en,
        entry.summary.hi,
        entry.sample_example,
        ...entry.red_flags.en,
        ...entry.red_flags.hi,
        ...entry.sender_patterns,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [query, tacticFilter]);

  function handleTestInAnalyzer(sampleText: string) {
    try {
      window.sessionStorage.setItem(
        "scam_shield_pending_analyze",
        JSON.stringify({ type: "text", content: sampleText, lang }),
      );
    } catch {
      // Ignore storage error
    }
    router.push(`/analyze?job=${Date.now()}`);
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Dark Bento Header + Filter */}
      <section className="obsidian-card rounded-[32px] p-6 text-white card-shadow sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/5 py-1 pl-1 pr-4">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[11px] font-black text-[#0B0B0B]">
                10
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-[0.18em] uppercase">
                <BookOpen className="h-3.5 w-3.5" />
                {lang === "hi"
                  ? "भारतीय ठगी पैटर्न"
                  : "INDIA SCAM PLAYBOOK"}
              </span>
            </div>
            <h1 className="mt-3 text-2xl font-black tracking-tight uppercase sm:text-4xl">
              {lang === "hi" ? "इंडिया स्कैम प्लेबुक" : "Scam Playbook"}
            </h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-neutral-300 sm:text-sm">
              {lang === "hi"
                ? "KYC, UPI रिफंड, डिजिटल अरेस्ट, बिजली बिल और टास्क जॉब ठगी के असली संकेत, उदाहरण और बचाव के तरीके समझें।"
                : "Browse India's 10 core scam blueprints, red flags, sender behaviors, and test any example live in the Analyzer."}
            </p>
          </div>

          <div className="inline-flex self-start rounded-full border border-white/20 bg-white/10 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setLang("en")}
              className={`rounded-full px-3.5 py-1 transition-colors ${
                lang === "en" ? "bg-white text-[#0B0B0B]" : "text-neutral-300"
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLang("hi")}
              className={`rounded-full px-3.5 py-1 transition-colors ${
                lang === "hi" ? "bg-white text-[#0B0B0B]" : "text-neutral-300"
              }`}
            >
              हिंदी
            </button>
          </div>
        </div>

        {/* Search Pill & Tactic Pills */}
        <div className="mt-6 space-y-3 rounded-[24px] bg-white p-4 text-[#0B0B0B]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                lang === "hi"
                  ? "खोजें: KYC, डिजिटल अरेस्ट, UPI, बिजली, कूरियर..."
                  : "Search by scam type, keyword, or red flag..."
              }
              className="w-full rounded-full border border-neutral-300 bg-[#F5F5F5] py-2.5 pl-11 pr-4 text-sm text-[#0B0B0B] focus:border-[#0B0B0B] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTacticFilter("all")}
              className={`rounded-full px-3.5 py-1 text-xs font-bold transition-colors ${
                tacticFilter === "all"
                  ? "bg-[#0C0C0C] text-white"
                  : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
              }`}
            >
              {lang === "hi" ? "सभी (10)" : "All Tactics"}
            </button>
            {ALL_TACTICS.map((tactic) => (
              <button
                key={tactic}
                type="button"
                onClick={() => setTacticFilter(tactic)}
                className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                  tacticFilter === tactic
                    ? "border-[#0C0C0C] bg-[#0C0C0C] text-white"
                    : `${TACTIC_STYLES[tactic].chipClass} hover:opacity-85`
                }`}
              >
                {TACTIC_STYLES[tactic].label[lang]}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Playbook Cards */}
      {filteredEntries.length === 0 ? (
        <div className="mt-8 rounded-[28px] bg-white p-8 text-center text-sm text-neutral-600 card-shadow">
          {lang === "hi"
            ? "आपकी खोज से मेल खाने वाला कोई स्कैम प्रकार नहीं मिला।"
            : "No scam patterns matched your filter."}
        </div>
      ) : (
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          {filteredEntries.map((entry, idx) => {
            const isHighlighted = focusedScamType === entry.id;
            return (
              <article
                key={entry.id}
                id={entry.id}
                className={`flex flex-col justify-between rounded-[28px] bg-white p-6 text-[#0B0B0B] card-shadow transition-all ${
                  isHighlighted ? "ring-4 ring-[#0B0B0B]" : ""
                }`}
              >
                <div className="space-y-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0C0C0C] text-[10px] font-black text-white">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      {entry.primary_tactics.map((t) => (
                        <span
                          key={t}
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${TACTIC_STYLES[t].chipClass}`}
                        >
                          {TACTIC_STYLES[t].label[lang]}
                        </span>
                      ))}
                    </div>

                    <h2 className="mt-3 text-lg font-black tracking-tight text-[#0B0B0B]">
                      {entry.title[lang]}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-neutral-600 sm:text-sm">
                      {entry.summary[lang]}
                    </p>
                  </div>

                  {/* Dark inset sample script */}
                  <div className="rounded-2xl bg-[#0C0C0C] p-3.5 text-white">
                    <p className="text-[10px] font-extrabold tracking-widest text-neutral-400 uppercase">
                      {lang === "hi"
                        ? "नकली संदेश उदाहरण"
                        : "Typical Scam Script"}
                    </p>
                    <p className="mt-1 font-mono text-xs leading-relaxed text-neutral-200">
                      &ldquo;{entry.sample_example}&rdquo;
                    </p>
                  </div>

                  <div>
                    <h3 className="text-[11px] font-extrabold tracking-widest text-neutral-500 uppercase">
                      {lang === "hi" ? "खतरे के संकेत" : "Red Flags"}
                    </h3>
                    <ul className="mt-1.5 space-y-1.5">
                      {entry.red_flags[lang].map((flag, fIdx) => (
                        <li
                          key={fIdx}
                          className="flex items-start gap-2 text-xs text-neutral-700"
                        >
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                          <span>{flag}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h3 className="text-[11px] font-extrabold tracking-widest text-neutral-500 uppercase">
                      {lang === "hi" ? "क्या करें" : "Safe Response"}
                    </h3>
                    <ul className="mt-1.5 space-y-1">
                      {entry.actions.map((act, aIdx) => (
                        <li
                          key={aIdx}
                          className="flex items-start gap-2 text-xs font-semibold text-[#0B0B0B]"
                        >
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>{act.step[lang]}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mt-5 border-t border-neutral-200 pt-4">
                  <button
                    type="button"
                    onClick={() => handleTestInAnalyzer(entry.sample_example)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0C0C0C] px-4 py-2.5 text-xs font-extrabold tracking-wider text-white uppercase pill-shadow transition-transform hover:scale-[1.02]"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>
                      {lang === "hi"
                        ? "Analyzer में टेस्ट करें"
                        : "Test similar message in Analyzer"}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function PlaybookPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 text-center text-sm text-neutral-600">
          Loading India Scam Playbook...
        </div>
      }
    >
      <PlaybookContent />
    </Suspense>
  );
}
