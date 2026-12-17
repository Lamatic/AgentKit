# ToR Fit Scorer

> Should I bid on this consultancy? Paste the Terms of Reference and your CV. The kit scores you the way an evaluation panel would, using the ToR's **own weighted criteria**. It matches every evidence quote against your CV text, gives a **Go / Go-with-fixes / No-go** verdict, and drafts an Expression of Interest from the quotes that matched.
>
> **What is guaranteed, and what is not:** code guarantees that every quote shown as evidence appears in your CV. It does not prove that a quote fully supports the criterion, and the letter is AI-written. Review the scores and check every claim in the letter before you send it.

## The problem

Independent consultants and small firms bidding on government and development-partner work (World Bank, AfDB, UN, EU) see dozens of ToRs a month. For each one they have to:

1. Find the **mandatory requirements** buried in the qualifications section. Missing one means automatic disqualification.
2. Work out how the panel will **score** them. ToRs usually state weighted criteria such as "Experience in similar assignments – 35 points".
3. Decide whether it is worth bidding, then rewrite the cover letter so it maps to those criteria.

That takes hours per ToR, and generic AI tools make it worse in one important way: they **invent or inflate experience**. In procurement, an overstated EOI wastes the bid at best and gets the applicant blacklisted at worst.

## The approach: the LLM proposes, code decides

```text
API Request (tor_text, profile_text, applicant_name)
   │
   ▼
Extract Criteria  ── InstructorLLM, reads ONLY the ToR ──► mandatory reqs (M1…), weighted criteria (C1…), checklist
   │
   ▼
Score Fit         ── InstructorLLM, fixed 0–100 rubric ──► per-criterion score + verbatim evidence quotes + gaps
   │
   ▼
Compute Verdict   ── deterministic code node ───────────► verify quotes, cap/downgrade, weight, verdict
   │
   ▼
Draft EOI         ── LLM, verified evidence only ───────► Markdown Expression of Interest
   │
   ▼
API Response { report, cover_letter }
```

Design choices:

- **Two-pass evaluation.** The criteria are extracted from the ToR *before* the model sees the CV, so the evaluation frame cannot drift towards whatever the applicant happens to have.
- **Evidence verification in code.** Every quote returned by the scoring model is matched against the CV text, ignoring whitespace, case and curly quotes. Quotes that are not found are removed. A criterion scored above 40 with no surviving evidence is **capped at 40**. A mandatory requirement marked "met" with no surviving evidence is **downgraded to "not evidenced"**. The report shows how many quotes were checked, verified and removed.
- **Deterministic verdict.** Code normalises the weights to 100 and computes the score; the LLM does neither:
  - any mandatory requirement *not met* → **No-go**
  - score ≥ 70 and every mandatory requirement evidenced → **Go**
  - score ≥ 55 → **Go with fixes**
  - otherwise → **No-go**

  The thresholds are constants at the top of the code node.
- **An honest EOI.** The cover-letter step receives only `eoi_input`: criterion names, weights and verified quotes. It never sees model rationales, gaps or notes, and it is told never to claim a mandatory requirement that is not "met". The letter is still AI-written, so the app asks the user to check every claim before sending.
- **Narrative follows evidence.** When a quote is rejected, the model's rationale or note that relied on it is withheld too, so an unsupported claim cannot survive in prose.
- **A safety net for missed requirements.** If the ToR has more sentences that look like qualification gates than mandatory requirements were extracted (mandatory phrasing such as "must", "minimum" or "will not be considered", plus a degree, years of experience, certification or similar), the report flags the extraction as possibly incomplete and never returns **Go**. This is a heuristic, so it can miss unusual phrasing.
- **Protected characteristics are never decided automatically.** The prompts move eligibility rules based on nationality, age, gender or similar to the submission checklist. In code, anything that may mention one (a criterion, a requirement or a qualification sentence in the ToR) is kept out of the score, listed for the applicant to review, and blocks a **Go**. Keyword matching can also flag professional items (e.g. "experience processing visas"), which is why such items block Go instead of being silently dropped.
- **No verdict without evidence, either way.** A requirement marked "met" or "not met" needs a verified quote. Without one it becomes "not evidenced", so the model can neither pass nor veto a bid on its own say-so.
- **Known limit: meaning, not just presence.** Code proves a quote exists in the CV; it cannot prove what the quote demonstrates. That judgment comes from the scoring model, so a No-go reason shows the quote it relied on and asks the applicant to confirm it.
- **Explicit assumptions.** When a ToR gives no weights, the model infers them and marks them `weight_stated: false`, and the UI labels them "partly inferred".

## What's in the kit

| Path | Purpose |
|---|---|
| `flows/tor-fit-scorer.ts` | The Lamatic flow (6 nodes) |
| `prompts/` | System and user prompts for Extract Criteria, Score Fit and Draft EOI |
| `scripts/tor-fit-scorer_compute-verdict.ts` | Code node: evidence verification, weighting and verdict |
| `model-configs/` | Model settings for the three LLM nodes (Gemini 3.5 Flash-Lite by default; fast, non-thinking models keep each node under the 60 s limit) |
| `constitutions/default.md` | Guardrails: no fabrication, no scoring on protected characteristics, ToR and CV treated as data |
| `assets/` | Fictional sample ToR and CV used for `testInput` and the "Load sample" button |
| `apps/` | Next.js 16 app (server action + results UI) |

## Setup

### 1. Deploy the flow in Lamatic Studio
1. Sign in at [studio.lamatic.ai](https://studio.lamatic.ai) and create a project.
2. Create a new flow named `tor-fit-scorer` from this kit's flow definition. If you build it by hand, follow the node walkthrough in the header comment of `flows/tor-fit-scorer.ts`.
3. Add an LLM credential (e.g. Gemini) and select it on the three model nodes.
4. Run it with the test input (the sample ToR and CV), then **Deploy**.
5. Copy the **Flow ID**, plus your **API key**, **Project ID** and **API endpoint** from Settings.

### 2. Run the app
```bash
cd kits/tor-fit-scorer/apps
cp .env.example .env.local   # fill in the four values
npm install
npm run dev                  # http://localhost:3000
```

| Variable | Where to find it |
|---|---|
| `TOR_FIT_SCORER` | Flow → Details → Flow ID |
| `LAMATIC_API_URL` | Settings → API Docs → Endpoint |
| `LAMATIC_PROJECT_ID` | Settings → Project → Project ID |
| `LAMATIC_API_KEY` | Settings → API Keys |
| `TOR_FIT_SCORER_RATE_LIMIT` | Optional. Scoring requests allowed per client IP per 10 minutes (default 5) |

### 3. Deploy to Vercel
Use the deploy link in `lamatic.config.ts`. It sets `root-directory=kits/tor-fit-scorer/apps` and asks for the four variables above.

Each scoring request runs three model calls on your Lamatic project. The server action has a small per-IP rate limit, but it keeps its state in memory on each server instance. For a public deployment, also turn on Vercel Deployment Protection or put the app behind your own sign-in.

## API

```jsonc
// Request payload
{ "tor_text": "…", "profile_text": "…", "applicant_name": "Amina Yusuf" }

// Response (abridged)
{
  "report": {
    "verdict": "go-with-fixes",
    "verdict_reason": "Weighted score 75/100, but 1 mandatory requirement(s) are not evidenced…",
    "weighted_score": 75,
    "criteria": [{ "id": "C2", "criterion": "…", "weight": 35, "score": 92, "evidence": ["…"], "gaps": [], "flags": [] }],
    "mandatory": [{ "id": "M4", "requirement": "Fluency in English", "status": "unclear", "flags": ["Downgraded from met…"] }],
    "integrity": { "quotes_checked": 9, "quotes_verified": 7, "quotes_removed": 2 }
  },
  "cover_letter": "**Subject: EOI – …**\n\nDear …"
}
```

## Tradeoffs and limits

- **Text in, text out.** PDFs must be converted to text first. File parsing was left out to keep the kit focused.
- **The letter preview is plain text.** Model-generated Markdown is rendered without images, links or raw HTML, so viewing a draft never contacts an outside address.
- **Exact-match verification** can reject a genuine quote that the model reformatted, e.g. by joining lines from a bullet list. In that case the score is capped. This is deliberate: a false "not evidenced" is cheaper than a fabricated claim. The flag tells the user why.
- **Shortlisting stage only.** The kit covers EOIs and individual-consultant selection, not full technical or financial proposals.
- **Decision support, not a guarantee.** Panels apply their own judgement and the agency's procurement regulations.

## Author

Abdirisaq Macalin, built for the Lamatic AgentKit Challenge.
