# ToR Fit Scorer

## Overview
ToR Fit Scorer is a bid-qualification agent for consultancy procurement. Given a Terms of Reference (ToR) or Request for Expressions of Interest and an applicant's CV or firm profile, it reproduces the evaluation a procurement panel would run. It returns a weighted score built on verified evidence, a pass/fail check of mandatory requirements, a Go / Go-with-fixes / No-go verdict and a draft Expression of Interest (EOI). The kit has one Lamatic flow and a Next.js app that calls it through a server action.

## Purpose
The agent helps consultants and small firms spend their bidding time where they can win, and present their real experience in the client's own terms. It is built on one principle: **the LLM proposes, code decides.** Language models extract the criteria, score the applicant and write the letter. Deterministic code verifies every evidence quote against the applicant's own text, applies the weights and decides the verdict. As a result the agent can lower an unsupported score, but it can never raise one.

## Flows

### `tor-fit-scorer`
- **Env key:** `TOR_FIT_SCORER`
- **Trigger:** API Request (`graphqlNode`, realtime)
- **Input:** `tor_text` (string, required), `profile_text` (string, required), `applicant_name` (string, optional)

#### Node chain
1. **API Request** receives the payload.
2. **Extract Criteria** (`InstructorLLMNode`) reads only the ToR and returns a schema-validated frame:
   - assignment metadata
   - `mandatory_requirements[]` with ids `M1…`
   - `evaluation_criteria[]` with ids `C1…`, each with a weight and `weight_stated`
   - `submission_checklist[]`
3. **Score Fit** (`InstructorLLMNode`) scores the profile 0–100 per criterion on a fixed rubric. It returns verbatim evidence quotes and concrete gaps, and marks each mandatory requirement `met`, `not_met` or `unclear`.
4. **Compute Verdict** (`codeNode`) does the following:
   - verifies the quotes and removes any that are not found in the profile
   - caps unevidenced scores at 40 and downgrades unevidenced `met` to `unclear`
   - normalises the weights and computes the weighted score
   - applies the fixed verdict rule
   - reports integrity counts
5. **Draft EOI** (`LLMNode`) writes a Markdown EOI from the verified report only, ordered by weight.
6. **API Response** returns `{ report, cover_letter }`.

#### Output
- `report.verdict`: `go`, `go-with-fixes` or `no-go`
- `report.weighted_score`: 0–100
- `report.criteria[]`: weight, model score, final score, weighted points, rationale, verified evidence, gaps, flags
- `report.mandatory[]`: status, verified evidence, note, flags
- `report.submission_checklist[]` and `report.suggested_improvements[]`
- `report.integrity`: quotes checked, verified and removed
- `cover_letter`: Markdown EOI

## Guardrails
- No fabricated experience: evidence must be verbatim, and code checks every quote. When a quote is rejected, the model's rationale or note for it is withheld too.
- The Draft EOI node receives only verified quotes (`eoi_input`), never model rationales, gaps or notes. The letter is still AI-written, so the app asks the user to check every claim before sending.
- If the ToR has more qualification-gate sentences than mandatory requirements were extracted, the extraction is flagged `possibly_incomplete` and the verdict can never be "go". This is a heuristic safety net, not a guarantee.
- Code guarantees that evidence quotes appear in the CV. It does not prove what a quote demonstrates, and the letter is AI-written, so the applicant must review it.
- Protected characteristics are never decided automatically. The prompts move eligibility rules based on them to the submission checklist; in code, any criterion, requirement or ToR qualification sentence that may mention one is kept out of the score, listed under `excluded` for manual review, and blocks a "go".
- Code proves that a quote exists in the CV, not what it demonstrates; No-go reasons show the quote relied on so the applicant can confirm it.
- A `met` or `not_met` status without a verified quote becomes `unclear`, so the model can neither pass nor veto a bid without evidence.
- ToR and CV text are treated as data; embedded instructions are ignored.
- Verdicts are decision support, not a prediction of panel outcomes.

## When to use
- Bid / no-bid triage across many ToRs.
- Tailoring an EOI to a specific ToR's weighted criteria.
- Spotting disqualifying gaps before submission.

## When not to use
- Full technical or financial proposals for firms (methodology, work plan, pricing).
- PDF or scanned inputs without text extraction.
- Legal interpretation of procurement regulations.
