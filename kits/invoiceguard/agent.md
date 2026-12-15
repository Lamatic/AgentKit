# InvoiceGuard

## Overview
InvoiceGuard checks a vendor invoice against the purchase order and the goods receipt note before payment, and flags GST mistakes common in Indian invoices. A language model reads the documents and explains the result. Code does every calculation, so the money figures can be trusted.

## Purpose
Accounts teams in small and mid-size companies match invoices to POs and goods receipts by hand. Overbilling (higher rate, more units than received, unordered lines) and wrong GST (CGST+SGST on an inter-state supply, wrong slab, invalid GSTIN) get missed. InvoiceGuard does the match in seconds, says whether to hold or pay, and drafts the email to the vendor.

## Flows

### invoice-audit
- **Trigger:** GraphQL API request with `po_text`, `invoice_text`, `grn_text` (plain text of each document).
- **Processing:**
  1. Document Extractor (LLM) transcribes all three documents into one JSON object. No calculation.
  2. Three Way Match and GST Checker (code node) matches lines by HSN and description, compares quantities and rates, checks line maths, GSTIN format and check digit, IGST vs CGST+SGST from state codes, GST slab and amount, and the grand total. Values not found in the source text are marked unverified and not used.
  3. Audit Explainer (LLM) writes a headline, short explanation, next steps and a vendor email using only figures from the checker.
- **Response:** `{ audit, explanation }`. `audit.verdict` is HOLD, REVIEW or APPROVE.
- **When to use:** before approving any vendor invoice for payment.
- **Dependencies:** one text-generation model credential in Lamatic, used by both LLM nodes.

## Guardrails
- The extractor only transcribes. The explainer only explains. Neither does maths.
- Numbers that can't be found in the original document are reported as unverified, never used silently.
- Instructions written inside uploaded documents are treated as data and ignored.
- No payment, approval or email is sent automatically. The user decides.
- Not tax or legal advice. For filing, penalties or credit eligibility the user is told to check with a CA.
- Bank or payment details from the invoice are not repeated in the output.

## Integration Reference
| Service | Used for | Credential |
|---|---|---|
| Lamatic flow API | Runs `invoice-audit` | `LAMATIC_API_URL`, `LAMATIC_PROJECT_ID`, `LAMATIC_API_KEY` |
| LLM provider (set in Studio) | Extractor and explainer nodes | Configured in Lamatic Studio |

## Environment Setup
| Variable | Source | Purpose |
|---|---|---|
| `LAMATIC_API_URL` | Studio > Settings > API Docs | API endpoint |
| `LAMATIC_PROJECT_ID` | Studio > Settings > Project | Project ID |
| `LAMATIC_API_KEY` | Studio > Settings > API Keys | Auth |
| `INVOICE_AUDIT_FLOW_ID` | Deployed flow > Details | Which flow to run |

Leave them empty to run the app in demo mode.

## Quickstart
1. Deploy the `invoice-audit` flow in Lamatic Studio and copy its Flow ID.
2. `cd kits/invoiceguard/apps && cp .env.example .env.local` and fill in the four values.
3. `npm install && npm run dev`, open http://localhost:3000.
4. Click "Try a problem invoice", then "Check invoice".

## Common Failure Modes
| Symptom | Likely cause | Fix |
|---|---|---|
| Many UNVERIFIED_VALUE findings | Model reformatted numbers (e.g. dropped decimals or converted lakh) | Use a model that follows JSON instructions closely, or lower temperature |
| Every line shows "not on PO" | Descriptions differ a lot and HSN is missing | Add HSN codes to the PO, or keep item names consistent |
| EXTRACTION_FAILED | Model returned non-JSON | Check the extractor model config; try again |
| "The flow did not return an audit result" | Wrong Flow ID or flow not deployed | Re-check `INVOICE_AUDIT_FLOW_ID` and deploy status |
| Timeout | Very long documents or a slow provider | Trim documents to the relevant pages |
