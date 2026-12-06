import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import scenariosData from "@/data/scenarios.json";
import type { ScenarioRecord } from "../route";

const SCENARIOS = scenariosData as ScenarioRecord[];

const CheckAnswerSchema = z.object({
  id: z.string().min(1),
  answer: z.enum(["scam", "safe"]),
});

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body" },
      { status: 400 },
    );
  }

  const parsed = CheckAnswerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid scenario check payload" },
      { status: 400 },
    );
  }

  const scenario = SCENARIOS.find((s) => s.id === parsed.data.id);
  if (!scenario) {
    return NextResponse.json({ error: "Scenario not found" }, { status: 404 });
  }

  const userSaidScam = parsed.data.answer === "scam";
  const correct = userSaidScam === scenario.is_scam;

  return NextResponse.json({
    id: scenario.id,
    correct,
    is_scam: scenario.is_scam,
    scam_type: scenario.scam_type,
    tactics: scenario.tactics,
    red_flags: scenario.red_flags,
    explanation: scenario.explanation,
  });
}
