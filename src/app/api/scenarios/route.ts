import { NextRequest, NextResponse } from "next/server";
import scenariosData from "@/data/scenarios.json";
import type { TacticName } from "@/types/verdict";

export interface ScenarioRecord {
  id: string;
  difficulty: "easy" | "tricky" | "expert";
  is_scam: boolean;
  scam_type: string;
  channel: string;
  sender: string;
  message: string;
  tactics: TacticName[];
  red_flags: { en: string[]; hi: string[] };
  explanation: { en: string; hi: string };
}

const SCENARIOS = scenariosData as ScenarioRecord[];

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export async function GET(request: NextRequest) {
  const level = request.nextUrl.searchParams.get("level")?.toLowerCase() ?? "all";

  const pool =
    level === "easy" || level === "tricky" || level === "expert"
      ? SCENARIOS.filter((s) => s.difficulty === level)
      : SCENARIOS;

  const picked = shuffle(pool)
    .slice(0, 5)
    .map((s) => ({
      id: s.id,
      difficulty: s.difficulty,
      channel: s.channel,
      sender: s.sender,
      message: s.message,
    }));

  return NextResponse.json({ scenarios: picked });
}
