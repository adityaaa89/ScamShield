# Scam Shield — Antigravity Workspace Rules

## Environment & Terminal (Windows)
- Native shell is PowerShell (`pwsh`). Never use Unix commands (`rm -rf`, `ls`, `export`) or bash syntax.
- Always run non-interactive verification commands cleanly (e.g., `npm run typecheck`, `npm run build`, `npx tsx scripts/eval.ts`).
- After every vertical slice, run `npm run typecheck` and fix all errors before finishing.

## Hackathon Automated Grading Guardrails
- **API Contract Lock:** `POST /api/analyze` MUST accept `{ type: "text" | "url" | "email" | "image", content: string, lang?: "en" | "hi" }` and ALWAYS return HTTP 200 with the exact `VerdictResponse` JSON shape (or HTTP 400 on invalid input, HTTP 429 on rate limit). Never return unhandled 500s or raw strings.
- **Substring Integrity:** Every item in `highlights` MUST be an exact, case-sensitive substring of the original `content` (or extracted OCR text for images). Filter out any LLM highlight that fails `sourceText.includes(h.text)`.
- **Deterministic Score Floor:** Rule engine + URL analyzer compute `baseScore` (0-100). The LLM may only adjust `risk_score` within `[baseScore - 15, baseScore + 15]` clamped to `0..100`.
- **Current Models:** Use `gemini-3.8-flash` (or `gemini-3.6-flash` fallback) via `@google/genai` SDK with `responseSchema` structured output. Use Groq (`llama-3.3-70b-versatile`) as text fallback.
- **No Database:** Zero user PII stored. Mask OTPs, 12-16 digit card numbers, and phone numbers before hashing/caching in Upstash Redis or sending to external LLMs.