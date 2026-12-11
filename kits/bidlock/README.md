# BidLock: evidence-locked RFP compliance

**Find what your proposal misses before the evaluator does, and get proof for every verdict.**

BidLock reads an RFP and your draft proposal and builds the compliance matrix a bid team would otherwise spend days on: every requirement, whether your proposal meets it, the exact text that shows it, and a drafted fix for each gap.

Asking an LLM "does my proposal cover this?" has one dangerous failure mode: it says yes and quotes something that isn't there. In bidding, a false "met" hides the one gap that gets you disqualified. BidLock separates judgement from proof. **Models propose; code verifies.**

![BidLock verdict, compliance strip and Evidence Lock receipt](assets/bidlock-verdict.png)

## The Evidence Lock

Three deterministic code nodes (no AI) sit after each model step:

| Lock | What the model does | What the code enforces |
|---|---|---|
| **Requirement lock** | Lists every obligation in the RFP, with a source quote | The quote must exist in the RFP, otherwise the requirement is dropped as invented. The model's obligation label is corrected when the source sentence is unambiguous: binding verbs only (shall, must, is required) make it mandatory; optional verbs only (should, may, preferred) turn a mandatory label into desirable. A sentence with both keeps the model's per-item label. "May" in a date (next to a number, as in "15 MAY 2027", or after a word such as "by" or "in") is not read as optional, in any letter case. |
| **Evidence lock** | Judges each requirement `met`, `partial`, `conflict`, `missing` or `verify` (a submission rule only a person can check) and quotes the proposal | Every quote must be found in the proposal (tolerant only of case, whitespace, curly quotes, dashes, hyphenation and bullets; a `>` counts as markup only at the start of a line, so "> 4 hours" still matters; quoted segments joined by `...` must appear in order, at most 800 characters apart, measured in normalized text). A `met`, `partial` or `conflict` verdict with no verified quote drops to `missing`; a `verify` item needs no quote and stays `verify`. Verified quotes return character offsets for highlighting. |
| **Commitment guard** | Drafts drop-in text to close each gap | Any price, percentage, duration, count with a unit ("3 regions"), number of two or more digits, year or certification that isn't already in the proposal or the requirement is wrapped as `[CONFIRM: …]`. A fix for a missing or conflicting requirement changes a commitment by definition, so if the draft holds no `[CONFIRM: …]` placeholder at all, the guard adds `[CONFIRM: <owner> sign-off on this commitment]`. This narrows unagreed commitments but cannot catch all of them (for example a new name or capability inside a fix for a partial gap), so every draft needs human review. |

The result is a matrix where every "met" can be clicked open to show the highlighted proposal passage, and every rejected quote is shown struck through, so you can see exactly where the model was overruled.

![A conflict opened in the matrix: the RFP clause, the verified proposal passage highlighted at its character offsets, and a fix that needs sign-off](assets/bidlock-evidence.png)

## Results on the sample

A real run of the deployed flows (Gemini 3.5 Flash) on the bundled sample RFP and proposal:

| What BidLock found | |
|---|---|
| Requirements extracted from the RFP | 34 (28 mandatory, 4 desirable, 2 notes); all 34 located in the RFP |
| Evidence quotes cited by the model | 30; all 30 found verbatim in the proposal |
| Conflicts caught | 8, including pricing inside the technical volume, backups replicated to Canada against a US-only rule, a 99.5% SLA against 99.9%, an 8-hour RTO against 4 hours, 72-hour incident notice against 24 hours, and 3 years of data migration against 5 |
| Submission rules routed to a manual check | 4 (portal and deadline, page limit, signed declaration, sealed pricing volume) |
| Fixes drafted | 13; the guard required sign-off on 9 that change or add a commitment, including one where the model claimed an open-data feed the proposal never mentions |

During development the lock also caught real model mistakes: a "mandatory" upgrade triggered by the word *mandatory* in a meta statement (now fixed by matching binding modal verbs only), and empty results when the provider returned `503 high demand` (now retried; see below).

The screenshots above come from that run, replayed through the app, so the stage timings shown are the replay's.

## What you get

- **A verdict**: *Not ready to submit* if any mandatory requirement is in conflict or missing, *Close the gaps* if mandatory items are only partly covered or readiness is below 85%, or *Ready to submit*, plus a weighted readiness score (mandatory ×3, desirable ×1). Submission rules that no proposal text can show (deadline, portal, page limit) go to a **check by hand** list instead of the score, and informational clauses appear as **notes** unless the proposal contradicts them.
- **A compliance strip**: one cell per requirement in RFP order, colored by status. Tall cells are mandatory. Select a cell to jump to it.
- **An Evidence Lock receipt**: how many quotes were verified or rejected, how many verdicts were downgraded, and how many invented requirements and unsupported specifics were caught.
- **A compliance matrix**: filter by status, mandatory-only or search. Each row opens to show the RFP clause beside the proposal evidence in context.
- **Conflicts, not just gaps**: BidLock flags proposal text that contradicts the RFP, such as a lower SLA, a longer timeline, data stored in a disallowed country, or pricing in a technical volume where it is prohibited.
- **Fix drafts** with placement, owner and effort, plus a briefing of the top risks and the strengths to keep.
- **Exports**: the matrix as CSV for your tracker, or the full run as JSON.
- **Input**: paste text, or upload PDF, DOCX, TXT or Markdown files.

## Architecture

```
Next.js workbench (apps/)
   │  server actions (actions/orchestrate.ts)
   ▼
1  bidlock-extract-requirements   RFP chunks ─▶ Shred RFP (LLM) ─▶ Lock Requirements (code)
2  bidlock-trace-evidence         batches of 8 ─▶ Trace Evidence (LLM) ─▶ Evidence Lock (code)
3  bidlock-draft-remediation      prioritised gaps ─▶ Draft Fixes (LLM) ─▶ Guard Commitments (code)
   │
   ▼
Deterministic scoring and verdict (apps/lib/scoring.ts) ─▶ strip, receipt, matrix, CSV
```

- Long RFPs are split on paragraph boundaries and shredded in parallel; offsets are mapped back to the full document.
- Requirements are traced in batches of 8, three batches at a time, so large tenders stay inside model context and request timeouts.
- Every flow call is retried with backoff when the model returns nothing usable (for example a provider `503 high demand` inside a flow that still reports success), so a busy provider slows a run down instead of silently emptying it.
- Gaps are fixed in priority order (mandatory conflicts, then mandatory missing, then partials), up to 15 per run, in parallel batches of 5.

## Setup

### 1. Build the flows in Lamatic Studio

Create a project at [studio.lamatic.ai](https://studio.lamatic.ai), then create the three flows in `flows/` (they are Studio "Export as AgentKit" files, so every prompt, script and model config is referenced by path). Each flow is the same four-node shape: **API Request → Instructor LLM → Code → API Response**.

| Flow | Instructor LLM prompts (`prompts/`) | Code node (`scripts/`) | Response mapping |
|---|---|---|---|
| `bidlock-extract-requirements` | `…_instructor-llmnode-shred_system_0.md`, `…_user_1.md` | `…_code-node-lock_code.ts` | `requirements`, `rejected`, `stats` |
| `bidlock-trace-evidence` | `…_instructor-llmnode-trace_system_0.md`, `…_user_1.md` | `…_code-node-evidence_code.ts` | `matrix`, `lock` |
| `bidlock-draft-remediation` | `…_instructor-llmnode-fix_system_0.md`, `…_user_1.md` | `…_code-node-guard_code.ts` | `fixes`, `summary`, `guard` |

The JSON schemas for each Instructor node are in the flow files. Pick a model with a large context window and solid instruction following. The kit was built and tested with Gemini 3.5 Flash; prefer a stable model over a preview one, since preview models are often throttled under load (BidLock retries empty results, but a stable model avoids the wait). Deploy all three flows and copy their Flow IDs.

### 2. Run the app

```bash
cd kits/bidlock/apps
cp .env.example .env.local   # fill in the values below
npm install
npm run dev                  # http://localhost:3000
```

| Variable | Where to find it |
|---|---|
| `LAMATIC_API_URL` | Studio → Settings → API Docs → Endpoint |
| `LAMATIC_PROJECT_ID` | Studio → Settings → Project → Project ID |
| `LAMATIC_API_KEY` | Studio → Settings → API Keys |
| `BIDLOCK_EXTRACT_REQUIREMENTS` | Flow ID of `bidlock-extract-requirements` |
| `BIDLOCK_TRACE_EVIDENCE` | Flow ID of `bidlock-trace-evidence` |
| `BIDLOCK_DRAFT_REMEDIATION` | Flow ID of `bidlock-draft-remediation` |

Select **Load the sample** to try a fictional city 311 RFP against a vendor proposal that has real gaps and conflicts: backups replicated to Canada against a US-only residency rule, pricing inside the technical volume, a 99.5% SLA against a required 99.9%, and a SOC 2 Type II report that is still in progress.

### 3. Deploy

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/Lamatic/AgentKit&root-directory=kits%2Fbidlock%2Fapps&env=LAMATIC_API_URL,LAMATIC_PROJECT_ID,LAMATIC_API_KEY,BIDLOCK_EXTRACT_REQUIREMENTS,BIDLOCK_TRACE_EVIDENCE,BIDLOCK_DRAFT_REMEDIATION&envDescription=Lamatic%20project%20credentials%20and%20the%20three%20BidLock%20flow%20IDs)

## Calling the flows directly

```ts
import { Lamatic } from "lamatic";

const lamatic = new Lamatic({ endpoint: LAMATIC_API_URL, projectId: LAMATIC_PROJECT_ID, apiKey: LAMATIC_API_KEY });
const { result } = await lamatic.executeFlow(BIDLOCK_EXTRACT_REQUIREMENTS, { rfp_text, rfp_title });
// result.requirements[i].source = { quote, start, end }   (offsets into rfp_text)
```

## Design decisions and limits

- **Why quotes, not citations to page numbers?** Quotes can be verified mechanically and highlighted in place; page numbers can't.
- **Typography-tolerant, not fuzzy.** The lock ignores case, whitespace, quote styles, dashes, hyphenation and bullets, nothing more. A quote may skip text with `...` if its segments appear in order within 800 characters of each other (measured in the normalized text, so collapsed whitespace and dropped bullets do not count); the verified span then covers the whole passage, including the skipped words, so the highlight shows exactly what the evidence spans. A paraphrase fails, by design.
- **Drafted fixes are suggestions.** The commitment guard catches unsupported specifics and asks for sign-off on fixes that change or add a commitment, but it cannot recognise every new claim. Review every draft before it goes into a bid.
- **Proof of presence, not of persuasiveness.** The lock proves the evidence exists. Whether it fully answers the requirement is still the model's judgement, which is why the reasoning is shown and a human should review the matrix before submission.
- **Prompt injection.** Documents are delimited and declared as data, and even a successful injection cannot produce a "met" without a verbatim quote from the proposal.
- **Scanned PDFs** need OCR first; BidLock reads text layers only.
- **Limits.** Documents up to 150,000 characters each; drafts for up to 15 gaps per run (the rest are still listed in the matrix).

## Files

```
kits/bidlock/
├── lamatic.config.ts        kit metadata and the three flow steps
├── agent.md                 agent identity and flow reference
├── constitutions/default.md guardrails shared by all flows
├── flows/                   the three exported Lamatic flows
├── prompts/                 system and user prompts
├── scripts/                 the three deterministic lock nodes
├── model-configs/           model settings per LLM node
├── assets/                  screenshots used in this README
└── apps/                    Next.js workbench
    ├── actions/orchestrate.ts   calls the flows via the Lamatic SDK
    ├── lib/                     scoring, chunking, CSV export, types
    ├── components/              workbench, strip, matrix
    └── public/samples/          fictional sample RFP and proposal
```
