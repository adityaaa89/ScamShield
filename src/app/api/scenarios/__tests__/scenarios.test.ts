import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import scenariosData from "../../../../data/scenarios.json";
import { POST as postRecoverySummary } from "../../recovery-summary/route";
import { POST as checkScenario } from "../check/route";
import { GET as getScenarios } from "../route";

test("scenarios.json contains 40 scenarios (25 scams, 15 legitimate) with safe domains", () => {
  assert.equal(scenariosData.length, 40);
  const scams = scenariosData.filter((s) => s.is_scam);
  const legit = scenariosData.filter((s) => !s.is_scam);
  assert.equal(scams.length, 25);
  assert.equal(legit.length, 15);

  for (const s of scenariosData) {
    assert.ok(s.id && s.message && s.explanation.en && s.explanation.hi);
    if (s.is_scam) {
      assert.ok(!s.message.includes(".xyz"));
      assert.ok(!s.message.includes(".top"));
    }
  }
});

test("GET /api/scenarios returns 5 scenarios without leaking answers and POST /api/scenarios/check grades them", async () => {
  const req = new NextRequest("http://localhost:3000/api/scenarios?level=expert");
  const res = await getScenarios(req);
  assert.equal(res.status, 200);

  const json = (await res.json()) as {
    scenarios: Array<Record<string, unknown>>;
  };
  assert.equal(json.scenarios.length, 5);

  for (const item of json.scenarios) {
    assert.equal(item.difficulty, "expert");
    assert.equal("is_scam" in item, false);
    assert.equal("red_flags" in item, false);
    assert.equal("explanation" in item, false);
  }

  const checkReq = new NextRequest("http://localhost:3000/api/scenarios/check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: "sc_01", answer: "scam" }),
  });
  const checkRes = await checkScenario(checkReq);
  assert.equal(checkRes.status, 200);
  const checkJson = (await checkRes.json()) as {
    correct: boolean;
    is_scam: boolean;
    scam_type: string;
  };
  assert.equal(checkJson.correct, true);
  assert.equal(checkJson.is_scam, true);
  assert.equal(checkJson.scam_type, "fake_kyc_sms");
});

test("POST /api/recovery-summary returns formal NCRP complaint summary and validates input", async () => {
  const badReq = new NextRequest("http://localhost:3000/api/recovery-summary", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ incidents: [] }),
  });
  const badRes = await postRecoverySummary(badReq);
  assert.equal(badRes.status, 400);

  const okReq = new NextRequest("http://localhost:3000/api/recovery-summary", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      incidents: ["paid_upi_bank", "shared_otp_card"],
      amount: "12000",
      time: "15–60 mins",
      details: "fraud@ybl",
      lang: "en",
    }),
  });
  const okRes = await postRecoverySummary(okReq);
  assert.equal(okRes.status, 200);
  const okJson = (await okRes.json()) as { summary: string };
  assert.ok(okJson.summary.includes("1930"));
  assert.ok(okJson.summary.includes("12000"));
});
