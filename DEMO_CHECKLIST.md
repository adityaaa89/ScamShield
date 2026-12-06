# Scam Shield — Demo & Launch Readiness Checklist

## 1. Vercel Environment Variables Parity
Confirm these keys exist in **Vercel Project Settings → Environment Variables** (Production & Preview) matching `.env.example`:

- [ ] `GEMINI_API_KEY` — Google AI Studio free-tier key (`gemini-3.8-flash` / `gemini-3.6-flash`)
- [ ] `GROQ_API_KEY` — Groq free API key (`llama-3.3-70b-versatile` text fallback)
- [ ] `SAFE_BROWSING_KEY` — Google Cloud Safe Browsing v4 API key
- [ ] `UPSTASH_REDIS_REST_URL` — Upstash Redis REST URL
- [ ] `UPSTASH_REDIS_REST_TOKEN` — Upstash Redis REST token
- [ ] `DAILY_CAP` — Set to `500` (protects daily free-tier LLM quota)
- [ ] `NEXT_PUBLIC_SITE_URL` — Set to your production URL (e.g., `https://scam-shield.vercel.app`) for OpenGraph previews

After updating environment variables, trigger a fresh **Redeploy** in Vercel.

---

## 2. Automated Pre-Flight Audit
Run the pre-flight script against your live Vercel deployment URL:

```bash
npx tsx scripts/preflight-check.ts --url https://your-app.vercel.app
```

Verify:
- [ ] `ENV` parity reports `0` missing variables in `.env.example`
- [ ] All 6 `PRECOMPUTED_SAMPLES` pass schema & substring checks
- [ ] All 6 pages (`/`, `/analyze`, `/recovery`, `/playbook`, `/learn`, `/about`) return HTTP `200`
- [ ] `POST /api/analyze` returns `cached_on_2nd=true` on repeated non-precomputed payloads
- [ ] Whitespace/empty inputs return clean HTTP `400` JSON

---

## 3. Live Mobile Data & UX Verification
Open the production URL on a phone over **mobile data (4G/5G)** (not Wi-Fi):

- [ ] **Home (`/`):** Tap all sample chips (*Fake SBI KYC SMS*, *Digital Arrest Notice*, *WhatsApp Task Job Scam*, *Electricity Cut Threat*, *Fake India Post Link*, *Genuine Bank Alert*) and confirm instant results (`engine: "precomputed"`, 0 API quota).
- [ ] **Language Toggle (`EN / हिंदी`):** Switch languages in the navbar and verify persistence across reloads and subpages.
- [ ] **Screenshot Upload:** Upload a large (>3 MB) phone screenshot on `/` and confirm client-side canvas compression keeps the upload under 2.5 MB and completes OCR analysis.
- [ ] **Highlighted Tactics (`/analyze`):** Tap highlighted spans on mobile to verify the psychological tactic + plain-language tooltip opens cleanly without horizontal overflow.
- [ ] **Share on WhatsApp (`/r?d=...`):** Tap *Share on WhatsApp*, send to yourself, and confirm the link preview card and `/r` page render in both English and Hindi.
- [ ] **Recovery Mode (`/recovery`):** Tap *I already clicked / paid*, select *Shared OTP* + *Paid via UPI*, verify *Call 1930* (`tel:1930`) and copyable NCRP complaint summary.
- [ ] **Simulator (`/learn`) & Playbook (`/playbook`):** Complete 5 simulator rounds and click the Vulnerability Report link to `/playbook?scamType=...`.

---

## 4. Two-Minute Backup Demo Video Script
Record a crisp 1080p backup video before judging starts (in case venue Wi-Fi or external quotas blip):

1. **0:00–0:20 (Hook + Home):** Show Home page, point out `"Zero data stored • OTPs & card digits masked"`, tap *Fake SBI KYC SMS* chip.
2. **0:20–0:55 (Detect & Explain):** Show `SCAM` verdict, Risk Gauge, tactic tags (`Fear`, `Authority`, `Urgency`), tap highlighted domain, toggle `EN / हिंदी`.
3. **0:55–1:15 (Safe Check + Screenshot):** Show *Genuine Bank Alert (Safe)* marked `LIKELY SAFE` (`< 10`), and upload a WhatsApp job-scam screenshot.
4. **1:15–1:40 (Recovery Mode):** Click `"I already clicked / paid"`, select *Shared OTP* + *Paid via UPI*, show ordered Golden Hour plan + copy complaint summary.
5. **1:40–2:00 (Simulator + Benchmarks):** Play 1 simulator round on `/learn`, highlight the 50-case evaluation metrics (`100%` accuracy, `0%` false positives, `0` database).
