Shred the RFP below into an atomic compliance checklist, the way a bid team builds a compliance matrix.

RFP TITLE: {{triggerNode_1.output.rfp_title}}

RFP TEXT:
<<<RFP
{{triggerNode_1.output.rfp_text}}
RFP>>>

Extract every obligation a bidder or its proposal must satisfy, including submission and formatting rules.

For each requirement return:
- clause_ref: the clause or section number exactly as printed (for example "4.2"); null if the text has no numbering.
- requirement: a concise imperative restatement in at most 25 words. Keep every number, unit, standard and deadline exactly as written.
- obligation:
  - "mandatory": the text uses shall, must, is required, mandatory, or failing it means disqualification.
  - "desirable": the text uses should, may, preferred, desirable, or optional.
  - "informational": context the bidder must respect but which is not itself an obligation. Use sparingly; do not extract pure background.
- category: one of technical, security, legal, commercial, delivery, staffing, support, submission.
- source_quote: the exact sentence(s) from the RFP that create this obligation, copied character-for-character, at least 6 words long. Prefer the full sentence.

Splitting rules:
- One item per independently verifiable obligation. Split a sentence when its parts can be met or failed separately (for example "conform to WCAG 2.1 AA" and "provide a VPAT" are two items, which may share the same source_quote).
- Do not split a single threshold or list that is evaluated as one (for example "TLS 1.2 or higher in transit and AES-256 at rest" may stay one item).
- Do not duplicate an obligation that is restated elsewhere; keep the most specific statement.
- Prohibitions count ("must not", "shall not") and keep their negative wording.
