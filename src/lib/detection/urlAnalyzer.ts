import brandsData from "../../data/brands.json";
import type { VerdictSignal } from "../../types/verdict";

export interface BrandEntry {
  id: string;
  name: string;
  category: string;
  official_domains: string[];
  spoof_keywords: string[];
}

export interface AnalyzedUrl {
  raw: string;
  normalizedUrl: string;
  finalUrl: string;
  redirectChain: string[];
  hostname: string;
  registrableDomain: string;
  isOfficialDomain: boolean;
  officialBrand?: string;
  spoofedBrand?: string;
  isShortener: boolean;
  isIpLiteral: boolean;
  isApkLink: boolean;
  suspiciousTld: string | null;
  domainAgeDays: number | "unknown";
  safeBrowsingThreat: string | null;
}

export interface UrlAnalysisResult {
  urls: AnalyzedUrl[];
  signals: VerdictSignal[];
  hasOfficialOnly: boolean;
  hasSuspiciousUrl: boolean;
}

export interface UrlAnalyzeOptions {
  skipNetwork?: boolean;
}

const BRANDS = brandsData as BrandEntry[];

const SUSPICIOUS_TLDS = new Set([
  "xyz",
  "top",
  "click",
  "loan",
  "vip",
  "tk",
  "ml",
  "ga",
  "cf",
  "gq",
  "buzz",
  "work",
  "icu",
  "cfd",
  "sbs",
  "shop",
  "online",
  "site",
  "pw",
  "cc",
]);

const URL_SHORTENERS = new Set([
  "bit.ly",
  "tinyurl.com",
  "wa.me",
  "t.co",
  "rb.gy",
  "cutt.ly",
  "is.gd",
  "goo.gl",
  "shorturl.at",
  "ow.ly",
  "surl.li",
  "tiny.cc",
]);

const MULTI_PART_TLDS = new Set([
  "co.in",
  "org.in",
  "gov.in",
  "net.in",
  "ac.in",
  "res.in",
  "nic.in",
  "edu.in",
  "gen.in",
  "ind.in",
  "firm.in",
  "bank.in",
  "co.uk",
  "org.uk",
  "com.au",
  "co.jp",
]);

const LURE_TOKENS = new Set([
  "kyc",
  "update",
  "verify",
  "verification",
  "login",
  "signin",
  "secure",
  "support",
  "care",
  "help",
  "helpdesk",
  "refund",
  "reward",
  "rewards",
  "cashback",
  "track",
  "tracking",
  "customs",
  "parcel",
  "online",
  "india",
  "official",
  "portal",
  "alert",
  "alerts",
  "bill",
  "disconnect",
  "pay",
  "app",
  "apk",
  "claim",
  "netbanking",
]);

const RESERVED_NON_PUBLIC_TLDS = new Set([
  "invalid",
  "localhost",
  "test",
  "example",
  "local",
  "apk",
]);

/**
 * Normalizes common visual homoglyphs and leetspeak substitutions.
 */
export function normalizeHomoglyphs(
  value: string,
  oneAs: "l" | "i" = "l",
): string {
  return value
    .toLowerCase()
    .replace(/rn/g, "m")
    .replace(/vv/g, "w")
    .replace(/0/g, "o")
    .replace(/1/g, oneAs)
    .replace(/@/g, "a")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/\$/g, "s");
}

/**
 * Computes standard Levenshtein edit distance between two strings.
 */
export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost,
      );
    }
    for (let j = 0; j <= b.length; j += 1) {
      prev[j] = curr[j];
    }
  }

  return prev[b.length];
}

function getRegistrableDomain(hostname: string): string {
  const clean = hostname.toLowerCase().replace(/\.+$/, "");
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(clean) || clean.includes(":")) {
    return clean;
  }
  const parts = clean.split(".").filter(Boolean);
  if (parts.length <= 2) return clean;
  const lastTwo = `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
  if (MULTI_PART_TLDS.has(lastTwo) && parts.length >= 3) {
    return `${parts[parts.length - 3]}.${lastTwo}`;
  }
  return lastTwo;
}

function deobfuscateRawUrl(raw: string): string {
  let cleaned = raw.trim().replace(/[),.;:!?]+$/, "");
  cleaned = cleaned
    .replace(/^hxxps?:\/\//i, (m) =>
      m.toLowerCase().startsWith("hxxps") ? "https://" : "http://",
    )
    .replace(/^h\*\*ps?:\/\//i, (m) =>
      m.toLowerCase().startsWith("h**ps") ? "https://" : "http://",
    )
    .replace(/\[\.\]/g, ".")
    .replace(/\(dot\)/gi, ".");

  if (!/^https?:\/\//i.test(cleaned)) {
    cleaned = `https://${cleaned}`;
  }
  return cleaned;
}

/**
 * Extracts explicit, obfuscated, shortener, IP-literal, and bare domain URLs from text.
 */
export function extractUrls(text: string): Array<{ raw: string; normalizedUrl: string }> {
  const results: Array<{ raw: string; normalizedUrl: string }> = [];
  const seen = new Set<string>();

  const candidates = [
    // Explicit or obfuscated schemes (http, https, hxxp, hxxps, h**p, h**ps)
    /\b(?:https?|hxxps?|h\*\*ps?):\/\/[^\s<>"{}|\\^`[\]]+/gi,
    // Common shorteners or bare domains with suspicious/common TLDs (avoiding emails via negative lookbehind)
    /(?<![@\w.-])\b(?:[a-z0-9-]+(?:\[\.\]|\(dot\)|\.)){1,4}(?:xyz|top|click|loan|vip|tk|ml|ga|cf|gq|buzz|work|icu|cfd|sbs|shop|online|site|pw|cc|in|co\.in|org\.in|gov\.in|net\.in|com|org|net|co|io|me|ly|gl|gy|gd|at|sbi|club|invalid)(?:\/[^\s<>"{}|\\^`[\]]*)?/gi,
    // Bare .apk download names or links
    /(?<![@\w.-])\b[a-z0-9_.-]{3,60}\.apk\b(?:[^\s<>"{}|\\^`[\]]*)?/gi,
  ];

  for (const regex of candidates) {
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const raw = match[0].replace(/[),.;:!?]+$/, "");
      if (!raw || raw.length < 4) continue;

      const normalizedUrl = deobfuscateRawUrl(raw);
      try {
        const parsed = new URL(normalizedUrl);
        if (!parsed.hostname || !parsed.hostname.includes(".")) continue;
        // Skip false positives like "Rs.500" or numeric version strings like "1.2.3"
        if (
          /^\d+\.\d+$/.test(parsed.hostname) ||
          /^\d+(\.\d+){1,2}$/.test(parsed.hostname)
        ) {
          continue;
        }
        const dedupeKey = `${parsed.hostname.toLowerCase()}${parsed.pathname}`;
        if (!seen.has(dedupeKey)) {
          seen.add(dedupeKey);
          results.push({ raw, normalizedUrl });
        }
      } catch {
        // Ignore unparseable tokens
      }
    }
  }

  return results;
}

function matchBrandOnHostname(hostname: string): {
  isOfficialDomain: boolean;
  officialBrand?: string;
  spoofedBrand?: string;
} {
  const lowerHost = hostname.toLowerCase().replace(/^www\./, "");

  // 1. Exact or subdomain match against official domains
  for (const brand of BRANDS) {
    for (const official of brand.official_domains) {
      const lowerOfficial = official.toLowerCase();
      if (
        lowerHost === lowerOfficial ||
        lowerHost.endsWith(`.${lowerOfficial}`)
      ) {
        return { isOfficialDomain: true, officialBrand: brand.name };
      }
    }
  }

  // 2. Check spoof keywords and homoglyph / Levenshtein similarity on non-official hostnames
  const registrable = getRegistrableDomain(lowerHost);
  const hostLabelsText = lowerHost.split(".").slice(0, -1).join(".");
  const registrableStem = registrable.split(".")[0] ?? lowerHost;

  const variants = [
    normalizeHomoglyphs(hostLabelsText, "l"),
    normalizeHomoglyphs(hostLabelsText, "i"),
  ];
  const stemVariants = [
    normalizeHomoglyphs(registrableStem, "l"),
    normalizeHomoglyphs(registrableStem, "i"),
  ];

  for (const brand of BRANDS) {
    // 2a. Spoof keyword containment on non-official domains
    for (const kw of brand.spoof_keywords) {
      const normKw = normalizeHomoglyphs(kw, "l").replace(/[^a-z0-9-]/g, "");
      if (!normKw) continue;

      for (const variant of variants) {
        if (normKw.length <= 3) {
          const boundary = new RegExp(`(^|[^a-z0-9])${normKw}([^a-z0-9]|$)`);
          if (boundary.test(variant)) {
            return { isOfficialDomain: false, spoofedBrand: brand.name };
          }
        } else if (variant.includes(normKw)) {
          return { isOfficialDomain: false, spoofedBrand: brand.name };
        }
      }
    }

    // 2b. Levenshtein distance against official domain stems after stripping lure tokens
    const officialStems = brand.official_domains
      .map((d) => d.toLowerCase().split(".")[0] ?? "")
      .filter((s) => s.length >= 3);

    for (const stemVar of stemVariants) {
      const tokens = stemVar.split("-").filter(Boolean);
      const nonLureTokens = tokens.filter((t) => !LURE_TOKENS.has(t));
      const candidateForms = new Set<string>([
        stemVar,
        nonLureTokens.join(""),
        ...nonLureTokens,
      ]);

      for (const form of candidateForms) {
        if (form.length < 3) continue;
        for (const officialStem of officialStems) {
          const maxDist = officialStem.length <= 4 ? 1 : 2;
          const dist = levenshteinDistance(form, officialStem);
          if (dist > 0 && dist <= maxDist) {
            return { isOfficialDomain: false, spoofedBrand: brand.name };
          }
        }
      }
    }
  }

  return { isOfficialDomain: false };
}

async function queryRdapAgeDays(domain: string): Promise<number | "unknown"> {
  const tld = domain.split(".").pop()?.toLowerCase() ?? "";
  if (
    !domain ||
    RESERVED_NON_PUBLIC_TLDS.has(tld) ||
    URL_SHORTENERS.has(domain) ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(domain)
  ) {
    return "unknown";
  }

  try {
    const res = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
      method: "GET",
      headers: { Accept: "application/rdap+json, application/json" },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return "unknown";

    const data = (await res.json()) as {
      events?: Array<{ eventAction?: string; eventDate?: string }>;
    };
    const regEvent = data.events?.find((ev) =>
      (ev.eventAction ?? "").toLowerCase().includes("registr"),
    );
    if (!regEvent?.eventDate) return "unknown";

    const regMs = Date.parse(regEvent.eventDate);
    if (Number.isNaN(regMs)) return "unknown";

    const ageDays = Math.max(0, Math.floor((Date.now() - regMs) / 86_400_000));
    return ageDays;
  } catch {
    return "unknown";
  }
}

const MAX_REDIRECT_HOPS = 5;
const REDIRECT_TIMEOUT_MS = 2000;

/**
 * SSRF guard: ensures outbound redirect tracing / snapshot fetches only touch
 * public HTTP/HTTPS hosts and never loopback, link-local, or private IP ranges.
 */
export function isSafePublicHttpUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (!host) return false;

    if (
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host.endsWith(".internal")
    ) {
      return false;
    }

    const tld = host.split(".").pop() ?? "";
    if (RESERVED_NON_PUBLIC_TLDS.has(tld) && tld !== "apk") {
      return false;
    }
    if (tld === "apk") return false;

    // Block private/loopback/link-local IPv4 and IPv4-mapped IPv6 addresses
    const ipv4Candidate = host.startsWith("::ffff:")
      ? host.slice(7)
      : host;
    const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(
      ipv4Candidate,
    );
    if (ipv4Match) {
      const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
      if (
        a === 0 ||
        a === 10 ||
        a === 127 ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168) ||
        (a === 100 && b >= 64 && b <= 127)
      ) {
        return false;
      }
    }

    if (
      host === "::1" ||
      host.startsWith("fe80:") ||
      host.startsWith("fc") ||
      host.startsWith("fd")
    ) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

async function traceRedirects(startUrl: string): Promise<string[]> {
  const chain: string[] = [startUrl];
  if (!isSafePublicHttpUrl(startUrl)) return chain;

  const visited = new Set<string>([startUrl]);
  let current = startUrl;

  for (let hop = 0; hop < MAX_REDIRECT_HOPS; hop += 1) {
    if (!isSafePublicHttpUrl(current)) break;

    try {
      let res = await fetch(current, {
        method: "HEAD",
        redirect: "manual",
        signal: AbortSignal.timeout(REDIRECT_TIMEOUT_MS),
      });

      if (res.status === 405 || res.status === 501) {
        await res.body?.cancel();
        res = await fetch(current, {
          method: "GET",
          redirect: "manual",
          signal: AbortSignal.timeout(REDIRECT_TIMEOUT_MS),
        });
      }

      const status = res.status;
      const location = res.headers.get("location");
      await res.body?.cancel();

      if (status >= 300 && status < 400 && location) {
        const nextUrl = new URL(location, current).toString();
        if (!isSafePublicHttpUrl(nextUrl) || visited.has(nextUrl)) {
          break;
        }
        visited.add(nextUrl);
        chain.push(nextUrl);
        current = nextUrl;
      } else {
        break;
      }
    } catch {
      break;
    }
  }

  return chain;
}

async function querySafeBrowsing(
  urls: string[],
): Promise<Map<string, string>> {
  const threats = new Map<string, string>();
  const apiKey = process.env.SAFE_BROWSING_KEY?.trim();
  if (!apiKey || /^your_/i.test(apiKey) || urls.length === 0) return threats;

  const checkable = urls.filter((u) => /^https?:\/\//i.test(u)).slice(0, 10);
  if (checkable.length === 0) return threats;

  try {
    const res = await fetch(
      `https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client: { clientId: "scam-shield", clientVersion: "1.0.0" },
          threatInfo: {
            threatTypes: [
              "MALWARE",
              "SOCIAL_ENGINEERING",
              "UNWANTED_SOFTWARE",
              "POTENTIALLY_HARMFUL_APPLICATION",
            ],
            platformTypes: ["ANY_PLATFORM"],
            threatEntryTypes: ["URL"],
            threatEntries: checkable.map((url) => ({ url })),
          },
        }),
        signal: AbortSignal.timeout(3000),
      },
    );

    if (!res.ok) return threats;
    const data = (await res.json()) as {
      matches?: Array<{ threat?: { url?: string }; threatType?: string }>;
    };
    for (const match of data.matches ?? []) {
      if (match.threat?.url) {
        threats.set(
          match.threat.url,
          match.threatType ?? "SOCIAL_ENGINEERING",
        );
      }
    }
  } catch {
    // Safe Browsing failure is treated gracefully; never fails the pipeline
  }
  return threats;
}

/**
 * Extracts and analyzes all URLs in text or standalone URL input:
 * heuristics, brand lookalike detection, RDAP domain age, and Safe Browsing.
 */
export async function analyzeUrls(
  textOrUrl: string,
  options: UrlAnalyzeOptions = {},
): Promise<UrlAnalysisResult> {
  const extracted = extractUrls(textOrUrl);
  if (extracted.length === 0) {
    return {
      urls: [],
      signals: [],
      hasOfficialOnly: false,
      hasSuspiciousUrl: false,
    };
  }

  const signals: VerdictSignal[] = [];
  const analyzedUrls: AnalyzedUrl[] = [];
  const skipNetwork = options.skipNetwork === true;

  const safeBrowsingUrls = skipNetwork
    ? []
    : extracted.map((e) => e.normalizedUrl);
  const safeBrowsingPromise = skipNetwork
    ? Promise.resolve(new Map<string, string>())
    : querySafeBrowsing(safeBrowsingUrls);

  const perUrlPromises = extracted.map(async ({ raw, normalizedUrl }) => {
    const parsed = new URL(normalizedUrl);
    const initialHostname = parsed.hostname.toLowerCase();
    const initialRegistrable = getRegistrableDomain(initialHostname);

    const initialBrandMatch =
      /^\d{1,3}(\.\d{1,3}){3}$/.test(initialHostname) ||
      initialHostname.includes(":")
        ? { isOfficialDomain: false }
        : matchBrandOnHostname(initialHostname);

    const initialIsApk =
      parsed.pathname.toLowerCase().endsWith(".apk") ||
      raw.toLowerCase().includes(".apk");

    const shouldTraceRedirects =
      !skipNetwork &&
      !initialBrandMatch.isOfficialDomain &&
      !initialIsApk &&
      isSafePublicHttpUrl(normalizedUrl);

    const redirectChain = shouldTraceRedirects
      ? await traceRedirects(normalizedUrl)
      : [normalizedUrl];

    const finalUrl = redirectChain[redirectChain.length - 1] ?? normalizedUrl;
    const finalParsed = new URL(finalUrl);
    const hostname = finalParsed.hostname.toLowerCase();
    const registrableDomain = getRegistrableDomain(hostname);
    const tld = hostname.split(".").pop() ?? "";

    const isIpLiteral =
      /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname.includes(":");
    const isShortener =
      URL_SHORTENERS.has(initialHostname) ||
      URL_SHORTENERS.has(initialRegistrable);
    const isApkLink =
      initialIsApk ||
      finalParsed.pathname.toLowerCase().endsWith(".apk") ||
      finalUrl.toLowerCase().includes(".apk");
    const suspiciousTld = SUSPICIOUS_TLDS.has(tld) ? `.${tld}` : null;

    const brandMatch = isIpLiteral
      ? { isOfficialDomain: false }
      : matchBrandOnHostname(hostname);

    const domainAgeDays =
      skipNetwork || brandMatch.isOfficialDomain
        ? ("unknown" as const)
        : await queryRdapAgeDays(registrableDomain);

    return {
      raw,
      normalizedUrl,
      finalUrl,
      redirectChain,
      initialHostname,
      hostname,
      registrableDomain,
      isOfficialDomain: brandMatch.isOfficialDomain,
      officialBrand: brandMatch.officialBrand ?? initialBrandMatch.officialBrand,
      spoofedBrand: brandMatch.spoofedBrand ?? initialBrandMatch.spoofedBrand,
      isShortener,
      isIpLiteral,
      isApkLink,
      suspiciousTld,
      domainAgeDays,
    };
  });

  const [perUrlResults, sbThreats] = await Promise.all([
    Promise.all(perUrlPromises),
    safeBrowsingPromise,
  ]);

  // If redirects led to new final URLs not yet checked by Safe Browsing, check them too
  if (!skipNetwork && process.env.SAFE_BROWSING_KEY?.trim()) {
    const extraFinalUrls = perUrlResults
      .map((u) => u.finalUrl)
      .filter((u) => !safeBrowsingUrls.includes(u));
    if (extraFinalUrls.length > 0) {
      const extraThreats = await querySafeBrowsing(extraFinalUrls);
      for (const [k, v] of extraThreats.entries()) {
        sbThreats.set(k, v);
      }
    }
  }

  let hasOfficialOnly = true;
  let hasSuspiciousUrl = false;

  for (const item of perUrlResults) {
    const sbThreat =
      sbThreats.get(item.finalUrl) ?? sbThreats.get(item.normalizedUrl) ?? null;
    const { initialHostname, ...publicItem } = item;
    analyzedUrls.push({ ...publicItem, safeBrowsingThreat: sbThreat });

    const hopCount = Math.max(0, item.redirectChain.length - 1);
    if (hopCount > 0) {
      signals.push({
        name: "redirect_hops",
        value: hopCount,
        severity: hopCount >= 2 ? "medium" : "low",
        source: "url_heuristics",
      });
      if (item.hostname !== initialHostname) {
        signals.push({
          name: "redirect_destination",
          value: item.hostname,
          severity:
            item.spoofedBrand || item.isApkLink || item.isIpLiteral
              ? "high"
              : "medium",
          source: "url_heuristics",
        });
      }
    }

    if (item.isOfficialDomain && !item.isApkLink && !sbThreat) {
      signals.push({
        name: "official_brand_domain",
        value: item.officialBrand ?? item.registrableDomain,
        severity: "low",
        source: "url_heuristics",
      });
      continue;
    }

    hasOfficialOnly = false;

    if (item.spoofedBrand) {
      hasSuspiciousUrl = true;
      signals.push({
        name: "brand_spoofing",
        value: `${item.hostname} mimics ${item.spoofedBrand}`,
        severity: "high",
        source: "url_heuristics",
      });
    }

    if (item.isIpLiteral) {
      hasSuspiciousUrl = true;
      signals.push({
        name: "ip_literal_url",
        value: item.hostname,
        severity: "high",
        source: "url_heuristics",
      });
    }

    if (item.isApkLink) {
      hasSuspiciousUrl = true;
      signals.push({
        name: "apk_download_url",
        value: item.raw,
        severity: "high",
        source: "url_heuristics",
      });
    }

    if (item.isShortener) {
      hasSuspiciousUrl = true;
      signals.push({
        name: "url_shortener",
        value: item.hostname,
        severity: "medium",
        source: "url_heuristics",
      });
    }

    if (item.suspiciousTld) {
      hasSuspiciousUrl = true;
      signals.push({
        name: "suspicious_tld",
        value: item.suspiciousTld,
        severity: item.spoofedBrand ? "high" : "medium",
        source: "url_heuristics",
      });
    }

    if (
      item.raw.toLowerCase().startsWith("http://") ||
      item.raw.toLowerCase().startsWith("hxxp://")
    ) {
      signals.push({
        name: "insecure_http_link",
        value: item.hostname,
        severity: "medium",
        source: "url_heuristics",
      });
    }

    if (item.domainAgeDays !== "unknown") {
      if (item.domainAgeDays < 30) {
        hasSuspiciousUrl = true;
        signals.push({
          name: "domain_age_days",
          value: item.domainAgeDays,
          severity: "high",
          source: "rdap",
        });
      } else if (item.domainAgeDays < 180) {
        signals.push({
          name: "domain_age_days",
          value: item.domainAgeDays,
          severity: "medium",
          source: "rdap",
        });
      } else {
        signals.push({
          name: "domain_age_days",
          value: item.domainAgeDays,
          severity: "low",
          source: "rdap",
        });
      }
    } else if (!item.isShortener && !item.isIpLiteral) {
      signals.push({
        name: "domain_age_days",
        value: "unknown",
        severity: "low",
        source: "rdap",
      });
    }

    if (sbThreat) {
      hasSuspiciousUrl = true;
      signals.push({
        name: "safe_browsing_match",
        value: sbThreat,
        severity: "high",
        source: "safebrowsing",
      });
    }
  }

  return {
    urls: analyzedUrls,
    signals,
    hasOfficialOnly: analyzedUrls.length > 0 && hasOfficialOnly,
    hasSuspiciousUrl,
  };
}
