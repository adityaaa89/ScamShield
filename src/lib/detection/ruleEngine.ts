import brandsData from "../../data/brands.json";
import playbookData from "../../data/playbook.json";
import type {
  InputType,
  Severity,
  TacticName,
  VerdictHighlight,
  VerdictSignal,
  VerdictTacticCount,
} from "../../types/verdict";
import type { BrandEntry, UrlAnalysisResult } from "./urlAnalyzer";

export interface PlaybookEntry {
  id: string;
  title: { en: string; hi: string };
  summary: { en: string; hi: string };
  primary_tactics: TacticName[];
  red_flags: { en: string[]; hi: string[] };
  regex_triggers: string[];
  sender_patterns: string[];
  sample_example: string;
  actions: Array<{ step: { en: string; hi: string }; priority: number }>;
}

export interface RuleEngineResult {
  baseScore: number;
  matchedScamType: string;
  signals: VerdictSignal[];
  candidateHighlights: VerdictHighlight[];
  tactics: VerdictTacticCount[];
}

interface HeuristicRule {
  name: string;
  pattern: RegExp;
  points: number;
  severity: Severity;
  tactic: TacticName;
  reason: string;
  scamTypeHint?: string;
}

const PLAYBOOK = playbookData as PlaybookEntry[];
const BRANDS = brandsData as BrandEntry[];

const FREE_WEBMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.in",
  "ymail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "rediffmail.com",
  "proton.me",
  "protonmail.com",
  "gmx.com",
]);

const HEURISTIC_RULES: HeuristicRule[] = [
  // Remote access tools
  {
    name: "remote_access_tool",
    pattern:
      /\b(anydesk|teamviewer|quicksupport|rustdesk|ammyy|screen\s*share)\b/i,
    points: 35,
    severity: "high",
    tactic: "authority",
    reason: "Asks to install remote-access or screen-sharing software.",
    scamTypeHint: "fake_customer_care",
  },
  // APK install lures
  {
    name: "apk_install_lure",
    pattern:
      /\b(?:download|install|open)\b[^.\n]{0,35}\.apk\b|\b[a-z0-9_-]{3,40}\.apk\b/i,
    points: 32,
    severity: "high",
    tactic: "urgency",
    reason: "Pushes an unverified .apk Android app outside the Play Store.",
    scamTypeHint: "loan_app_harassment",
  },
  // UPI PIN / QR to receive money trap
  {
    name: "upi_pin_receive_trap",
    pattern:
      /\b(?:enter|type|put|share)\s+(?:your\s+)?(?:upi\s*)?pin\b[^.\n]{0,45}\b(?:receive|get|claim|refund|cashback|credit)\b|\bscan\s+(?:this\s+)?qr\b[^.\n]{0,45}\b(?:receive|get|claim|refund|cashback|win)\b/i,
    points: 38,
    severity: "high",
    tactic: "reward",
    reason: "Claims you must enter a UPI PIN or scan a QR code to receive money.",
    scamTypeHint: "upi_collect_refund",
  },
  // Digital arrest / law enforcement / isolation
  {
    name: "digital_arrest_authority",
    pattern:
      /\b(digital\s*arrest|under\s*surveillance|narcotics\s*(?:bureau|department)|enforcement\s*directorate|money\s*laundering|arrest\s*warrant|cbi\s*(?:officer|cyber)|supreme\s*court\s*notice)\b/i,
    points: 38,
    severity: "high",
    tactic: "fear",
    reason: "Uses fake law-enforcement, CBI, or digital-arrest intimidation.",
    scamTypeHint: "digital_arrest",
  },
  {
    name: "isolation_secrecy_pressure",
    pattern:
      /\b(do\s+not\s+(?:tell|inform)\s+(?:anyone|family|friends|police)|stay\s+on\s+(?:the\s+)?(?:video|call|camera)|keep\s+(?:this|it)\s+(?:strictly\s+)?confidential|do\s+not\s+disconnect\s+(?:the\s+)?call)\b/i,
    points: 28,
    severity: "high",
    tactic: "isolation",
    reason: "Pressures you into secrecy or staying isolated on a live call.",
    scamTypeHint: "digital_arrest",
  },
  // Urgency & account/service threats
  {
    name: "urgent_disconnection_block",
    pattern:
      /\b((?:will\s+be\s+)?(?:permanently\s+)?(?:blocked|suspended|deactivated|disconnected|disabled|frozen|terminated)\s*(?:today|tonight|within\s+\d+\s*(?:hours?|hrs?|minutes?|mins?)|immediately)?|(?:account|card|profile)\s+(?:is|has\s+been)\s+(?:limited|restricted|locked|disabled|suspended)|9:?30\s*pm\s*(?:tonight)?|last\s+warning|final\s+(?:notice|warning))\b/i,
    points: 28,
    severity: "high",
    tactic: "fear",
    reason: "Threatens account limitation, suspension, or permanent disabling.",
  },
  {
    name: "loan_extortion_blackmail",
    pattern:
      /\b(morphed\s*(?:photos?|images?|videos?)|send\s+(?:your\s+)?(?:morphed\s+)?(?:photos?|images?)\s+to\s+(?:all\s+)?(?:your\s+)?contacts|repay\s+within\s+7\s+days)\b/i,
    points: 42,
    severity: "high",
    tactic: "fear",
    reason: "Threatens contact-list extortion or morphed imagery typical of illegal loan apps.",
    scamTypeHint: "loan_app_harassment",
  },
  {
    name: "urgency_phrase",
    pattern:
      /\b((?:within|have|in)\s+(?:24|12|2|48)\s*hours?|act\s+now|urgent\s+action\s+required|immediately|hurry\s+up|limited\s+slots?\s+(?:left|today)|expires?\s+today)\b/i,
    points: 18,
    severity: "medium",
    tactic: "urgency",
    reason: "Creates artificial time pressure to rush your decision.",
  },
  // Hinglish triggers
  {
    name: "hinglish_threat_urgency",
    pattern:
      /\b(khata\s*band|account\s*band|bijli\s*ka?a?t|turant|abhi\s+(?:karein|update|click)|kyc\s+nahi|giraftari|police\s+case|aaj\s+raat|sampark\s+karein|link\s+par\s+click)\b/i,
    points: 26,
    severity: "high",
    tactic: "urgency",
    reason: "Uses high-pressure Hinglish scam threat or urgency phrasing.",
  },
  {
    name: "hinglish_reward_lure",
    pattern:
      /\b(inaam|lakh\s+jeeta|crore\s+jeeta|ghar\s+baithe\s+(?:kamayein|kamao)|paise\s+bhejein)\b/i,
    points: 24,
    severity: "high",
    tactic: "reward",
    reason: "Uses Hinglish prize, lottery, or easy-money lure phrasing.",
  },
  // Sensitive credential / advance-fee requests
  {
    name: "credential_otp_pin_request",
    pattern:
      /(?<!\bnot\s)(?<!\bnever\s)\b(share|send|give|tell|provide|enter|type|verify|confirm)\s+(?:me\s+|us\s+)?(?:your\s+|the\s+)?(?:\d[\s-]?digit\s+)?(?!delivery\s+otp\b)(otp|cvv|atm\s*pin|mpin|upi\s*pin|netbanking\s*password|kyc\s*details|card\s*number)\b/i,
    points: 35,
    severity: "high",
    tactic: "authority",
    reason: "Requests sensitive banking credentials such as OTP, PIN, CVV, or password.",
    scamTypeHint: "fake_kyc_sms",
  },
  {
    name: "kyc_verify_request",
    pattern:
      /\b(verify|update|complete|renew)\s+(?:your\s+)?(?:[a-z]+\s+){0,2}(?:kyc|re-?kyc|pan\s*card)\b/i,
    points: 30,
    severity: "high",
    tactic: "authority",
    reason: "Asks you to verify or update KYC outside your official bank app.",
    scamTypeHint: "fake_kyc_sms",
  },
  {
    name: "parcel_stuck_fee",
    pattern:
      /\b(parcel|package|consignment|shipment)\b[^.\n]{0,45}\b(stuck|held|hold|pending)\b[^.\n]{0,45}\b(pay|rs\.?|inr|₹|fee)\b/i,
    points: 44,
    severity: "high",
    tactic: "urgency",
    reason: "Claims a parcel is stuck and pressures you to pay a fee.",
    scamTypeHint: "courier_customs_fraud",
  },
  {
    name: "advance_fee_lure",
    pattern:
      /\b(processing\s*fee|gst\s*(?:fee|charge)|clearance\s*fee|redelivery\s*fee|customs\s*(?:duty|fee)|profit\s*tax|withdrawal\s*fee|security\s*deposit|prepaid\s*task)\b/i,
    points: 28,
    severity: "high",
    tactic: "reward",
    reason: "Demands an upfront fee, tax, or deposit to release a prize, parcel, or payout.",
  },
  // Unrealistic job / investment promises
  {
    name: "unrealistic_income_promise",
    pattern:
      /\b(earn\s*(?:rs\.?|inr|₹)?\s*\d[\d,]{2,6}\s*(?:daily|per\s*day|weekly)|guaranteed\s*(?:daily|weekly|monthly)?\s*returns?|upper\s*circuit|youtube\s*like\s*(?:and\s*subscribe)?|telegram\s*(?:hr|mentor|vip))\b/i,
    points: 26,
    severity: "high",
    tactic: "reward",
    reason: "Promises unrealistic guaranteed returns or easy daily task income.",
  },
  // Scarcity pressure
  {
    name: "scarcity_pressure",
    pattern:
      /\b(only\s+\d+\s+(?:slots?|seats?|winners?)\s+left|offer\s+valid\s+for\s+first\s+\d+|last\s+chance\s+to\s+claim)\b/i,
    points: 15,
    severity: "medium",
    tactic: "scarcity",
    reason: "Uses artificial scarcity to force fast action without verification.",
  },
];

const PERSONAL_MOBILE_CALLBACK_REGEX =
  /\b(?:call|contact|whatsapp|reach|dial|msg)\b[^.\n]{0,40}(?<!\d)((?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5})\b/i;

const INSTITUTIONAL_CONTEXT_REGEX =
  /\b(bank|sbi|hdfc|icici|axis|kotak|pnb|paytm|phonepe|gpay|upi|kyc|electricity|power|bijli|bescom|msedcl|tata\s*power|adani|courier|india\s*post|bluedart|delhivery|customs|cbi|police|trai|kbc|customer\s*care|helpline|refund)\b/i;

const LEGIT_TRANSACTION_MARKER_REGEX =
  /\b(a\/c\s*(?:xx|x+|\*+)?\d{2,4}|acct\s*(?:xx|x+|\*+)?\d{2,4}|ending\s+(?:with\s+)?\d{4}|avl\.?\s*bal|available\s+balance|debited\s+(?:for|by|with)|credited\s+(?:to|with)|txn\s*id|utr\s*(?:no)?|awb\s*(?:no)?|out\s+for\s+delivery|has\s+been\s+delivered|do\s+not\s+share\s+(?:this\s+)?otp\s+with\s+anyone|never\s+share\s+(?:your\s+)?otp|if\s+not\s+(?:done|initiated)\s+by\s+you|if\s+not\s+you|1800\d{6,8}|1860\d{6,8})\b/gi;

function findBrandMention(text: string): BrandEntry | undefined {
  const lower = text.toLowerCase();
  for (const brand of BRANDS) {
    for (const kw of brand.spoof_keywords) {
      const clean = kw.toLowerCase();
      if (clean.length <= 3) {
        const boundary = new RegExp(`(^|[^a-z0-9])${clean}([^a-z0-9]|$)`);
        if (boundary.test(lower)) return brand;
      } else if (lower.includes(clean)) {
        return brand;
      }
    }
  }
  return undefined;
}

const GLOBAL_BRAND_OFFICIAL_DOMAINS: Record<string, string[]> = {
  paypal: ["paypal.com", "paypal.in"],
  apple: ["apple.com", "icloud.com"],
  microsoft: ["microsoft.com", "live.com", "outlook.com"],
  netflix: ["netflix.com"],
  amazon: ["amazon.com", "amazon.in"],
  google: ["google.com"],
};

function checkEmailSenderMismatch(
  text: string,
): { matchedText: string; detail: string; brandName: string } | null {
  // 1. Check From: Display Name <user@domain.com> or Display Name <user@domain.com>
  const fromMatch =
    /(?:^|\n)from:\s*([^<\n]{2,80})<([a-z0-9._%+-]+@([a-z0-9.-]+\.[a-z]{2,}))>/i.exec(
      text,
    ) ??
    /([A-Za-z][A-Za-z0-9 .&-]{1,50})<([a-z0-9._%+-]+@([a-z0-9.-]+\.[a-z]{2,}))>/i.exec(
      text,
    );

  if (fromMatch) {
    const displayName = fromMatch[1].trim();
    const fullEmail = fromMatch[2].trim();
    const senderDomain = fromMatch[3].toLowerCase();

    const brand = findBrandMention(displayName);
    if (brand) {
      const isOfficialSender = brand.official_domains.some(
        (d) => senderDomain === d || senderDomain.endsWith(`.${d}`),
      );
      if (!isOfficialSender) {
        const isFreeWebmail = FREE_WEBMAIL_DOMAINS.has(senderDomain);
        return {
          matchedText: fromMatch[0].replace(/^\n/, "").trim(),
          detail: isFreeWebmail
            ? `${brand.name} display name sent from free webmail (${fullEmail})`
            : `${brand.name} display name does not match sender domain (${senderDomain})`,
          brandName: brand.name,
        };
      }
    }
  }

  // 2. Check any inline email address (e.g. services@paypal-accounts.com) for brand-lookalike domains
  const emailRegex = /[a-z0-9._%+-]+@([a-z0-9.-]+\.[a-z]{2,})/gi;
  let emailMatch: RegExpExecArray | null;
  while ((emailMatch = emailRegex.exec(text)) !== null) {
    const fullEmail = emailMatch[0];
    const domain = emailMatch[1].toLowerCase();

    for (const [brandKey, officialDomains] of Object.entries(
      GLOBAL_BRAND_OFFICIAL_DOMAINS,
    )) {
      if (domain.includes(brandKey)) {
        const isOfficial = officialDomains.some(
          (d) => domain === d || domain.endsWith(`.${d}`),
        );
        if (!isOfficial) {
          return {
            matchedText: fullEmail,
            detail: `Sender email domain (${domain}) mimics ${brandKey} instead of official ${officialDomains[0]}`,
            brandName: brandKey,
          };
        }
      }
    }

    const indianBrand = findBrandMention(domain.split(".").slice(0, -1).join("."));
    if (indianBrand) {
      const isOfficialIndian = indianBrand.official_domains.some(
        (d) => domain === d || domain.endsWith(`.${d}`),
      );
      if (!isOfficialIndian) {
        return {
          matchedText: fullEmail,
          detail: `Sender email domain (${domain}) mimics ${indianBrand.name}`,
          brandName: indianBrand.name,
        };
      }
    }
  }

  return null;
}

/**
 * Evaluates text, URL, or email content against the India scam playbook
 * and deterministic heuristics, returning a baseScore (0-100) and evidence.
 */
export function evaluateRules(
  text: string,
  urlAnalysis?: UrlAnalysisResult,
  _inputType: InputType = "text",
): RuleEngineResult {
  const signals: VerdictSignal[] = [];
  const candidateHighlights: VerdictHighlight[] = [];
  const seenHighlightText = new Set<string>();
  const tacticCounts = new Map<TacticName, number>();
  const scamTypeScores = new Map<string, number>();

  let score = 0;

  const addHighlight = (
    rawText: string,
    reason: string,
    tactic: TacticName,
  ) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    // Substring integrity: only keep exact case-sensitive substrings of source text
    if (!text.includes(trimmed)) return;
    const key = `${trimmed}::${tactic}`;
    if (seenHighlightText.has(key)) return;
    seenHighlightText.add(key);

    candidateHighlights.push({ text: trimmed, reason, tactic });
    tacticCounts.set(tactic, (tacticCounts.get(tactic) ?? 0) + 1);
  };

  // 1. Evaluate Playbook regex triggers
  for (const entry of PLAYBOOK) {
    let entryMatches = 0;
    for (const patternStr of entry.regex_triggers) {
      try {
        const rx = new RegExp(patternStr, "i");
        const match = rx.exec(text);
        if (match && match[0]) {
          entryMatches += 1;
          const primaryTactic = entry.primary_tactics[0] ?? "urgency";
          addHighlight(match[0], entry.title.en, primaryTactic);
        }
      } catch {
        // Skip invalid regex defensively
      }
    }
    if (entryMatches > 0) {
      const pts = entryMatches >= 2 ? 36 : 24;
      scamTypeScores.set(
        entry.id,
        (scamTypeScores.get(entry.id) ?? 0) + pts + entryMatches * 6,
      );
      score += pts;
      signals.push({
        name: `playbook_match_${entry.id}`,
        value: entryMatches,
        severity: entryMatches >= 2 ? "high" : "medium",
        source: "rules",
      });
    }
  }

  // 2. Evaluate Indian scam heuristic rules
  for (const rule of HEURISTIC_RULES) {
    const match = rule.pattern.exec(text);
    if (match && match[0]) {
      score += rule.points;
      signals.push({
        name: rule.name,
        value: match[0],
        severity: rule.severity,
        source: "rules",
      });
      addHighlight(match[0], rule.reason, rule.tactic);
      if (rule.scamTypeHint) {
        scamTypeScores.set(
          rule.scamTypeHint,
          (scamTypeScores.get(rule.scamTypeHint) ?? 0) + rule.points,
        );
      }
    }
  }

  // 3. Personal 10-digit mobile callback in institutional/utility/refund context
  const mobileCallback = PERSONAL_MOBILE_CALLBACK_REGEX.exec(text);
  if (mobileCallback && INSTITUTIONAL_CONTEXT_REGEX.test(text)) {
    score += 28;
    signals.push({
      name: "personal_mobile_callback",
      value: mobileCallback[1],
      severity: "high",
      source: "rules",
    });
    addHighlight(
      mobileCallback[0],
      "Official institutions do not ask you to call personal 10-digit mobile numbers.",
      "authority",
    );
    if (/electricity|power|bescom|msedcl|tata\s*power|adani/i.test(text)) {
      scamTypeScores.set(
        "electricity_bill_threat",
        (scamTypeScores.get("electricity_bill_threat") ?? 0) + 25,
      );
    } else if (/refund|customer\s*care|helpline/i.test(text)) {
      scamTypeScores.set(
        "fake_customer_care",
        (scamTypeScores.get("fake_customer_care") ?? 0) + 20,
      );
    }
  }

  // 4. Email display-name vs sender domain mismatch
  const emailMismatch = checkEmailSenderMismatch(text);
  if (emailMismatch) {
    score += 36;
    signals.push({
      name: "email_sender_mismatch",
      value: emailMismatch.detail,
      severity: "high",
      source: "rules",
    });
    addHighlight(emailMismatch.matchedText, emailMismatch.detail, "authority");
  }

  // 5. Integrate URL analyzer signals into baseScore and highlights
  if (urlAnalysis) {
    for (const sig of urlAnalysis.signals) {
      signals.push(sig);
      if (sig.name === "brand_spoofing") {
        score += 42;
      } else if (sig.name === "safe_browsing_match") {
        score += 50;
      } else if (sig.name === "ip_literal_url") {
        score += 35;
      } else if (sig.name === "apk_download_url") {
        score += 38;
        scamTypeScores.set(
          "loan_app_harassment",
          (scamTypeScores.get("loan_app_harassment") ?? 0) + 20,
        );
      } else if (sig.name === "domain_age_days" && sig.severity === "high") {
        score += 30;
      } else if (sig.name === "domain_age_days" && sig.severity === "medium") {
        score += 14;
      } else if (sig.name === "url_shortener") {
        score += 18;
      } else if (sig.name === "redirect_hops" && Number(sig.value) >= 2) {
        score += 8;
      } else if (sig.name === "suspicious_tld") {
        score += sig.severity === "high" ? 24 : 15;
      } else if (sig.name === "insecure_http_link") {
        score += 10;
      }
    }

    for (const u of urlAnalysis.urls) {
      if (
        !u.isOfficialDomain &&
        (u.spoofedBrand ||
          u.isIpLiteral ||
          u.isApkLink ||
          u.isShortener ||
          u.suspiciousTld ||
          u.safeBrowsingThreat)
      ) {
        const reason = u.spoofedBrand
          ? `Suspicious link impersonating ${u.spoofedBrand}.`
          : u.isApkLink
            ? "Direct .apk download link poses a malware risk."
            : u.isIpLiteral
              ? "Uses a raw IP address instead of a verified domain."
              : u.isShortener
                ? "Shortened link hides the true destination."
                : "Suspicious or untrusted external link.";
        addHighlight(u.raw, reason, u.spoofedBrand ? "authority" : "urgency");
      }
    }
  }

  // 6. Legitimate transactional dampening (prevents false positives on genuine alerts/OTPs)
  const legitMatches = text.match(LEGIT_TRANSACTION_MARKER_REGEX) ?? [];
  const hasHighRiskSignal = signals.some((s) => s.severity === "high");
  const hasSuspiciousUrl = urlAnalysis?.hasSuspiciousUrl ?? false;

  if (legitMatches.length > 0 && !hasHighRiskSignal && !hasSuspiciousUrl) {
    const dampening =
      legitMatches.length >= 2 || urlAnalysis?.hasOfficialOnly ? 25 : 15;
    score = Math.max(0, score - dampening);
    signals.push({
      name: "legitimate_transactional_pattern",
      value: legitMatches.length,
      severity: "low",
      source: "rules",
    });
  }

  // Determine closest scam_type
  let matchedScamType = "unknown";
  let topTypeScore = 0;
  for (const [typeId, typeScore] of scamTypeScores.entries()) {
    if (typeScore > topTypeScore) {
      topTypeScore = typeScore;
      matchedScamType = typeId;
    }
  }

  if (matchedScamType === "unknown" && urlAnalysis?.urls.some((u) => u.spoofedBrand)) {
    matchedScamType = "fake_kyc_sms";
  }

  const baseScore = Math.max(0, Math.min(100, Math.round(score)));
  const tactics: VerdictTacticCount[] = Array.from(tacticCounts.entries()).map(
    ([name, count]) => ({ name, count }),
  );

  return {
    baseScore,
    matchedScamType,
    signals,
    candidateHighlights,
    tactics,
  };
}
