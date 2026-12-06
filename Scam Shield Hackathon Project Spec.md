# Scam Shield: Hackathon Project Spec

Dec 6, 2026 · @adii

## Overview

Scam Shield is a free web app where anyone pastes a message, link, email or screenshot and gets a verdict, the exact reasons, the manipulation tactics used, and what to do next. Its USP in one line: **Detect, Explain, Act, built for India's real scam patterns, including help after you have already been hit.**

**Problem.** Most scam checkers return a bare score. Victims, especially elders, do not learn why something is risky, and nothing helps once money or an OTP is gone.

**What makes it different from other submissions:**

- **Tactic tagging.** Every verdict names the psychological levers used (urgency, authority, fear, reward, scarcity) and highlights the exact words that trigger each.
- **Recovery mode.** A triage flow for "I already clicked / paid / shared an OTP" with ordered, time-critical steps and official reporting links (1930, cybercrime.gov.in).
- **India localization.** Detection tuned to UPI fraud, fake KYC/bank SMS, digital-arrest calls, fake courier and customs, task/job scams, electricity-bill threats, and Hinglish text.
- **Scam simulator.** Generated realistic scams the user must judge, with a score and explanations, so the tool also prevents scams instead of only reacting.

**Design principles:** explain before scoring, admit uncertainty ("Suspicious, cannot verify" beats a false verdict), never store user content, run entirely on free tiers.

## Scope

Build the core pipeline first, then the four differentiators in priority order. Anything below the line is cut without discussion.

| # | Feature | Tier | Est. hours |
| --- | --- | --- | --- |
| 1 | Analyze text/SMS/email with verdict, evidence highlights, actions | Core | 3 |
| 2 | Analyze URL with domain and redirect signals plus page snapshot | Core | 2.5 |
| 3 | Screenshot input via vision model | Core | 1 |
| 4 | Tactic tagging (urgency, authority, fear, reward, scarcity, isolation) | USP | 1.5 |
| 5 | India scam playbook (pattern library + prompt grounding) | USP | 2 |
| 6 | Recovery mode ("I already clicked / paid / shared OTP") | USP | 2 |
| 7 | Scam simulator and quiz | USP | 2 |
| 8 | Shareable verdict card for WhatsApp | Polish | 1 |
| 9 | Landing page, deploy, demo data, README | Required | 2 |

**Out of scope:** user accounts, databases of user content, browser extension, voice/call analysis, paid APIs, real-time monitoring. Mention these as future work in the pitch.

**Total:** about 17 hours of raw work compressed into 15 by AI-assisted coding; items 8 and the simulator's difficulty levels are the first to cut if time slips.

## Website pages

Seven pages, one shared layout, mobile-first because most scam messages are read on phones.

| Page | Route | Purpose | Key components |
| --- | --- | --- | --- |
| Home | `/` | Explain the product and start a check in one click | Hero with 3 input tabs (Text, Link, Screenshot), sample-scam chips, trust line ("nothing is stored") |
| Analyze | `/analyze` | Run the check and show results | Input panel, loading steps, verdict banner, risk meter, highlighted message, tactic chips, signals list, action checklist, share button |
| Recovery | `/recovery` | Help someone already hit | Incident picker (clicked link, paid money, shared OTP/card, installed app, gave remote access), ordered step list with countdown urgency, helpline and portal links, copyable complaint summary |
| Simulator | `/learn` | Practice spotting scams | Scenario card, Scam / Safe buttons, instant explanation, score streak, difficulty selector |
| Scam Playbook | `/playbook` | Reference of India scam types | Cards for UPI, KYC, digital arrest, courier, task job, bill threat, lottery; each with red flags and what to do |
| Shared verdict | `/r` | Read-only result a user forwards on WhatsApp | Verdict card, top reasons in plain language, "check your own message" button; data lives in the URL, no database |
| About | `/about` | Judges and curious users | How it works, privacy, limits, tech stack, team |

**Global elements:** header with language toggle (English / Hindi), persistent "I already got scammed" button linking to `/recovery`, footer with 1930 helpline and cybercrime.gov.in.

## User flows

**Flow A: Check a suspicious message (primary)**

1. User lands on Home, picks the Text, Link or Screenshot tab, and pastes or uploads content (or taps a sample chip).
2. Clicks Check. The Analyze page shows 4 loading steps: reading content, checking links and sender, matching known scam patterns, writing explanation.
3. Result appears: verdict banner (Scam / Suspicious / Likely safe / Cannot verify), risk meter 0-100, scam type label (for example "Fake KYC SMS").
4. The original message is shown with highlighted spans; hovering a span shows the reason and the tactic it uses.
5. Tactic chips summarize the manipulation levers found.
6. Action checklist lists 3-5 steps ("Do not tap the link", "Block the number", "Report on cybercrime.gov.in").
7. Branch: if the user says "I already clicked/paid", the button "I already acted on this" opens Recovery with the scam type prefilled.
8. Optional: Share creates a verdict card link for WhatsApp.

**Flow B: Recovery after being hit**

1. User opens Recovery from the global button or from a result.
2. Picks what happened (multi-select): clicked a link, entered a password, shared OTP/card details, paid via UPI, installed an app, gave remote access.
3. App returns an ordered plan, most urgent first, for example: call 1930 now, ask the bank to block the UPI/card, change passwords, uninstall the app, enable 2FA.
4. Each step has a checkbox and a time hint ("within the first hour").
5. User copies an auto-written complaint summary (what happened, when, amount, UPI ID or number) to paste into cybercrime.gov.in.

**Flow C: Learn with the simulator**

1. User opens Learn and picks a difficulty (Easy, Tricky, Expert).
2. A generated message appears; user taps Scam or Safe.
3. App reveals the answer, the highlighted red flags and tactics, and updates a streak score.
4. After 5 rounds a summary shows weak spots (for example "you missed authority-based scams") and links to the matching Playbook cards.

**Flow D: Forward a verdict to family**

1. User taps Share on a result.
2. App builds a link whose page shows a plain-language verdict in the chosen language.
3. User sends it on WhatsApp; the recipient can check their own message from the same page.

## Technical architecture

A single Next.js app on Vercel serves the pages and one API route. The route runs three cheap checks in parallel, hands their findings to one LLM call, and returns a structured verdict. Nothing is written to a database.

&#91;embedded content: request flow · 1 API, 3 parallel checks, 1 LLM call\]

The browser sends content to the API, which masks sensitive numbers, checks the cache, fans out to the checks, and the LLM turns the evidence into the final JSON.

**Request flow, step by step**

1. The UI posts `{type, content, language}` to `/api/analyze`.
2. Server masks OTPs, card numbers and phone digits, then hashes the content; a cache hit returns instantly.
3. Per-IP rate limit (Upstash) protects the free LLM quota.
4. Parallel checks: rule engine (regex and wordlists), URL signals (extract links, RDAP age, Safe Browsing, redirect hops, lookalike distance to known brands), vision reader if a screenshot was sent.
5. Evidence bundle plus the playbook excerpt for the closest scam type go into one LLM call with a strict JSON schema.
6. Server validates the JSON, falls back to the rule-only verdict if the LLM fails, caches, and returns.
7. UI renders verdict, highlights, tactics and actions; the shareable link encodes the result in the URL.

**Design choices that matter:** deterministic signals decide the floor of the risk score so the LLM cannot call a 2-day-old bank lookalike domain "safe"; the LLM only explains and adjusts within bounds.

## Feature details

### 1. Detection engine (core)

- **Inputs:** text/SMS, email (body plus optional pasted headers), URL, screenshot. Max 4,000 characters of text and 4 MB per image.
- **Rule engine signals:** urgency words ("within 24 hours", "immediately"), money or prize claims, requests for OTP/PIN/CVV/password, remote-access app names (AnyDesk, TeamViewer), shortened or lookalike links, mismatched sender and brand, unusual payment methods (gift cards, crypto), grammar and Hinglish markers.
- **URL signals:** link extraction, redirect hops, domain age from RDAP, Safe Browsing match, brand lookalike score (edit distance and homoglyph map against a list of \~50 Indian banks, UPI apps, couriers, government portals), HTTPS without a matching brand, IP-address hosts, odd TLDs.
- **Verdict logic:** rule and URL signals produce a base score; the LLM may move it by at most 15 points and must cite evidence. Labels: Scam (70+), Suspicious (40-69), Likely safe (under 40), Cannot verify (not enough evidence).
- **Highlights:** the LLM returns exact substrings with a reason and tactic; the server checks each substring exists in the input and drops any that do not, so evidence is never invented.

### 2. Tactic tagging (USP)

Six tactics: **Urgency, Authority, Fear, Reward, Scarcity, Isolation** ("do not tell anyone"). Each highlighted span gets one tactic tag and a one-line plain explanation, for example "Authority: pretends to be your bank's KYC team". The result shows a small tactic profile, and the simulator uses the same tags to find a user's weak spots. This is the feature that turns the tool from a detector into a teacher.

### 3. India scam playbook (USP)

A JSON file of 10 scam types, each with red flags, sample patterns, typical sender behavior and the right response. Types: fake KYC/bank SMS, UPI collect-request and refund fraud, digital arrest (fake police/CBI/customs), courier or parcel fraud, part-time task and job scams, electricity or gas bill disconnection, lottery and prize, loan app harassment, fake customer-care numbers, investment and trading groups.

- The rule engine matches against it; the closest type is added to the LLM prompt as grounding.
- Language: understands English, Hindi and Hinglish input; the explanation can be shown in English or Hindi via a toggle (the LLM writes both fields).
- Also powers the Playbook page, so one data file serves detection, education and reference.

### 4. Recovery mode (USP)

Input: checkboxes for what happened (clicked link, entered password, shared OTP/card, paid by UPI/bank, installed an app, gave remote access) plus optional amount and time.

- A static, hand-written decision table maps selections to ordered steps, so the advice is reliable and does not depend on the LLM.
- Highest urgency first: call 1930 and your bank immediately if money moved, freeze card or block UPI, uninstall remote-access apps and disconnect internet, change passwords and enable 2FA, check for unknown logins, file at cybercrime.gov.in.
- Each step has a checkbox, a time hint, and a short "why".
- The LLM only writes the **complaint summary** (what happened, when, amount, suspect number/UPI ID/URL) as copyable text.
- Shows official links only: 1930 helpline, cybercrime.gov.in, RBI and bank-specific numbers. Reminds users never to trust "recovery agents" who contact them.

### 5. Scam simulator (USP)

- **Content:** 40 pre-generated scenarios (25 scams, 15 legitimate messages such as real bank alerts and OTPs) stored in a JSON file, generated once with the LLM and reviewed by hand. Reasons: instant load, no quota use, no unsafe generation at runtime.
- **Difficulty:** Easy (obvious), Tricky (well written), Expert (legitimate-looking with one subtle flaw).
- **Round:** show message, user picks Scam or Safe, reveal the answer with highlighted flags and tactic tags.
- **Summary after 5 rounds:** score, weakest tactic, links to related Playbook cards. Scores stay in local storage only.
- **Stretch:** an optional "Make a new one" button calling the LLM, rate limited.

### 6. Share card (polish)

The result is compressed into the link itself (a query parameter, so the server can build the WhatsApp preview image) and rendered at `/r` as a clean card (verdict, three reasons, three actions) in English or Hindi, plus an OG image for WhatsApp previews. No server storage means no privacy issue and no database.

## Data and API contracts

No database. Static JSON files ship with the app, and the only runtime state is the Redis cache and rate-limit counters.

| Data | Where | Used by |
| --- | --- | --- |
| `playbook.json` (10 scam types) | Repo, static | Rule engine, LLM grounding, Playbook page |
| `brands.json` (about 50 banks, UPI apps, couriers, govt sites with official domains) | Repo, static | Lookalike domain check |
| `scenarios.json` (40 simulator messages with labels, flags, tactics) | Repo, static | Simulator |
| `recovery.json` (incident to ordered steps) | Repo, static | Recovery page |
| Analysis cache and rate-limit counters | Upstash Redis, 24 h expiry | `/api/analyze` |

**Endpoints**

| Method | Route | Body | Returns |
| --- | --- | --- | --- |
| POST | `/api/analyze` | `{type: text, url, email or image, content, lang}` | Verdict JSON below |
| POST | `/api/recovery-summary` | `{incidents, amount, time, details}` | `{summary}` copyable complaint text |
| GET | `/api/scenarios?level=` | none | 5 random scenarios without answers |
| POST | `/api/scenarios/check` | `{id, answer}` | Correct answer, flags, tactics |
| GET | `/r?d=` | compressed result | Rendered share card and OG image |

**Verdict JSON (enforced with the LLM's structured-output schema, validated on the server)**

```json
{
  "verdict": "scam | suspicious | likely_safe | cannot_verify",
  "risk_score": 0,
  "confidence": "high | medium | low",
  "scam_type": "fake_kyc_sms",
  "summary": { "en": "...", "hi": "..." },
  "highlights": [
    { "text": "exact substring", "reason": "...", "tactic": "urgency | authority | fear | reward | scarcity | isolation" }
  ],
  "signals": [
    { "name": "domain_age_days", "value": 3, "severity": "high | medium | low", "source": "rdap" }
  ],
  "tactics": [ { "name": "urgency", "count": 2 } ],
  "actions": [ { "step": "Do not tap the link", "priority": 1 } ],
  "recovery_prompt": true
}
```

If the LLM call fails or returns invalid JSON, the server builds the same shape from rule and URL signals alone and sets `confidence` to `low`.

## Free-tier stack and deployment

Everything runs on free plans with no credit card, in one repository, deployed as one Vercel project.

| Layer | Choice | Why | Watch out for |
| --- | --- | --- | --- |
| Frontend and API | Next.js (App Router) + Tailwind on Vercel Hobby | One repo, instant deploys, API routes included | Hobby is for non-commercial use, fine for evaluation; request body capped at 4.5 MB, so compress images client-side to under 3 MB |
| Main LLM and vision | Google Gemini Flash via AI Studio free key | Text and image input in one API, structured JSON output | Free-tier quotas differ per model and change; read yours in AI Studio. Free-tier prompts may be used by Google to improve products, which is why the server masks OTPs and numbers first |
| Fallback LLM | Groq free API with a Llama model | Different provider, so a quota hit on one does not stop the demo | Text only; use it when no image is involved |
| Cache and rate limit | Upstash Redis free | REST API works from serverless | 500K commands per month and 256 MB; use about 3 commands per request and set a 24 h expiry |
| Domain age | RDAP (public, no key) | Free registration date lookup | Some TLDs return nothing; treat as "unknown", not safe |
| Known-bad links | Google Safe Browsing API key | Free for non-commercial use | Catches only already-reported sites; absence is not proof of safety |
| Page snapshot (optional) | A free screenshot API | Shows the fake login page without the user visiting | Stretch goal; cut if limits or latency are a problem |
| Static data | JSON files in the repo | No database to host | Hand-curate and review before the demo |

**Quota protection (important for a live evaluation)**

- Cache every analysis by content hash for 24 hours.
- Rate limit each IP and add a global daily request cap; when it trips, show a friendly message instead of an error.
- Sample-scam chips on the home page are **pre-computed**: they return stored results with zero API calls, so judges always see a working demo.
- If the LLM fails, return the rule-based verdict with low confidence rather than an error.
- Set a hard timeout on every external call (for example 8 seconds) so one slow service cannot freeze a request.

**Environment variables:** `GEMINI_API_KEY`, `GROQ_API_KEY`, `SAFE_BROWSING_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `DAILY_CAP`.

**Deployment steps**

1. Create the GitHub repo and push the Next.js scaffold on hour 1.
2. Import the repo in Vercel; every push to main auto-deploys, so the public URL exists from the start.
3. Create keys (AI Studio, Groq, Google Cloud Safe Browsing) and the Upstash database; add them under Vercel project settings, then redeploy.
4. Smoke test `/api/analyze` with the 5 sample scams after every major change.
5. Final day: freeze features at hour 13, run the test set, confirm the pre-computed samples work, and record a 2-minute backup demo video in case of network trouble.

**Privacy statement for the About page:** content is masked, processed in memory, cached only as a hash-keyed result for 24 hours, never used for training by this app, and no accounts or personal data are collected.

Sources: [Gemini API rate limits](https://ai.google.dev/gemini-api/docs/rate-limits), [Gemini API billing FAQ](https://ai.google.dev/gemini-api/docs/billing), [Vercel Hobby plan](https://vercel.com/docs/plans/hobby), [Vercel function limits](https://vercel.com/docs/functions/limitations), [Upstash Redis pricing](https://upstash.com/pricing/redis). Free-tier terms change often, so recheck each page on the day you deploy.

## 15-hour build plan

Split work so the public URL works from hour 2 and every later hour only improves it. Hours are counted from your start time.

| Hours | Milestone | Done when |
| --- | --- | --- |
| 0-1 | Repo, Next.js + Tailwind scaffold, Vercel deploy, API keys created, env vars set | A blank page is live on the public URL |
| 1-2 | Define the verdict JSON schema and write 20 labeled test messages (scams and legitimate) | Schema and test file committed |
| 2-5 | Core `/api/analyze`: masking, rule engine, URL signals, Gemini call with schema, validation, fallback | Curl with a sample returns a valid verdict |
| 5-7 | Analyze page UI: input tabs, loading steps, verdict banner, highlighted message, signal list, actions | A full check works end to end in the browser |
| 7-8 | Screenshot input with Gemini vision; Redis cache and rate limit | A WhatsApp screenshot is analyzed |
| 8-9.5 | Tactic tagging in prompt and UI; India playbook data and Playbook page | Results show tactic chips; 10 playbook cards live |
| 9.5-11 | Recovery mode page and complaint summary endpoint | Selecting incidents gives an ordered plan |
| 11-12.5 | Simulator with 40 scenarios, scoring, summary | Five rounds play through and score |
| 12.5-13 | Share card, Hindi toggle, mobile polish | Share link opens on a phone |
| 13 | **Feature freeze** | No new features after this point |
| 13-14 | Run the 20-message test set plus 30 more; fix prompt and rules; pre-compute sample results | Accuracy numbers recorded |
| 14-15 | About page, README, slides, demo video, final deploy check | Backup video recorded; production URL tested on mobile data |

**Order rule:** the simulator and share card are first to cut. Core analysis, tactic tagging, India playbook and recovery mode are the pitch; protect them.

**Working with AI-assisted coding**

- Start by pasting this doc into your coding tool as the spec, plus the verdict JSON schema, and ask it to scaffold types and API routes from it. A shared schema keeps backend, UI and prompts consistent.
- Build in vertical slices (one feature, API to UI, then test) instead of all backend then all frontend.
- Write the Gemini prompt yourself and iterate it against the test file; this is where accuracy comes from, so do not accept a first draft.
- Have the tool generate the 40 simulator scenarios and 10 playbook entries as JSON, then review every one by hand for accuracy and safe content (no working phishing links or real phone numbers).
- Commit after every working slice so a bad generation can be rolled back in seconds.
- Ask the tool to add a type check and a schema validator at the API boundary; most demo-day failures come from malformed LLM output.

## Demo, evaluation and risks

**Demo script (4 minutes)**

1. **Hook (20 s):** show a real-looking "KYC expired, account will be blocked" SMS and ask who would tap it.
2. **Detect and explain (60 s):** paste it; show verdict, highlighted phrases, tactic chips (Authority, Urgency, Fear) and the lookalike domain registered days ago.
3. **Screenshot (30 s):** upload a WhatsApp job-offer screenshot; show it read and flagged as a task scam.
4. **Safe message (20 s):** paste a genuine bank OTP alert and show it marked Likely safe, proving it does not flag everything.
5. **Recovery (60 s):** click "I already acted on this", select "shared OTP" and "paid via UPI", show the ordered plan and copy the complaint summary.
6. **Learn (30 s):** play two simulator rounds, then show the Playbook.
7. **Close (20 s):** state the USP and the privacy and free-tier design.

**Evaluation plan (a number to show judges)**

- Build a labeled set of 50 messages: 30 scams across the 10 India types, 10 legitimate bank and delivery messages, 10 tricky ones (legitimate but urgent, scam without links).
- Record accuracy, false-positive rate on legitimate messages, and how many highlighted spans were valid substrings.
- Report the final numbers on one slide, with two failure cases and what you changed after seeing them.

**Risks and fallbacks**

| Risk | Impact | Fallback |
| --- | --- | --- |
| Gemini free quota hit during judging | Analyses fail | Cache, Groq fallback, rule-only verdict, pre-computed samples |
| LLM returns malformed JSON | UI breaks | Schema validation, one retry, then rule-based verdict |
| LLM hallucinates evidence | Loss of trust | Server drops highlights not found in the input |
| False positive on a real bank SMS | Embarrassing demo | Include legitimate samples in tests; prompt tells the model to say "Cannot verify" when unsure |
| Time overrun | Missing features | Cut simulator and share card first; freeze at hour 13 |
| Unsafe generated content | Reputation | Hand-review all scenarios; use fake domains and numbers only |
| Hindi output errors | Wrong guidance | Keep action steps static and translated once by hand; LLM translates only the summary |

**Pitch lines to prepare:** why explanation matters more than a score; why recovery mode is the missing half of every scam checker; how India-specific patterns beat generic phishing models; how the whole product runs on free tiers with no stored user data.

**Future work (one slide):** browser extension, WhatsApp bot, call-recording analysis, community reporting that clusters similar scams, and partnerships with banks for verified sender lists.
