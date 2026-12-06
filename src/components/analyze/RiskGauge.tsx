"use client";

import type { VerdictLabel } from "@/types/verdict";

interface RiskGaugeProps {
  score: number;
  verdict: VerdictLabel;
}

export function RiskGauge({ score, verdict }: RiskGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = 44;
  const circumference = Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    verdict === "scam"
      ? "#dc2626"
      : verdict === "suspicious"
        ? "#d97706"
        : verdict === "likely_safe"
          ? "#16a34a"
          : "#525252";

  return (
    <div className="flex flex-col items-center justify-center rounded-[22px] bg-white px-5 py-3.5 text-[#0B0B0B] card-shadow">
      <svg
        viewBox="0 0 120 72"
        className="h-20 w-32 overflow-visible"
        role="img"
        aria-label={`Risk score ${clamped} out of 100`}
      >
        <path
          d="M 16 60 A 44 44 0 0 1 104 60"
          fill="none"
          stroke="#e5e5e5"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M 16 60 A 44 44 0 0 1 104 60"
          fill="none"
          stroke={strokeColor}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-all duration-700 ease-out"
        />
        <text
          x="60"
          y="53"
          textAnchor="middle"
          className="fill-[#0B0B0B] text-2xl font-black"
        >
          {clamped}
        </text>
        <text
          x="60"
          y="67"
          textAnchor="middle"
          className="fill-neutral-500 text-[9px] font-bold uppercase tracking-widest"
        >
          / 100 Risk
        </text>
      </svg>
    </div>
  );
}
