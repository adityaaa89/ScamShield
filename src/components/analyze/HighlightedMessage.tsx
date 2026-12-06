"use client";

import { useMemo, useState } from "react";
import { Info } from "lucide-react";
import type { Language, TacticName, VerdictHighlight } from "@/types/verdict";

export const TACTIC_STYLES: Record<
  TacticName,
  {
    label: { en: string; hi: string };
    spanClass: string;
    chipClass: string;
  }
> = {
  urgency: {
    label: { en: "Urgency", hi: "जल्दबाजी (Urgency)" },
    spanClass:
      "bg-amber-200/80 text-[#0B0B0B] border-b-2 border-amber-600 hover:bg-amber-300",
    chipClass: "border-amber-300 bg-amber-50 text-amber-950",
  },
  authority: {
    label: { en: "Authority", hi: "अधिकार (Authority)" },
    spanClass:
      "bg-neutral-900 text-white border-b-2 border-neutral-500 hover:bg-neutral-800",
    chipClass: "border-neutral-300 bg-neutral-100 text-[#0B0B0B]",
  },
  fear: {
    label: { en: "Fear", hi: "डर (Fear)" },
    spanClass:
      "bg-red-200/90 text-red-950 border-b-2 border-red-600 hover:bg-red-300",
    chipClass: "border-red-300 bg-red-50 text-red-900",
  },
  reward: {
    label: { en: "Reward", hi: "लालच (Reward)" },
    spanClass:
      "bg-emerald-200/80 text-emerald-950 border-b-2 border-emerald-600 hover:bg-emerald-300",
    chipClass: "border-emerald-300 bg-emerald-50 text-emerald-950",
  },
  scarcity: {
    label: { en: "Scarcity", hi: "सीमित अवसर (Scarcity)" },
    spanClass:
      "bg-orange-200/80 text-orange-950 border-b-2 border-orange-600 hover:bg-orange-300",
    chipClass: "border-orange-300 bg-orange-50 text-orange-950",
  },
  isolation: {
    label: { en: "Isolation", hi: "अलगाव (Isolation)" },
    spanClass:
      "bg-purple-200/80 text-purple-950 border-b-2 border-purple-600 hover:bg-purple-300",
    chipClass: "border-purple-300 bg-purple-50 text-purple-950",
  },
};

interface Segment {
  text: string;
  highlight?: VerdictHighlight;
  index?: number;
}

interface HighlightedMessageProps {
  content: string;
  highlights: VerdictHighlight[];
  lang: Language;
}

export function HighlightedMessage({
  content,
  highlights,
  lang,
}: HighlightedMessageProps) {
  const [activeIdx, setActiveIdx] = useState<number | null>(
    highlights.length > 0 ? 0 : null,
  );

  const segments = useMemo<Segment[]>(() => {
    if (!content || highlights.length === 0) {
      return [{ text: content }];
    }

    const matches: Array<{
      start: number;
      end: number;
      highlight: VerdictHighlight;
    }> = [];

    for (const h of highlights) {
      if (!h.text) continue;
      const idx = content.indexOf(h.text);
      if (idx !== -1) {
        matches.push({ start: idx, end: idx + h.text.length, highlight: h });
      }
    }

    matches.sort((a, b) => a.start - b.start || b.end - a.end);

    const nonOverlapping: typeof matches = [];
    let cursor = 0;
    for (const m of matches) {
      if (m.start >= cursor) {
        nonOverlapping.push(m);
        cursor = m.end;
      }
    }

    const result: Segment[] = [];
    let pos = 0;
    nonOverlapping.forEach((m, i) => {
      if (m.start > pos) {
        result.push({ text: content.slice(pos, m.start) });
      }
      result.push({
        text: content.slice(m.start, m.end),
        highlight: m.highlight,
        index: i,
      });
      pos = m.end;
    });

    if (pos < content.length) {
      result.push({ text: content.slice(pos) });
    }

    return result;
  }, [content, highlights]);

  const activeHighlight = useMemo(() => {
    if (activeIdx === null) return null;
    return segments.find((s) => s.index === activeIdx)?.highlight ?? null;
  }, [activeIdx, segments]);

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-neutral-300 bg-[#F5F5F5] p-4 text-sm leading-relaxed text-[#0B0B0B] whitespace-pre-wrap break-words">
        {segments.map((seg, i) => {
          if (!seg.highlight || seg.index === undefined) {
            return <span key={i}>{seg.text}</span>;
          }
          const style = TACTIC_STYLES[seg.highlight.tactic];
          const isSelected = activeIdx === seg.index;
          return (
            <button
              key={i}
              type="button"
              onMouseEnter={() => setActiveIdx(seg.index!)}
              onClick={() => setActiveIdx(seg.index!)}
              className={`mx-0.5 inline rounded px-1.5 py-0.5 text-left font-bold transition-all ${style.spanClass} ${
                isSelected ? "ring-2 ring-[#0B0B0B]" : ""
              }`}
              title={`${style.label[lang]}: ${seg.highlight.reason}`}
            >
              {seg.text}
            </button>
          );
        })}
      </div>

      {activeHighlight && (
        <div
          className={`flex items-start gap-2.5 rounded-2xl border p-3.5 text-xs ${
            TACTIC_STYLES[activeHighlight.tactic].chipClass
          }`}
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-extrabold">
              {TACTIC_STYLES[activeHighlight.tactic].label[lang]} —{" "}
              <span className="font-mono text-[11px] opacity-85">
                &ldquo;{activeHighlight.text}&rdquo;
              </span>
            </p>
            <p className="mt-0.5 leading-relaxed">{activeHighlight.reason}</p>
          </div>
        </div>
      )}

      {highlights.length > 0 && (
        <p className="text-[11px] font-medium text-neutral-500">
          {lang === "hi"
            ? "हर हाइलाइट किए गए हिस्से पर टैप या होवर करके उसकी ठगी चाल समझें।"
            : "Hover or tap any highlighted span to inspect its psychological tactic and reason."}
        </p>
      )}
    </div>
  );
}
