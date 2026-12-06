import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import recoveryData from "@/data/recovery.json";
import { maskSensitiveData } from "@/lib/detection/masker";

const RecoverySummaryRequestSchema = z.object({
  incidents: z.array(z.string()).min(1, "Select at least one incident"),
  amount: z.string().max(40).optional(),
  time: z.string().max(40).optional(),
  details: z.string().max(600).optional(),
  scamType: z.string().max(80).optional(),
  lang: z.enum(["en", "hi"]).optional(),
});

const INCIDENT_LABELS = new Map(
  recoveryData.incidents.map((inc) => [inc.id, inc.label]),
);

function buildDeterministicSummary(params: {
  incidents: string[];
  amount?: string;
  time?: string;
  details?: string;
  scamType?: string;
  lang: "en" | "hi";
}): string {
  const incidentDescriptions = params.incidents
    .map((id) => INCIDENT_LABELS.get(id)?.[params.lang] ?? id.replace(/_/g, " "))
    .join(", ");

  const amountText = params.amount?.trim() ? `₹${params.amount.trim()}` : "Not specified / Nil";
  const timeText = params.time?.trim() || "Not specified";
  const detailsText = params.details?.trim() || "None provided";
  const scamLabel = params.scamType?.trim()
    ? params.scamType.replace(/_/g, " ")
    : "Cyber Financial / Phishing Fraud";

  if (params.lang === "hi") {
    return [
      "सेवा में,",
      "राष्ट्रीय साइबर अपराध रिपोर्टिंग पोर्टल (cybercrime.gov.in) / हेल्पलाइन 1930",
      "",
      `विषय: ऑनलाइन धोखाधड़ी (${scamLabel}) की तत्काल शिकायत व राशि फ्रीज अनुरोध`,
      "",
      `क्या हुआ: ${incidentDescriptions}`,
      `अनुमानित समय: ${timeText}`,
      `नुकसान की राशि: ${amountText}`,
      `संदिग्ध विवरण (नंबर / UPI ID / लिंक): ${detailsText}`,
      "",
      "महोदय/महोदया,",
      "मैं उपरोक्त साइबर धोखाधड़ी की रिपोर्ट दर्ज करा रहा/रही हूं। कृपया गोल्डन आवर नियमों के तहत संबंधित बैंक/UPI खातों की जांच कर लेनदेन फ्रीज (Lien) करने की कृपा करें। मेरे पास सभी स्क्रीनशॉट और ट्रांजैक्शन संदर्भ (UTR) सुरक्षित हैं।",
    ].join("\n");
  }

  return [
    "To: National Cyber Crime Reporting Portal (cybercrime.gov.in) / Helpline 1930",
    `Subject: Urgent Cyber Fraud Complaint (${scamLabel}) — Request for Transaction Lien / Freeze`,
    "",
    `Incident Category: ${incidentDescriptions}`,
    `Time Elapsed Since Incident: ${timeText}`,
    `Approximate Financial Loss: ${amountText}`,
    `Suspect Identifier (Phone / UPI ID / URL): ${detailsText}`,
    "",
    "Complaint Description:",
    `I am reporting an incident involving ${incidentDescriptions} occurring approximately ${timeText} ago. The suspected fraudster used the identifier/link noted above${params.amount?.trim() ? ` resulting in a loss of ₹${params.amount.trim()}` : ""}. Please initiate immediate Golden Hour action to trace and freeze any linked beneficiary accounts. Supporting screenshots and UTR/transaction references are preserved for verification.`,
  ].join("\n");
}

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

  const parsed = RecoverySummaryRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please select at least one incident" },
      { status: 400 },
    );
  }

  const { incidents, amount, time, details, scamType } = parsed.data;
  const lang = parsed.data.lang ?? "en";

  const deterministic = buildDeterministicSummary({
    incidents,
    amount,
    time,
    details,
    scamType,
    lang,
  });

  // If Gemini is configured and user did not ask to preserve raw suspect details through LLM,
  // mask PII before calling Gemini; otherwise return the crisp deterministic NCRP template directly.
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json({ summary: deterministic, engine: "template" });
  }

  try {
    const maskedDetails = details ? maskSensitiveData(details).masked : "Not provided";
    const incidentText = incidents
      .map((id) => INCIDENT_LABELS.get(id)?.en ?? id)
      .join(", ");

    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: [
        `Draft a concise, formal complaint summary (under 150 words) ready to paste into India's National Cyber Crime Reporting Portal (cybercrime.gov.in) in ${lang === "hi" ? "Hindi" : "English"}.`,
        `Incidents: ${incidentText}`,
        `Suspected Scam Type: ${scamType ?? "Cyber Fraud"}`,
        `Time Elapsed: ${time ?? "Not specified"}`,
        `Amount Lost (INR): ${amount ? `Rs ${amount}` : "None / Not specified"}`,
        `Masked Suspect Details: ${maskedDetails}`,
        "Include a placeholder '[Insert 12-digit UTR / Bank Ref here]' if payment occurred. Do not invent facts.",
      ].join("\n"),
      config: {
        temperature: 0.2,
        abortSignal: AbortSignal.timeout(6000),
      },
    });

    const llmText = response.text?.trim();
    if (llmText && llmText.length > 40) {
      return NextResponse.json({ summary: llmText, engine: "gemini" });
    }
  } catch {
    // Fall back gracefully to deterministic NCRP template
  }

  return NextResponse.json({ summary: deterministic, engine: "template" });
}
