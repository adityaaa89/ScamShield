"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Flame,
  Gamepad2,
  Loader2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { TACTIC_STYLES } from "@/components/analyze/HighlightedMessage";
import { useLanguage } from "@/context/LanguageContext";
import { formatScamTypeTitle } from "@/lib/share";
import type { TacticName } from "@/types/verdict";

type Difficulty = "all" | "easy" | "tricky" | "expert";

interface PublicScenario {
  id: string;
  difficulty: "easy" | "tricky" | "expert";
  channel: string;
  sender: string;
  message: string;
}

interface CheckResult {
  id: string;
  correct: boolean;
  is_scam: boolean;
  scam_type: string;
  tactics: TacticName[];
  red_flags: { en: string[]; hi: string[] };
  explanation: { en: string; hi: string };
}

interface RoundRecord {
  scenario: PublicScenario;
  userAnswer: "scam" | "safe";
  result: CheckResult;
}

const BEST_STREAK_KEY = "scam_shield_best_streak";

export default function LearnPage() {
  const { lang } = useLanguage();

  const [difficulty, setDifficulty] = useState<Difficulty>("all");
  const [scenarios, setScenarios] = useState<PublicScenario[]>([]);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [currentResult, setCurrentResult] = useState<CheckResult | null>(null);
  const [history, setHistory] = useState<RoundRecord[]>([]);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);

  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(BEST_STREAK_KEY) ?? "0");
      if (Number.isFinite(saved) && saved > 0) setBestStreak(saved);
    } catch {
      // Ignore storage error
    }
  }, []);

  const loadRound = useCallback(async (level: Difficulty) => {
    setLoading(true);
    setCurrentIndex(0);
    setCurrentResult(null);
    setHistory([]);
    try {
      const res = await fetch(`/api/scenarios?level=${level}`);
      const data = (await res.json()) as { scenarios?: PublicScenario[] };
      setScenarios(data.scenarios ?? []);
    } catch {
      setScenarios([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRound(difficulty);
  }, [difficulty, loadRound]);

  async function handleAnswer(answer: "scam" | "safe") {
    const active = scenarios[currentIndex];
    if (!active || checking || currentResult) return;

    setChecking(true);
    try {
      const res = await fetch("/api/scenarios/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: active.id, answer }),
      });
      const data = (await res.json()) as CheckResult;
      setCurrentResult(data);
      setHistory((prev) => [
        ...prev,
        { scenario: active, userAnswer: answer, result: data },
      ]);

      if (data.correct) {
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        if (nextStreak > bestStreak) {
          setBestStreak(nextStreak);
          try {
            window.localStorage.setItem(BEST_STREAK_KEY, String(nextStreak));
          } catch {
            // Ignore storage error
          }
        }
      } else {
        setStreak(0);
      }
    } finally {
      setChecking(false);
    }
  }

  function handleNextRound() {
    setCurrentResult(null);
    setCurrentIndex((prev) => prev + 1);
  }

  const isCompleted =
    !loading && scenarios.length > 0 && currentIndex >= scenarios.length;

  const vulnerabilityReport = useMemo(() => {
    const missedScams = history.filter(
      (r) => !r.result.correct && r.result.is_scam,
    );
    const missedLegit = history.filter(
      (r) => !r.result.correct && !r.result.is_scam,
    );

    const tacticMissCounts = new Map<TacticName, number>();
    const scamTypeLinks = new Map<string, number>();

    for (const item of missedScams) {
      if (item.result.scam_type && item.result.scam_type !== "legitimate") {
        scamTypeLinks.set(
          item.result.scam_type,
          (scamTypeLinks.get(item.result.scam_type) ?? 0) + 1,
        );
      }
      for (const t of item.result.tactics) {
        tacticMissCounts.set(t, (tacticMissCounts.get(t) ?? 0) + 1);
      }
    }

    let weakestTactic: TacticName | null = null;
    let maxCount = 0;
    for (const [t, count] of tacticMissCounts.entries()) {
      if (count > maxCount) {
        maxCount = count;
        weakestTactic = t;
      }
    }

    const correctCount = history.filter((r) => r.result.correct).length;

    return {
      correctCount,
      total: history.length,
      missedLegitCount: missedLegit.length,
      weakestTactic,
      missedScamTypes: Array.from(scamTypeLinks.keys()),
    };
  }, [history]);

  const activeScenario = scenarios[currentIndex];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Dark Bento Header */}
      <section className="obsidian-card rounded-[32px] p-6 text-white card-shadow sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/5 py-1 pl-1 pr-4">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[11px] font-black text-[#0B0B0B]">
                05
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-[0.18em] uppercase">
                <Gamepad2 className="h-3.5 w-3.5" />
                {lang === "hi" ? "स्कैम सिम्युलेटर" : "SCAM SIMULATOR"}
              </span>
            </div>
            <h1 className="mt-3 text-2xl font-black tracking-tight uppercase sm:text-3xl">
              {lang === "hi"
                ? "असली और नकली संदेश पहचानें"
                : "Spot the Scam Before It Hits"}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 self-start">
            <div className="flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-xs font-extrabold text-[#0B0B0B]">
              <Flame className="h-4 w-4 text-amber-600" />
              <span>
                {lang === "hi" ? "स्ट्रीक" : "Streak"}: {streak}
              </span>
            </div>
            <div className="flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-bold text-white">
              <Award className="h-4 w-4" />
              <span>
                {lang === "hi" ? "बेस्ट" : "Best"}: {bestStreak}
              </span>
            </div>
          </div>
        </div>

        {/* Difficulty Pills */}
        <div className="mt-5 flex flex-wrap gap-2">
          {(
            [
              { id: "all", en: "Mixed (All)", hi: "मिश्रित (सभी)" },
              { id: "easy", en: "Easy", hi: "आसान" },
              { id: "tricky", en: "Tricky", hi: "चालाक" },
              { id: "expert", en: "Expert", hi: "एक्सपर्ट" },
            ] as const
          ).map((lvl) => (
            <button
              key={lvl.id}
              type="button"
              onClick={() => setDifficulty(lvl.id)}
              className={`rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                difficulty === lvl.id
                  ? "bg-white text-[#0B0B0B]"
                  : "border border-white/25 bg-white/5 text-neutral-300 hover:bg-white/15"
              }`}
            >
              {lvl[lang]}
            </button>
          ))}
        </div>
      </section>

      {loading && (
        <div className="mt-6 flex items-center justify-center rounded-[28px] bg-white p-12 text-sm font-semibold text-neutral-600 card-shadow">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          <span>
            {lang === "hi"
              ? "संदेश लोड हो रहे हैं..."
              : "Loading 5 fresh scenarios..."}
          </span>
        </div>
      )}

      {/* Active Round Card */}
      {!loading && !isCompleted && activeScenario && (
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-12">
          <div className="rounded-[28px] bg-white p-6 text-[#0B0B0B] card-shadow sm:p-7 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 pb-4">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-[#0C0C0C] px-3.5 py-1 text-xs font-extrabold text-white uppercase">
                  {lang === "hi"
                    ? `राउंड ${currentIndex + 1} / ${scenarios.length}`
                    : `Round ${currentIndex + 1} / ${scenarios.length}`}
                </span>
                <span className="rounded-full border border-neutral-300 bg-[#F5F5F5] px-3 py-1 text-xs font-bold text-[#0B0B0B]">
                  {activeScenario.channel}
                </span>
              </div>

              <span className="rounded-full bg-neutral-100 px-3 py-1 text-[11px] font-extrabold tracking-wider text-neutral-700 uppercase">
                {activeScenario.difficulty}
              </span>
            </div>

            <div className="mt-4">
              <p className="text-xs font-bold text-neutral-500">
                {lang === "hi" ? "प्रेषक (Sender):" : "From / Sender:"}{" "}
                <span className="font-mono text-[#0B0B0B]">
                  {activeScenario.sender}
                </span>
              </p>

              <div className="mt-2.5 rounded-2xl border border-neutral-300 bg-[#F5F5F5] p-5 text-sm leading-relaxed text-[#0B0B0B] sm:text-base">
                {activeScenario.message}
              </div>
            </div>

            {!currentResult && (
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={checking}
                  onClick={() => void handleAnswer("scam")}
                  className="flex items-center justify-center gap-2 rounded-full bg-red-600 px-4 py-3.5 text-xs font-black tracking-wider text-white uppercase pill-shadow transition-transform hover:scale-[1.02] disabled:opacity-50 sm:text-sm"
                >
                  <ShieldAlert className="h-4 w-4" />
                  <span>{lang === "hi" ? "धोखाधड़ी (Scam)" : "Scam"}</span>
                </button>

                <button
                  type="button"
                  disabled={checking}
                  onClick={() => void handleAnswer("safe")}
                  className="flex items-center justify-center gap-2 rounded-full bg-[#0C0C0C] px-4 py-3.5 text-xs font-black tracking-wider text-white uppercase pill-shadow transition-transform hover:scale-[1.02] disabled:opacity-50 sm:text-sm"
                >
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <span>{lang === "hi" ? "सुरक्षित (Safe)" : "Safe"}</span>
                </button>
              </div>
            )}

            {currentResult && (
              <div
                className={`mt-5 rounded-2xl border p-4 ${
                  currentResult.correct
                    ? "border-emerald-300 bg-emerald-50/70"
                    : "border-red-300 bg-red-50/70"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {currentResult.correct ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : (
                      <XCircle className="h-5 w-5 text-red-600" />
                    )}
                    <span className="text-sm font-black text-[#0B0B0B]">
                      {currentResult.correct
                        ? lang === "hi"
                          ? "सही जवाब!"
                          : "Spot On!"
                        : lang === "hi"
                          ? "चूक गए!"
                          : "Missed!"}
                    </span>
                  </div>

                  <span
                    className={`rounded-full px-3 py-0.5 text-xs font-extrabold ${
                      currentResult.is_scam
                        ? "bg-red-600 text-white"
                        : "bg-emerald-600 text-white"
                    }`}
                  >
                    {currentResult.is_scam
                      ? formatScamTypeTitle(currentResult.scam_type, lang)
                      : lang === "hi"
                        ? "असली / सुरक्षित संदेश"
                        : "Legitimate Message"}
                  </span>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-[#0B0B0B] sm:text-sm">
                  {currentResult.explanation[lang]}
                </p>

                {currentResult.tactics.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {currentResult.tactics.map((t) => (
                      <span
                        key={t}
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${TACTIC_STYLES[t].chipClass}`}
                      >
                        {TACTIC_STYLES[t].label[lang]}
                      </span>
                    ))}
                  </div>
                )}

                {currentResult.red_flags[lang].length > 0 && (
                  <ul className="mt-3 space-y-1">
                    {currentResult.red_flags[lang].map((flag, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-1.5 text-xs text-neutral-800"
                      >
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                        <span>{flag}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <button
                  type="button"
                  onClick={handleNextRound}
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#0C0C0C] px-5 py-2.5 text-xs font-extrabold tracking-wider text-white uppercase pill-shadow hover:scale-105"
                >
                  <span>
                    {currentIndex + 1 >= scenarios.length
                      ? lang === "hi"
                        ? "रिपोर्ट देखें"
                        : "See Vulnerability Report"
                      : lang === "hi"
                        ? "अगला राउंड"
                        : "Next Round"}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          <aside className="obsidian-card rounded-[28px] p-6 text-white card-shadow lg:col-span-4">
            <h2 className="text-xs font-extrabold tracking-widest text-neutral-400 uppercase">
              {lang === "hi" ? "त्वरित जाँच नियम" : "Quick Verification Rules"}
            </h2>
            <ul className="mt-4 space-y-3 text-xs leading-relaxed text-neutral-200">
              <li>• {lang === "hi" ? "पैसे लेने के लिए कभी UPI PIN नहीं डालना पड़ता।" : "You NEVER enter a UPI PIN or scan QR to receive money."}</li>
              <li>• {lang === "hi" ? "असली पुलिस WhatsApp वीडियो पर डिजिटल अरेस्ट नहीं करती।" : "Indian police never conduct arrests on WhatsApp video calls."}</li>
              <li>• {lang === "hi" ? "हमेशा URL का असली डोमेन देखें (जैसे sbi.co.in, indiapost.gov.in)।" : "Always check the exact domain before tapping (sbi.co.in, indiapost.gov.in)."}</li>
              <li>• {lang === "hi" ? "1800/1860 टोल-फ्री नंबर देखें — सामान्य 10-अंकीय मोबाइल नहीं।" : "Banks list 1800/1860 toll-free numbers — not personal 10-digit mobiles."}</li>
            </ul>
          </aside>
        </div>
      )}

      {/* Vulnerability Report */}
      {isCompleted && (
        <section className="mt-6 rounded-[28px] bg-white p-6 text-[#0B0B0B] card-shadow sm:p-7">
          <div className="flex flex-col gap-3 border-b border-neutral-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-black tracking-tight uppercase">
                {lang === "hi"
                  ? "आपकी कमज़ोरी रिपोर्ट"
                  : "5-Round Vulnerability Report"}
              </h2>
              <p className="mt-0.5 text-xs text-neutral-600">
                {lang === "hi"
                  ? "पहचानें कि ठग किस मनोवैज्ञानिक चाल से आपको भ्रमित कर सकते हैं।"
                  : "Identify which psychological manipulation tactics tripped you up."}
              </p>
            </div>

            <div className="rounded-2xl bg-[#0C0C0C] px-5 py-2.5 text-center text-white">
              <div className="text-xl font-black">
                {vulnerabilityReport.correctCount} / {vulnerabilityReport.total}
              </div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                {lang === "hi" ? "स्कोर" : "Score"}
              </div>
            </div>
          </div>

          <div className="mt-5 space-y-4">
            {vulnerabilityReport.weakestTactic ? (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
                <p className="text-[11px] font-extrabold uppercase tracking-widest text-amber-900">
                  {lang === "hi" ? "सबसे बड़ी कमज़ोरी" : "Primary Blind Spot"}
                </p>
                <p className="mt-1 text-sm font-bold text-[#0B0B0B]">
                  {lang === "hi"
                    ? `आप सबसे अधिक "${TACTIC_STYLES[vulnerabilityReport.weakestTactic].label.hi}" वाली चालों से चूकते हैं।`
                    : `You fell most often for "${TACTIC_STYLES[vulnerabilityReport.weakestTactic].label.en}" manipulation tactics.`}
                </p>

                {vulnerabilityReport.missedScamTypes.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {vulnerabilityReport.missedScamTypes.map((st) => (
                      <Link
                        key={st}
                        href={`/playbook?scamType=${encodeURIComponent(st)}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#0C0C0C] px-4 py-1.5 text-xs font-bold text-white"
                      >
                        <span>
                          {lang === "hi"
                            ? `प्लेबुक पढ़ें: ${formatScamTypeTitle(st, lang)}`
                            : `Study in Playbook: ${formatScamTypeTitle(st, lang)}`}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ) : vulnerabilityReport.missedLegitCount > 0 ? (
              <div className="rounded-2xl border border-neutral-300 bg-[#F5F5F5] p-4 text-sm font-medium text-[#0B0B0B]">
                {lang === "hi"
                  ? `आपने सभी ठगी संदेश पहचान लिए, लेकिन ${vulnerabilityReport.missedLegitCount} असली बैंक/डिलीवरी अलर्ट को गलती से स्कैम समझ लिया।`
                  : `You caught every scam, but flagged ${vulnerabilityReport.missedLegitCount} genuine bank/delivery alert(s) as scams.`}
              </div>
            ) : (
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-bold text-emerald-950">
                {lang === "hi"
                  ? "शानदार! आपने इस राउंड में सभी 5 संदेश सही पहचाने। अब Expert मोड आज़माएं!"
                  : "Clean sweep! You spotted all 5 scenarios accurately. Try Expert difficulty next!"}
              </div>
            )}

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => void loadRound(difficulty)}
                className="inline-flex items-center gap-2 rounded-full bg-[#0C0C0C] px-5 py-2.5 text-xs font-extrabold tracking-wider text-white uppercase pill-shadow"
              >
                <RotateCcw className="h-4 w-4" />
                <span>
                  {lang === "hi" ? "नए 5 राउंड खेलें" : "Play 5 New Scenarios"}
                </span>
              </button>

              <Link
                href="/playbook"
                className="inline-flex items-center gap-2 rounded-full border border-neutral-300 bg-white px-5 py-2.5 text-xs font-bold text-[#0B0B0B] hover:bg-neutral-100"
              >
                <span>
                  {lang === "hi"
                    ? "इंडिया स्कैम प्लेबुक देखें"
                    : "Explore Full Playbook"}
                </span>
              </Link>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
