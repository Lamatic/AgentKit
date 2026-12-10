You are helping the bidder close compliance gaps before submission.

RFP: {{triggerNode_1.output.rfp_title}}
COMPLIANCE SNAPSHOT: {{triggerNode_1.output.snapshot}}

GAPS TO FIX (JSON array; each has id, requirement, obligation, status, gap):
{{triggerNode_1.output.gaps}}

CURRENT PROPOSAL:
<<<PROPOSAL
{{triggerNode_1.output.proposal_text}}
PROPOSAL>>>

For every gap, return a fix:
- id: the gap id, exactly as given.
- fix_text: drop-in proposal text, in the bidder's voice and style, that would make the requirement fully met. Keep it to 120 words or fewer.
  - For "conflict" gaps, state the corrected commitment plainly, or say what must be removed and where it should move.
  - Use only facts already present in the proposal or the requirement. Any other fact, number, certification, name, date or price must be written as a placeholder, for example [CONFIRM: SOC 2 Type II report date] or [CONFIRM: technical lead name]. A deterministic guard will flag any unsupported specific you leave unmarked.
- placement: the proposal section where the text belongs (for example "2.2 Security Assurance", or "New section after 3.4").
- owner: the role that must act, for example "Security lead", "Bid manager", "Delivery director", "Legal".
- effort: "quick" (wording only), "moderate" (needs internal confirmation) or "significant" (needs a business or commercial decision).

Then return a summary:
- headline: one sentence on bid readiness that a bid director can act on.
- top_risks: up to 5 risks, most severe first. Unmet mandatory requirements and conflicts that could make the bid non-responsive come first.
- win_themes: up to 3 genuine strengths already evidenced in the proposal.
