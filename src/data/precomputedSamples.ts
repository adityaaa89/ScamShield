import type { InputType, VerdictResponse } from "../types/verdict";

export interface PrecomputedSample {
  id: string;
  label: { en: string; hi: string };
  type: InputType;
  content: string;
  verdict: VerdictResponse;
}

export const PRECOMPUTED_SAMPLES: PrecomputedSample[] = [
  {
    id: "fake_kyc_sms",
    label: {
      en: "Fake SBI KYC SMS",
      hi: "फर्जी SBI KYC SMS",
    },
    type: "text",
    content:
      "Dear Customer, your SBI YONO account will be blocked today due to pending PAN KYC. Update immediately at https://sbi-kyc-update.xyz/verify within 24 hours to avoid account freeze.",
    verdict: {
      verdict: "scam",
      risk_score: 94,
      confidence: "high",
      scam_type: "fake_kyc_sms",
      summary: {
        en: "This is a fake KYC phishing SMS impersonating State Bank of India. It threatens immediate account suspension and links to a spoofed .xyz domain instead of an official sbi.co.in website.",
        hi: "यह भारतीय स्टेट बैंक (SBI) के नाम पर एक नकली KYC फिशिंग SMS है। इसमें तुरंत खाता बंद करने की धमकी दी गई है और आधिकारिक sbi.co.in के बजाय एक फर्जी .xyz लिंक दिया गया है।",
      },
      highlights: [
        {
          text: "account will be blocked today",
          reason: "Threatens immediate account freeze to trigger panic.",
          tactic: "fear",
        },
        {
          text: "pending PAN KYC",
          reason: "Uses fake bank KYC authority to demand quick compliance.",
          tactic: "authority",
        },
        {
          text: "https://sbi-kyc-update.xyz/verify",
          reason: "Spoofed .xyz domain impersonating SBI (not official sbi.co.in).",
          tactic: "authority",
        },
        {
          text: "within 24 hours",
          reason: "Creates artificial urgency so you click without verifying.",
          tactic: "urgency",
        },
      ],
      signals: [
        {
          name: "brand_spoofing",
          value: "sbi-kyc-update.xyz mimics State Bank of India (SBI)",
          severity: "high",
          source: "url_heuristics",
        },
        {
          name: "suspicious_tld",
          value: ".xyz",
          severity: "high",
          source: "url_heuristics",
        },
        {
          name: "playbook_match_fake_kyc_sms",
          value: 2,
          severity: "high",
          source: "rules",
        },
      ],
      tactics: [
        { name: "authority", count: 2 },
        { name: "fear", count: 1 },
        { name: "urgency", count: 1 },
      ],
      actions: [
        { step: "Do not tap any link in the SMS or enter netbanking/OTP details.", priority: 1 },
        { step: "Open the official YONO SBI app directly to check if any KYC is pending.", priority: 2 },
        { step: "Report the SMS on Chakshu (sancharsaathi.gov.in) and block the sender.", priority: 3 },
      ],
      recovery_prompt: true,
      meta: {
        cached: false,
        latency_ms: 1,
        engine: "precomputed",
      },
    },
  },
  {
    id: "digital_arrest",
    label: {
      en: "Digital Arrest Notice",
      hi: "डिजिटल अरेस्ट धमकी",
    },
    type: "text",
    content:
      "URGENT NOTICE: Your Aadhaar is linked to a money laundering parcel seized by CBI & Customs. You are placed under digital arrest. Stay on WhatsApp video call for verification and do not inform anyone.",
    verdict: {
      verdict: "scam",
      risk_score: 98,
      confidence: "high",
      scam_type: "digital_arrest",
      summary: {
        en: "This is a classic 'Digital Arrest' extortion scam. Indian police, CBI, and Customs never arrest or interrogate citizens over WhatsApp video calls or demand secrecy.",
        hi: "यह एक क्लासिक 'डिजिटल अरेस्ट' वसूली ठगी है। भारतीय पुलिस, CBI या कस्टम विभाग कभी भी WhatsApp वीडियो कॉल पर गिरफ्तारी या पूछताछ नहीं करते और न ही किसी को न बताने का दबाव डालते हैं।",
      },
      highlights: [
        {
          text: "money laundering parcel seized by CBI & Customs",
          reason: "Invokes severe criminal accusations and law-enforcement authority to induce panic.",
          tactic: "fear",
        },
        {
          text: "digital arrest",
          reason: "'Digital arrest' does not exist under Indian law.",
          tactic: "authority",
        },
        {
          text: "Stay on WhatsApp video call",
          reason: "Keeps you under continuous psychological pressure on video.",
          tactic: "urgency",
        },
        {
          text: "do not inform anyone",
          reason: "Tries to isolate you from family or friends who would spot the scam.",
          tactic: "isolation",
        },
      ],
      signals: [
        {
          name: "digital_arrest_authority",
          value: "digital arrest",
          severity: "high",
          source: "rules",
        },
        {
          name: "isolation_secrecy_pressure",
          value: "do not inform anyone",
          severity: "high",
          source: "rules",
        },
        {
          name: "playbook_match_digital_arrest",
          value: 2,
          severity: "high",
          source: "rules",
        },
      ],
      tactics: [
        { name: "fear", count: 1 },
        { name: "authority", count: 1 },
        { name: "urgency", count: 1 },
        { name: "isolation", count: 1 },
      ],
      actions: [
        { step: "Disconnect the call immediately — no Indian agency conducts 'digital arrests'.", priority: 1 },
        { step: "Speak to a trusted family member right away to break the isolation.", priority: 2 },
        { step: "Report the caller number and screenshots at cybercrime.gov.in or dial 1930.", priority: 3 },
      ],
      recovery_prompt: true,
      meta: {
        cached: false,
        latency_ms: 1,
        engine: "precomputed",
      },
    },
  },
  {
    id: "part_time_task_job",
    label: {
      en: "WhatsApp Task Job Scam",
      hi: "WhatsApp पार्ट-टाइम जॉब ठगी",
    },
    type: "text",
    content:
      "Hello! Earn Rs 3,500 to Rs 7,000 daily from home by just liking YouTube videos and rating hotels. Only 4 slots left today! Message our Telegram HR to claim your Rs 200 bonus.",
    verdict: {
      verdict: "scam",
      risk_score: 90,
      confidence: "high",
      scam_type: "part_time_task_job",
      summary: {
        en: "This is a Telegram/WhatsApp 'prepaid task' job scam. Fraudsters pay a tiny Rs 200 bonus at first, then trap victims into depositing large sums for fake 'VIP merchant tasks'.",
        hi: "यह WhatsApp/Telegram 'प्रीपेड टास्क' जॉब ठगी है। ठग शुरू में ₹200 का छोटा बोनस देकर भरोसा जीतते हैं और फिर 'VIP टास्क' के नाम पर बड़ी रकम जमा करवाकर फंसा लेते हैं।",
      },
      highlights: [
        {
          text: "Earn Rs 3,500 to Rs 7,000 daily from home",
          reason: "Promises unrealistically high daily payouts for trivial clicks.",
          tactic: "reward",
        },
        {
          text: "liking YouTube videos and rating hotels",
          reason: "Classic pretext used by organized Telegram task-fraud rings.",
          tactic: "reward",
        },
        {
          text: "Only 4 slots left today",
          reason: "Uses artificial scarcity to rush you into messaging them.",
          tactic: "scarcity",
        },
        {
          text: "Message our Telegram HR",
          reason: "Moves victims onto anonymous Telegram groups to run prepaid deposits.",
          tactic: "urgency",
        },
      ],
      signals: [
        {
          name: "unrealistic_income_promise",
          value: "Earn Rs 3,500 to Rs 7,000 daily",
          severity: "high",
          source: "rules",
        },
        {
          name: "scarcity_pressure",
          value: "Only 4 slots left today",
          severity: "medium",
          source: "rules",
        },
        {
          name: "playbook_match_part_time_task_job",
          value: 1,
          severity: "medium",
          source: "rules",
        },
      ],
      tactics: [
        { name: "reward", count: 2 },
        { name: "scarcity", count: 1 },
        { name: "urgency", count: 1 },
      ],
      actions: [
        { step: "Do not reply or join the Telegram channel.", priority: 1 },
        { step: "Never pay any 'registration' or 'prepaid task' deposit to unlock earnings.", priority: 2 },
        { step: "Block and report the sender inside WhatsApp.", priority: 3 },
      ],
      recovery_prompt: true,
      meta: {
        cached: false,
        latency_ms: 1,
        engine: "precomputed",
      },
    },
  },
  {
    id: "electricity_bill_threat",
    label: {
      en: "Electricity Cut Threat",
      hi: "बिजली कटने की धमकी SMS",
    },
    type: "text",
    content:
      "Dear Consumer, aapki bijli kat jayegi tonight at 9:30 PM because your previous month electricity bill was not updated. Turant call our billing officer at +91 9876543210.",
    verdict: {
      verdict: "scam",
      risk_score: 92,
      confidence: "high",
      scam_type: "electricity_bill_threat",
      summary: {
        en: "This is an electricity-bill disconnection scam. Real power utilities never threaten sudden 9:30 PM disconnection or ask you to call a personal 10-digit mobile number.",
        hi: "यह बिजली बिल कनेक्शन काटने की नकली धमकी वाली ठगी है। असली बिजली विभाग कभी भी रात 9:30 बजे अचानक बिजली काटने की धमकी नहीं देता और न ही किसी व्यक्तिगत मोबाइल नंबर पर कॉल करने को कहता है।",
      },
      highlights: [
        {
          text: "aapki bijli kat jayegi",
          reason: "Hinglish threat designed to create immediate fear of losing power.",
          tactic: "fear",
        },
        {
          text: "tonight at 9:30 PM",
          reason: "Classic scam deadline so you panic after office hours.",
          tactic: "urgency",
        },
        {
          text: "Turant call our billing officer at +91 9876543210",
          reason: "Asks you to call a personal 10-digit mobile number instead of an official DISCOM helpline.",
          tactic: "authority",
        },
      ],
      signals: [
        {
          name: "urgent_disconnection_block",
          value: "9:30 PM",
          severity: "high",
          source: "rules",
        },
        {
          name: "hinglish_threat_urgency",
          value: "bijli kat",
          severity: "high",
          source: "rules",
        },
        {
          name: "personal_mobile_callback",
          value: "[PHONE_REDACTED]",
          severity: "high",
          source: "rules",
        },
      ],
      tactics: [
        { name: "fear", count: 1 },
        { name: "urgency", count: 1 },
        { name: "authority", count: 1 },
      ],
      actions: [
        { step: "Do NOT call the mobile number or install AnyDesk/TeamViewer if asked.", priority: 1 },
        { step: "Check your actual bill status on your state DISCOM's official app or UPI bill pay.", priority: 2 },
        { step: "Report the number on Chakshu (sancharsaathi.gov.in).", priority: 3 },
      ],
      recovery_prompt: true,
      meta: {
        cached: false,
        latency_ms: 1,
        engine: "precomputed",
      },
    },
  },
  {
    id: "courier_customs_fraud",
    label: {
      en: "Fake India Post Link",
      hi: "फर्जी India Post लिंक",
    },
    type: "url",
    content: "https://indiapost-track-fee.xyz/parcel-redelivery",
    verdict: {
      verdict: "scam",
      risk_score: 91,
      confidence: "high",
      scam_type: "courier_customs_fraud",
      summary: {
        en: "This URL impersonates India Post on a suspicious .xyz domain. Official India Post services only run on indiapost.gov.in, never on third-party fee/redelivery links.",
        hi: "यह लिंक एक संदिग्ध .xyz डोमेन पर India Post की नकल कर रहा है। India Post की आधिकारिक सेवाएं केवल indiapost.gov.in पर चलती हैं, किसी अन्य रीडिलीवरी शुल्क लिंक पर नहीं।",
      },
      highlights: [
        {
          text: "https://indiapost-track-fee.xyz/parcel-redelivery",
          reason: "Spoofed .xyz domain impersonating India Post to steal card details via fake redelivery fees.",
          tactic: "authority",
        },
      ],
      signals: [
        {
          name: "brand_spoofing",
          value: "indiapost-track-fee.xyz mimics India Post",
          severity: "high",
          source: "url_heuristics",
        },
        {
          name: "suspicious_tld",
          value: ".xyz",
          severity: "high",
          source: "url_heuristics",
        },
      ],
      tactics: [{ name: "authority", count: 1 }],
      actions: [
        { step: "Do not open the link or enter debit/credit card details for a 'redelivery fee'.", priority: 1 },
        { step: "Track genuine India Post consignments directly on indiapost.gov.in.", priority: 2 },
        { step: "Report the phishing URL at cybercrime.gov.in.", priority: 3 },
      ],
      recovery_prompt: true,
      meta: {
        cached: false,
        latency_ms: 1,
        engine: "precomputed",
      },
    },
  },
  {
    id: "genuine_bank_otp",
    label: {
      en: "Genuine Bank Alert (Safe)",
      hi: "असली बैंक अलर्ट (सुरक्षित)",
    },
    type: "text",
    content:
      "Your A/c XX4821 is debited for Rs.1,250.00 on 06-12-26 via UPI Ref 412345678901. Avl Bal: Rs.18,420.50. If not done by you, call 18002026161 or visit https://www.hdfcbank.com -HDFC Bank",
    verdict: {
      verdict: "likely_safe",
      risk_score: 5,
      confidence: "high",
      scam_type: "none",
      summary: {
        en: "This matches a standard HDFC Bank transactional alert. It includes a masked account number, UPI reference, official toll-free helpline, and links only to the verified hdfcbank.com domain.",
        hi: "यह HDFC बैंक के एक सामान्य लेनदेन अलर्ट जैसा दिखता है। इसमें मास्क किया गया खाता नंबर, UPI रेफरेंस, आधिकारिक टोल-फ्री नंबर और केवल सत्यापित hdfcbank.com वेबसाइट का उल्लेख है।",
      },
      highlights: [],
      signals: [
        {
          name: "official_brand_domain",
          value: "HDFC Bank",
          severity: "low",
          source: "url_heuristics",
        },
        {
          name: "legitimate_transactional_pattern",
          value: 4,
          severity: "low",
          source: "rules",
        },
      ],
      tactics: [],
      actions: [
        { step: "Verify that you recognize the Rs.1,250.00 UPI transaction in your HDFC mobile app.", priority: 1 },
        { step: "If you did NOT make this payment, call HDFC's official toll-free number or 1930 immediately.", priority: 2 },
      ],
      recovery_prompt: false,
      meta: {
        cached: false,
        latency_ms: 1,
        engine: "precomputed",
      },
    },
  },
];

function normalizeForSampleMatch(type: InputType, content: string): string {
  return `${type}:${content.trim().replace(/\s+/g, " ").toLowerCase()}`;
}

export function findPrecomputedSample(
  type: InputType,
  content: string,
): VerdictResponse | null {
  const key = normalizeForSampleMatch(type, content);
  const found = PRECOMPUTED_SAMPLES.find(
    (sample) => normalizeForSampleMatch(sample.type, sample.content) === key,
  );
  if (!found) return null;

  return {
    ...found.verdict,
    meta: {
      cached: false,
      latency_ms: 1,
      engine: "precomputed",
    },
  };
}
