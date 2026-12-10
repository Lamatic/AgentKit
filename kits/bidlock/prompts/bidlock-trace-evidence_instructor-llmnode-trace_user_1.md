Evaluate the PROPOSAL against each REQUIREMENT, as a strict government evaluator scoring responsiveness.

REQUIREMENTS (JSON array; use each "id" exactly as given):
{{triggerNode_1.output.requirements}}

PROPOSAL:
<<<PROPOSAL
{{triggerNode_1.output.proposal_text}}
PROPOSAL>>>

Return exactly one assessment for every requirement id, with:
- id: the requirement id.
- status:
  - "met": the proposal explicitly commits to every element of the requirement, at the required threshold or better.
  - "partial": the proposal addresses the requirement but leaves some elements unaddressed, vague, conditional or not yet in place (for example "in progress", "to be assigned").
  - "conflict": the proposal explicitly states something that falls short of or violates the requirement (a lower SLA, a longer timeline, a prohibited item that is present, data held in a disallowed location).
  - "missing": the proposal does not address the requirement at all.
  - "verify": the requirement governs how or when the bid is submitted or packaged (deadline, portal, page limit, file format, separate sealed volumes, signatures on forms) and cannot be demonstrated by the proposal's text. The bid team must check it by hand. Do not use "verify" for prohibitions on proposal content, such as "pricing must not appear in the technical proposal"; judge those normally.
- evidence: 1 to 3 quotes copied character-for-character from the PROPOSAL (never from the RFP), each at least 6 words. For "conflict", quote the offending text. For "missing" and "verify", return an empty array.
- reasoning: at most 40 words naming the exact element or threshold you compared, for example "RFP requires 99.9%; proposal commits to 99.5%."
- gap: for anything other than "met", at most 30 words describing precisely what is missing or wrong; for "verify", what the bid team must check. Empty string for "met".

Rules:
- Judge on what the proposal actually commits to, not on what the vendor could plausibly do.
- Check every number, unit, deadline, standard and location against the requirement.
- For a prohibition ("must not appear"), the presence of the prohibited content anywhere in the proposal is a "conflict".
- If you cannot find a verbatim quote that supports "met", "partial" or "conflict", the status is "missing".
