import { createHash } from "node:crypto";

export interface MaskResult {
  masked: string;
  redactedCount: number;
}

const URL_PRESERVE_REGEX =
  /\b(?:(?:https?|hxxps?|h\*\*ps?):\/\/[^\s<>"{}|\\^`[\]]+|(?:bit\.ly|tinyurl\.com|wa\.me|t\.co|rb\.gy|cutt\.ly|is\.gd|goo\.gl|shorturl\.at)\/[^\s<>"{}|\\^`[\]]+)/gi;

const CARD_CONTEXT_REGEX = /\b(?:card|debit|credit|visa|mastercard|rupay)\b/i;

/**
 * Masks sensitive Indian user PII (OTPs, 12-19 digit card numbers,
 * 12-digit Aadhaar-like numbers, and +91/10-digit Indian phone numbers)
 * while preserving URLs and brand names for scam analysis.
 */
export function maskSensitiveData(text: string): MaskResult {
  if (!text) {
    return { masked: "", redactedCount: 0 };
  }

  let redactedCount = 0;

  // Preserve URLs intact so numeric paths/query params or IP-literal URLs are never corrupted.
  const preservedUrls: string[] = [];
  let working = text.replace(URL_PRESERVE_REGEX, (match) => {
    const token = `__PRESERVED_URL_${preservedUrls.length}__`;
    preservedUrls.push(match);
    return token;
  });

  // 1. 13-19 digit card numbers (continuous or 4-digit groups separated by space/hyphen)
  working = working.replace(
    /(?<!\d)(?:\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{1,7}|\d{13,19})(?!\d)/g,
    () => {
      redactedCount += 1;
      return "[CARD_REDACTED]";
    },
  );

  // 2. 12-digit numbers (card when near card keywords, otherwise Aadhaar-like)
  working = working.replace(
    /(?<!\d)(?:\d{4}[ -]\d{4}[ -]\d{4}|\d{12})(?!\d)/g,
    (match, offset: number, full: string) => {
      const windowStart = Math.max(0, offset - 30);
      const windowEnd = Math.min(full.length, offset + match.length + 30);
      const nearby = full.slice(windowStart, windowEnd);
      redactedCount += 1;
      return CARD_CONTEXT_REGEX.test(nearby)
        ? "[CARD_REDACTED]"
        : "[AADHAAR_REDACTED]";
    },
  );

  // 3. Indian +91 / 0-prefixed / 10-digit mobile numbers starting with 6-9
  working = working.replace(
    /(?<!\d)(?:\+91[\s-]?|91[\s-]|0(?=[6-9]\d{9}))?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g,
    () => {
      redactedCount += 1;
      return "[PHONE_REDACTED]";
    },
  );

  // 4a. 4-8 digit OTP / PIN / CVV appearing after keyword (preserve the keyword)
  working = working.replace(
    /(\b(?:otp|one[\s-]?time[\s-]?password|verification[\s-]?code|security[\s-]?code|auth[\s-]?code|passcode|m?pin|upi[\s-]?pin|cvv)\b[^0-9\n]{0,25}?)\b(\d{4,8})\b/gi,
    (_full, prefix: string) => {
      redactedCount += 1;
      return `${prefix}[OTP_REDACTED]`;
    },
  );

  // 4b. 4-8 digit OTP / PIN appearing before keyword (e.g., "548291 is your OTP")
  working = working.replace(
    /\b(\d{4,8})\b(?=\s+(?:is\s+)?(?:your|the|a)?\s*(?:otp|one[\s-]?time[\s-]?password|verification[\s-]?code|security[\s-]?code|auth[\s-]?code|passcode|m?pin|upi[\s-]?pin|cvv)\b)/gi,
    () => {
      redactedCount += 1;
      return "[OTP_REDACTED]";
    },
  );

  // Restore preserved URLs untouched
  const masked = working.replace(
    /__PRESERVED_URL_(\d+)__/g,
    (_match, idx: string) => preservedUrls[Number(idx)] ?? "",
  );

  return { masked, redactedCount };
}

/**
 * Generates a deterministic SHA-256 cache key from analysis type and masked content.
 */
export function hashContent(type: string, maskedContent: string): string {
  const normalized = `${type.trim().toLowerCase()}:${maskedContent.trim()}`;
  return createHash("sha256").update(normalized, "utf8").digest("hex");
}
