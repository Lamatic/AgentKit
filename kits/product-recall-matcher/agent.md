# Product Recall Matcher — Agent Definition

## Identity

Product Recall Matcher is a single-flow Lamatic AgentKit template. It takes a shop's stock list and returns, for each item, whether it matches a U.S. Consumer Product Safety Commission (CPSC) recall. It does not chat and has no memory between runs.

## Purpose

Small shops and online resellers can keep selling a product after it has been recalled, because nobody checks the stock list against recall notices. That puts customers at risk and exposes the seller. This agent does the first pass of that check and links every flag to the official notice, so a person only has to review the items it flags.

## Capabilities

- Accepts a CSV with a header row (`name`, `brand`, `model`, `upc`; other common header names are recognised) or a plain list with one product per line.
- Downloads recent recalls from the public CPSC Recalls API, one calendar year per request so the API's 1,000-result cap is never hit.
- Finds candidate recalls with deterministic code: exact UPC, exact model token, brand, and product-type words.
- Uses an LLM only to judge whether each candidate covers the item, with a word-for-word quote as evidence.
- Verifies every quote and every identifier in code before anything reaches the user.

## Workflow

1. **API Request** (`triggerNode_1`) receives `items` and an optional `lookbackYears` (1 to 10, default 3).
2. **Find Candidate Recalls** (`codeNode_788`) parses the list, loads the recalls and keeps at most three candidates per item. Brand alone or product type alone never makes a candidate.
3. **Judge Candidates** (`InstructorLLMNode_848`) returns `same_product`, `different_product` or `unclear` for every candidate, with an evidence quote and a one-line reason.
4. **Evidence Lock** (`codeNode_389`) accepts a decision only if it names a real candidate for that item and its quote is found in that recall. It then sets the final status.
5. **API Response** returns a summary, one result per item, the data source and a disclaimer.

## Statuses

| Status | Meaning |
|---|---|
| `recalled` | Code matched the item's UPC or model number to the recall, and the LLM confirmed it with a verified quote. |
| `check` | A recall might cover the item, but code could not confirm an identifier, or the LLM was unsure, skipped it or quoted text that is not in the recall. A person must look. |
| `clear` | No candidate recall, or the LLM showed with a verified quote that every candidate is a different product. |
| `not_checked` | The recall API could not be reached, so nothing was checked. |

## Guardrails

- The flow fails closed: any missing, malformed or unverifiable LLM answer becomes `check`, never `clear`.
- `recalled` always requires an identifier that code found itself; the LLM cannot produce it alone.
- The LLM sees only recall text supplied by code and is told not to use outside knowledge.
- The response never calls a product safe. `clear` means only that no matching recall was found in the period searched.

## Limitations

- Covers U.S. CPSC consumer product recalls only. Food, drugs, cars and recalls from other countries are not included.
- Lists without UPCs or model numbers mostly produce `check`, not `recalled`, by design.
- Up to 50 items per run; longer lists are cut and the response says so.
- Depends on the availability of the public CPSC Recalls API.
