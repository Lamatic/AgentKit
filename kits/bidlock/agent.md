# BidLock: Evidence-Locked RFP Compliance

## Overview
BidLock solves a costly, manual problem in bidding: before submitting, a bid team must confirm that its proposal answers every requirement in the RFP, and a single missed mandatory item can make the whole bid non-responsive. BidLock implements a three-flow Lamatic pipeline (shred, trace, remediate) behind a Next.js workbench. Its defining feature is the **Evidence Lock**: deterministic code nodes that refuse to accept any requirement the RFP does not contain, any evidence quote the proposal does not contain, or any specific commitment in a drafted fix that the bidder has not already made. The primary invoker is the bundled Next.js app, which orchestrates the flows through the Lamatic SDK; the flows can also be called directly over Lamatic's GraphQL API.

---

## Purpose
After BidLock runs, a bid manager has a compliance matrix they can trust: every requirement is listed with its clause, obligation (must, should, note) and category; every verdict is backed by highlighted proposal text with exact character offsets; and every gap comes with drop-in fix text, an owner, an effort estimate and a placement in the proposal.

LLMs are good at reading an RFP and judging coverage, and bad at admitting when they cannot find evidence: they paraphrase, merge sentences or invent a reassuring quote. In compliance work that is the worst possible failure, because a false "met" hides the gap that disqualifies the bid. BidLock therefore separates judgement from proof. Models propose; code verifies. A verdict that cannot be proven is downgraded, and the UI shows exactly what was discarded and why.

The result is a bid-readiness verdict computed deterministically from the verified matrix: any unmet mandatory requirement (conflict or missing) is flagged as a non-responsive risk regardless of the overall percentage, because evaluators typically screen those bids out before scoring them.

## Flows

### `bidlock-extract-requirements` (BidLock 1: Shred the RFP)
- **Env key:** `BIDLOCK_EXTRACT_REQUIREMENTS`
- **Trigger:** API request (GraphQL, realtime). Inputs: `rfp_text` (string, required), `rfp_title` (string, optional).
- **What it does:**
  1. `API Request` receives the RFP text (the app sends long RFPs in ~12,000-character chunks on paragraph, line or sentence boundaries, in parallel; consecutive chunks overlap by up to 1,200 characters so an obligation that crosses a cut is whole in one chunk, and requirements that end inside the overlap are kept only from the earlier chunk).
  2. `Shred RFP` (Instructor LLM, JSON schema) returns candidate requirements, each with `clause_ref`, `requirement`, `obligation`, `category` and a verbatim `source_quote`.
  3. `Lock Requirements` (code) locates every `source_quote` in the RFP. Requirements whose source cannot be found are rejected as hallucinated. Obligations are corrected only when the verified source text is unambiguous: binding verbs alone (shall/must/is required; "is not required to" does not count) make the item mandatory, and optional verbs alone (should/may/preferred) turn a mandatory label into desirable; "May" in a date (next to a number, or after a date word such as "by", "in" or "until") is not treated as optional, whatever its letter case. A sentence containing both keeps the model's per-item label, because it holds more than one obligation. Words such as "mandatory" do not count as binding verbs, because they also appear in meta statements ("failure to meet any mandatory requirement…"). Duplicates are merged on the complete normalized requirement text (punctuation inside numbers and currency symbols before them are kept, so "1.5 hours" and "15 hours", or "$500" and "€500", stay distinct), and survivors are ordered by position and given IDs.
  4. `API Response` returns `requirements`, `rejected` and `stats`.
- **When to use:** the first step of every run, or alone to produce a compliance checklist from an RFP.
- **Output:** `requirements[]` with `source: {quote, start, end}` offsets into the RFP; `rejected[]` with reasons; `stats` counts.
- **Dependencies:** an instructor-capable text model.

### `bidlock-trace-evidence` (BidLock 2: Trace evidence + Evidence Lock)
- **Env key:** `BIDLOCK_TRACE_EVIDENCE`
- **Trigger:** API request. Inputs: `requirements` (JSON string array of `{id, clause_ref, requirement, obligation, rfp_text}`), `proposal_text` (string).
- **What it does:**
  1. `Trace Evidence` (Instructor LLM) assesses each requirement as `met`, `partial`, `conflict`, `missing` or `verify` (a submission or packaging rule, such as a deadline or page limit, that no proposal text can show), quoting 1–3 passages from the proposal, with reasoning and a gap description.
  2. `Evidence Lock` (code) locates every quote in the proposal, tolerant only of typography (case, whitespace, curly quotes, dashes, line-break hyphenation, bullet and markdown marks; `>` is dropped only as blockquote markup at the start of a line, so comparisons such as "> 4 hours" stay part of the evidence). Segments joined by `...` must appear in order within 800 characters of each other (measured in normalized text), and the returned span covers the whole passage including the skipped text. Spans that fall outside the document are rejected. Unfound quotes are rejected. A met/partial/conflict verdict with no verified quote becomes `missing` (a `verify` item needs no quote and stays `verify`); a requirement the model did not return is flagged `not_assessed`; a `met` verdict whose evidence shares almost no keywords with the requirement becomes `partial`. Verified quotes are returned with character offsets.
  3. `API Response` returns `matrix` and `lock` statistics (quotes claimed, verified, rejected, verdicts downgraded).
- **When to use:** after extraction; the app sends requirements in batches of 8, three at a time.
- **Dependencies:** an instructor-capable text model with a context window large enough for the proposal.

### `bidlock-draft-remediation` (BidLock 3: Draft guarded fixes)
- **Env key:** `BIDLOCK_DRAFT_REMEDIATION`
- **Trigger:** API request. Inputs: `gaps` (JSON string array of `{id, requirement, source_quote, obligation, status, gap}`), `proposal_text`, `rfp_title`, `snapshot` (a one-line score summary).
- **What it does:**
  1. `Draft Fixes` (Instructor LLM) writes drop-in proposal text for each gap, with placement, owner and effort, plus a bid-level summary (headline, top risks, strengths to keep).
  2. `Guard Commitments` (code) scans each draft for concrete specifics (money, percentages, durations, counts with a unit such as "3 regions" or "2 replicas", other numbers of two or more digits, years, certifications such as ISO 27001, SOC 2, FedRAMP, PCI DSS, CMMI) and wraps every occurrence that does not appear, as a whole token, in the proposal or the requirement as `[CONFIRM: ...]`. A fix for a `missing` or `conflict` requirement adds or changes a commitment by definition; if it carries no placeholder, the guard appends `[CONFIRM: <owner> sign-off on this commitment]` and sets `signoff_required`. If the draft already holds any complete placeholder (for example `[CONFIRM: technical lead name]`), that placeholder already forces a human review, so no sign-off marker is added, `signoff_required` stays false and the UI shows no separate sign-off note. A bare single-digit number with no unit (for example "5") is not marked.
  3. `API Response` returns `fixes`, `summary` and `guard` statistics.
- **When to use:** after tracing, for non-met mandatory and desirable requirements. The app prioritises mandatory conflicts, then mandatory missing, then partials, and drafts up to 15 fixes in batches of 5.

## Guardrails
- **Deterministic verification:** three code nodes enforce source traceability; none of them call a model.
- **Prompt-injection resistance:** both documents are delimited and declared as data in every prompt; the constitution instructs the model to ignore embedded instructions; and even a successful injection cannot produce a "met" without a verbatim quote from the proposal.
- **Fewer invented commitments:** fixes must use placeholders, the guard marks unsupported specifics the model forgets, and fixes for missing or conflicting requirements need owner sign-off. The guard cannot recognise every new claim (for example a new capability inside a fix for a partial gap), so drafts are presented as suggestions for human review.
- **Provider failures are retried, not hidden:** each lock reports an `upstream_error` when the model node returned an error instead of data, and the remediation guard reports `missing_ids` for gaps the model skipped; the app retries those.
- **Honest limits:** the lock proves evidence exists, not that it is persuasive. The UI says so, and labels a downgraded model's reasoning as "not upheld".

## Integration reference
| Step id | Env key | Inputs | Outputs |
|---|---|---|---|
| `bidlock-extract-requirements` | `BIDLOCK_EXTRACT_REQUIREMENTS` | `rfp_text`, `rfp_title` | `requirements`, `rejected`, `stats` |
| `bidlock-trace-evidence` | `BIDLOCK_TRACE_EVIDENCE` | `requirements`, `proposal_text` | `matrix`, `lock` |
| `bidlock-draft-remediation` | `BIDLOCK_DRAFT_REMEDIATION` | `gaps`, `proposal_text`, `rfp_title`, `snapshot` | `fixes`, `summary`, `guard` |

Shared credentials: `LAMATIC_API_URL`, `LAMATIC_PROJECT_ID`, `LAMATIC_API_KEY`.

## Reliability
- The app treats an unusable flow result as a failure and retries it up to three times with backoff: no stats from extraction, every requirement `not_assessed` in a trace batch, or no fixes from remediation. When a trace batch comes back with only some requirements `not_assessed`, the app asks again for just those; any still unanswered are counted as missing and shown as "Not assessed" so a person can check them. Remediation likewise retries gaps listed in `missing_ids`, including drafts that came back empty. Model providers can fail inside a flow (for example `503 high demand`) while the flow itself still reports success.
- Recommended model: a stable Gemini 3.5 Flash class model with a long context window. Preview models are more often throttled.

## Scoring
Mandatory requirements weigh 3 and desirable ones 1; met earns full credit, partial half, conflict and missing nothing. `verify` items and informational notes are excluded from the score (a note counts only if the proposal contradicts it). Verdicts: **Not ready to submit** when any mandatory requirement is in conflict or missing; **Close the gaps** when mandatory items are only partly covered or readiness is below 85%; **Ready to submit** otherwise.
