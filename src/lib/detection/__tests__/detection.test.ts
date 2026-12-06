import assert from "node:assert/strict";
import test from "node:test";
import { hashContent, maskSensitiveData } from "../masker";
import { capturePageSnapshot } from "../pageSnapshot";
import { evaluateRules } from "../ruleEngine";
import {
  analyzeUrls,
  isSafePublicHttpUrl,
  levenshteinDistance,
  normalizeHomoglyphs,
} from "../urlAnalyzer";

test("masker redacts OTPs, cards, Aadhaar, and phone numbers while preserving URLs and brands", () => {
  const input =
    "Dear SBI customer, OTP 482910 for card 4532-1234-5678-9012 and Aadhaar 9876 5432 1098. Call +91 9876543210 or visit https://sbi-kyc-update.xyz/verify?id=1234567890";

  const { masked, redactedCount } = maskSensitiveData(input);

  assert.equal(redactedCount, 4);
  assert.ok(!masked.includes("482910"));
  assert.ok(!masked.includes("4532-1234-5678-9012"));
  assert.ok(!masked.includes("9876 5432 1098"));
  assert.ok(!masked.includes("9876543210"));
  assert.ok(masked.includes("SBI"));
  assert.ok(masked.includes("OTP [OTP_REDACTED]"));
  assert.ok(masked.includes("https://sbi-kyc-update.xyz/verify?id=1234567890"));

  const hashA = hashContent("text", masked);
  const hashB = hashContent("TEXT", `  ${masked}  `);
  assert.equal(hashA.length, 64);
  assert.equal(hashA, hashB);
});

test("urlAnalyzer detects obfuscated URLs, homoglyph brand spoofing, and official domains", async () => {
  assert.equal(normalizeHomoglyphs("arnaz0n"), "amazon");
  assert.equal(normalizeHomoglyphs("sb1-y0n0", "i"), "sbi-yono");
  assert.equal(levenshteinDistance("hdfcbank", "hdfcbnk"), 1);

  const spoofRes = await analyzeUrls(
    "Update KYC at hxxp://sb1-kyc-update[.]xyz/login or download http://103.21.244.10/CashFast.apk or bit.ly/kyc-now",
    { skipNetwork: true },
  );

  assert.equal(spoofRes.hasSuspiciousUrl, true);
  assert.equal(spoofRes.hasOfficialOnly, false);
  assert.ok(spoofRes.signals.some((s) => s.name === "brand_spoofing"));
  assert.ok(spoofRes.signals.some((s) => s.name === "ip_literal_url"));
  assert.ok(spoofRes.signals.some((s) => s.name === "apk_download_url"));
  assert.ok(spoofRes.signals.some((s) => s.name === "url_shortener"));

  const officialRes = await analyzeUrls(
    "Visit https://onlinesbi.sbi or https://www.hdfcbank.com for details.",
    { skipNetwork: true },
  );

  assert.equal(officialRes.hasOfficialOnly, true);
  assert.equal(officialRes.hasSuspiciousUrl, false);
  assert.ok(
    officialRes.signals.every((s) => s.name === "official_brand_domain"),
  );
});

test("urlAnalyzer handles mocked RDAP (<30 days high risk & failure unknown) and Safe Browsing", async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.SAFE_BROWSING_KEY;
  process.env.SAFE_BROWSING_KEY = "test-sb-key";

  const recentDate = new Date(Date.now() - 5 * 86_400_000).toISOString();

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const urlStr = String(input);
    if (urlStr.includes("rdap.org/domain/fresh-scam.xyz")) {
      return new Response(
        JSON.stringify({
          events: [{ eventAction: "registration", eventDate: recentDate }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (urlStr.includes("safebrowsing.googleapis.com")) {
      return new Response(
        JSON.stringify({
          matches: [
            {
              threatType: "SOCIAL_ENGINEERING",
              threat: { url: "https://fresh-scam.xyz/kyc" },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    throw new Error("Simulated RDAP timeout");
  }) as typeof fetch;

  try {
    const res = await analyzeUrls("https://fresh-scam.xyz/kyc");
    const ageSignal = res.signals.find((s) => s.name === "domain_age_days");
    const sbSignal = res.signals.find((s) => s.name === "safe_browsing_match");

    assert.ok(ageSignal);
    assert.equal(ageSignal.severity, "high");
    assert.equal(typeof ageSignal.value, "number");
    assert.ok(Number(ageSignal.value) < 30);
    assert.ok(sbSignal);
    assert.equal(sbSignal.source, "safebrowsing");

    const unknownRes = await analyzeUrls("https://unreachable-tld.click/test");
    const unknownAge = unknownRes.signals.find(
      (s) => s.name === "domain_age_days",
    );
    assert.equal(unknownAge?.value, "unknown");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) {
      delete process.env.SAFE_BROWSING_KEY;
    } else {
      process.env.SAFE_BROWSING_KEY = originalKey;
    }
  }
});

const INDIAN_SCAMS: Array<{
  label: string;
  expectedType: string;
  type: "text" | "url" | "email";
  content: string;
}> = [
  {
    label: "1. Fake KYC SMS with Hinglish + spoofed SBI link",
    expectedType: "fake_kyc_sms",
    type: "text",
    content:
      "Dear Customer, aapka SBI YONO khata band ho jayega today! Turant PAN KYC update karein at https://sbi-kyc-update.xyz within 24 hours.",
  },
  {
    label: "2. UPI collect & QR refund trap",
    expectedType: "upi_collect_refund",
    type: "text",
    content:
      "Congratulations! Your PhonePe cashback refund of Rs 4,999 is ready. Scan this QR code and enter your UPI PIN to receive the amount immediately.",
  },
  {
    label: "3. Digital arrest CBI/TRAI extortion",
    expectedType: "digital_arrest",
    type: "text",
    content:
      "URGENT: Your Aadhaar is linked to a money laundering parcel seized by CBI cyber police. You are under digital arrest. Stay on the video call and do not tell anyone.",
  },
  {
    label: "4. Courier customs hold fraud",
    expectedType: "courier_customs_fraud",
    type: "text",
    content:
      "India Post: Your parcel is held at customs due to incomplete address. Pay Rs 29 redelivery fee within 12 hours at https://indiapost-track.top/pay",
  },
  {
    label: "5. Part-time YouTube task Telegram job scam",
    expectedType: "part_time_task_job",
    type: "text",
    content:
      "Work from home! Earn Rs 5,000 daily by doing YouTube like and hotel review tasks. Message our Telegram HR now, only 5 slots left today!",
  },
  {
    label: "6. Electricity bill disconnection threat (Hinglish + personal mobile)",
    expectedType: "electricity_bill_threat",
    type: "text",
    content:
      "Dear consumer, aapki bijli kat jayegi at 9:30 PM tonight because previous month bill was not updated. Turant call officer +91 9876543210.",
  },
  {
    label: "7. KBC lottery prize scam",
    expectedType: "lottery_prize_scam",
    type: "text",
    content:
      "Congratulations you won Rs 25 lakh in KBC Lucky Draw! Pay Rs 4,500 GST fee and processing fee to claim your prize on WhatsApp.",
  },
  {
    label: "8. Instant loan app APK harassment lure",
    expectedType: "loan_app_harassment",
    type: "text",
    content:
      "Pre-approved instant loan Rs 50,000 with no CIBIL check in 5 minutes! Download CashFast.apk now from https://quickloan-app.vip/CashFast.apk",
  },
  {
    label: "9. Fake customer care + AnyDesk remote access",
    expectedType: "fake_customer_care",
    type: "text",
    content:
      "To get your pending bank refund from our customer care helpline, call +91 9123456789 and install AnyDesk QuickSupport immediately.",
  },
  {
    label: "10. Fake SEBI investment trading group + email sender mismatch",
    expectedType: "investment_trading_group",
    type: "email",
    content:
      "From: HDFC Securities VIP Desk <alerts.hdfcvip@gmail.com>\nJoin our SEBI registered tips VIP trading group for guaranteed returns and upper circuit IPO allotment. Pay profit tax to unlock withdrawal.",
  },
];

for (const sample of INDIAN_SCAMS) {
  test(`detects Indian scam: ${sample.label}`, async () => {
    const urlResult = await analyzeUrls(sample.content, { skipNetwork: true });
    const ruleResult = evaluateRules(sample.content, urlResult, sample.type);

    assert.ok(
      ruleResult.baseScore >= 55,
      `Expected baseScore >= 55 for "${sample.label}", got ${ruleResult.baseScore}`,
    );
    assert.equal(ruleResult.matchedScamType, sample.expectedType);
    assert.ok(ruleResult.signals.length > 0);
    assert.ok(ruleResult.candidateHighlights.length > 0);

    // Enforce Substring Integrity on every highlight
    for (const h of ruleResult.candidateHighlights) {
      assert.ok(
        sample.content.includes(h.text),
        `Highlight "${h.text}" is not an exact substring of input`,
      );
    }
  });
}

const LEGITIMATE_MESSAGES: Array<{ label: string; content: string }> = [
  {
    label: "1. Standard SBI debit alert with official sbi.co.in",
    content:
      "Your A/c XX1234 is debited for Rs.1,500.00 on 06-12-26 via UPI Ref 412345678901. Avl Bal: Rs.24,350.00. If not done by you, call 1800112211 or visit https://sbi.co.in -SBI",
  },
  {
    label: "2. Standard HDFC credit alert",
    content:
      "INR 12,500.00 credited to HDFC Bank A/c XX5678 on 06-12-26 by NEFT Ref 9988776655. Available balance is Rs.48,900.00. Check https://www.hdfcbank.com for details.",
  },
  {
    label: "3. Genuine bank / Amazon Pay transaction OTP",
    content:
      "548291 is your OTP for Amazon Pay transaction of Rs 799. Do not share this OTP with anyone. Valid for 10 mins.",
  },
  {
    label: "4. Genuine BlueDart delivery OTP SMS",
    content:
      "BlueDart: Your shipment AWB 702918231 is out for delivery today. Share delivery OTP 4912 with our executive upon receiving your parcel.",
  },
  {
    label: "5. Genuine PhonePe UPI payment confirmation",
    content:
      "Paid Rs. 350.00 to Swiggy via PhonePe UPI. Txn ID: T261206112233. Bank Ref: 634011223344.",
  },
];

for (const sample of LEGITIMATE_MESSAGES) {
  test(`does not false-positive on legitimate message: ${sample.label}`, async () => {
    const urlResult = await analyzeUrls(sample.content, { skipNetwork: true });
    const ruleResult = evaluateRules(sample.content, urlResult, "text");

    assert.ok(
      ruleResult.baseScore < 25,
      `Expected baseScore < 25 for legitimate "${sample.label}", got ${ruleResult.baseScore} (signals: ${JSON.stringify(ruleResult.signals)})`,
    );
  });
}

test("detects conversational OTP/KYC and parcel-stuck scams without false-positiving delivery OTPs", async () => {
  const otpKycScam = "Hey send me your OTP to verify your Paytm KYC urgently";
  const otpUrlRes = await analyzeUrls(otpKycScam, { skipNetwork: true });
  const otpRuleRes = evaluateRules(otpKycScam, otpUrlRes, "text");
  assert.ok(
    otpRuleRes.baseScore >= 55,
    `Expected conversational OTP/KYC scam >= 55, got ${otpRuleRes.baseScore}`,
  );

  const parcelScam = "Your parcel is stuck at warehouse, pay Rs 50 fee to release";
  const parcelUrlRes = await analyzeUrls(parcelScam, { skipNetwork: true });
  const parcelRuleRes = evaluateRules(parcelScam, parcelUrlRes, "text");
  assert.ok(
    parcelRuleRes.baseScore >= 40,
    `Expected parcel-stuck fee scam >= 40, got ${parcelRuleRes.baseScore}`,
  );
});

test("detects PayPal-style phishing email with account limited, 24 hours, and lookalike sender domain", async () => {
  const paypalPhish =
    "From: services@paypal-accounts.com\nYour PayPal account is limited, You have 24 hours to solve the problem or your account will be permanently disabled.";
  const urlRes = await analyzeUrls(paypalPhish, { skipNetwork: true });
  const ruleRes = evaluateRules(paypalPhish, urlRes, "email");

  assert.ok(
    ruleRes.baseScore >= 70,
    `Expected PayPal phishing email >= 70, got ${ruleRes.baseScore}`,
  );
  assert.ok(
    ruleRes.signals.some((s) => s.name === "email_sender_mismatch"),
  );
});

test("urlAnalyzer traces multi-hop 3xx redirects, enforces SSRF blocks, and capturePageSnapshot handles mocked preview", async () => {
  assert.equal(isSafePublicHttpUrl("http://127.0.0.1:8080/admin"), false);
  assert.equal(isSafePublicHttpUrl("http://169.254.169.254/latest/meta-data"), false);
  assert.equal(isSafePublicHttpUrl("http://localhost:3000"), false);
  assert.equal(isSafePublicHttpUrl("http://192.168.1.1/router"), false);
  assert.equal(isSafePublicHttpUrl("https://bit.ly/3xYz"), true);

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const urlStr = String(input);
    if (urlStr === "https://bit.ly/fake-kyc") {
      return new Response(null, {
        status: 301,
        headers: { Location: "https://hop-relay.click/go" },
      });
    }
    if (urlStr === "https://hop-relay.click/go") {
      return new Response(null, {
        status: 302,
        headers: { Location: "https://sbi-kyc-trap.xyz/login" },
      });
    }
    if (urlStr === "https://sbi-kyc-trap.xyz/login") {
      return new Response(null, { status: 200 });
    }
    if (urlStr.startsWith("https://api.microlink.io/")) {
      return new Response(
        JSON.stringify({
          status: "success",
          data: {
            title: "SBI KYC Update",
            screenshot: { url: "https://cdn.microlink.io/shot.png" },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    throw new Error("Simulated RDAP offline");
  }) as typeof fetch;

  try {
    const res = await analyzeUrls("https://bit.ly/fake-kyc");
    assert.equal(res.urls.length, 1);
    assert.deepEqual(res.urls[0].redirectChain, [
      "https://bit.ly/fake-kyc",
      "https://hop-relay.click/go",
      "https://sbi-kyc-trap.xyz/login",
    ]);
    assert.equal(res.urls[0].finalUrl, "https://sbi-kyc-trap.xyz/login");
    assert.ok(
      res.signals.some((s) => s.name === "redirect_hops" && s.value === 2),
    );
    assert.ok(
      res.signals.some(
        (s) =>
          s.name === "redirect_destination" && s.value === "sbi-kyc-trap.xyz",
      ),
    );
    assert.ok(res.signals.some((s) => s.name === "brand_spoofing"));

    const snap = await capturePageSnapshot("https://sbi-kyc-trap.xyz/login");
    assert.deepEqual(snap, {
      target_url: "https://sbi-kyc-trap.xyz/login",
      image_url: "https://cdn.microlink.io/shot.png",
      title: "SBI KYC Update",
    });

    const ssrfSnap = await capturePageSnapshot("http://127.0.0.1:3000/secret");
    assert.equal(ssrfSnap, undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
