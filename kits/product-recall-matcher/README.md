# Product Recall Matcher

A [Lamatic AgentKit](https://lamatic.ai) template that checks a shop's stock list against U.S. Consumer Product Safety Commission (CPSC) recalls and links every flag to the official notice.

## The problem

When a product is recalled, the notice goes to the public, but small shops and online resellers often never check their own stock against it. They keep selling recalled cribs, heaters or toys, which puts customers at risk and makes the seller liable. Checking by hand means searching the recall database item by item, which nobody has time for.

Asking an LLM "is anything on my list recalled?" is not good enough either. It can invent a recall that does not exist, or confidently clear a product that was recalled.

## What it does

Send it a stock list. For each item it returns one of four statuses:

| Status | Meaning |
|---|---|
| `recalled` | Code matched the item's UPC or model number to a recall, and the LLM confirmed it with a quote that code found in the recall text. |
| `check` | A recall might cover this item, but it could not be confirmed. A person should open the notice. |
| `clear` | No matching recall was found in the period searched. This does **not** mean the product is safe. |
| `not_checked` | The CPSC API could not be reached, so nothing was checked. |

Every `recalled` and `check` result includes the recall number, title, link to the notice on cpsc.gov, hazard, remedy, the evidence quote and a one-line reason.

## How it works

Models propose; code decides.

```mermaid
flowchart LR
    A[API Request<br/>items, lookbackYears] --> B[Code: Find Candidate Recalls<br/>CPSC API + deterministic matching]
    B --> C[Generate JSON: Judge Candidates<br/>same / different / unclear + quote]
    C --> D[Code: Evidence Lock<br/>verify quote and identifier]
    D --> E[API Response]
```

| Step | Node | What it does |
|---|---|---|
| Input | `triggerNode_1` (API Request) | Takes `items` (CSV or one product per line) and `lookbackYears` (1 to 10, default 3). |
| Retrieve | `codeNode_788` (Code) | Parses the list, downloads recalls from the CPSC Recalls API one year at a time (the API caps a response at 1,000 recalls), and scores each recall against each item. Keeps up to three candidates per item. |
| Judge | `InstructorLLMNode_848` (Generate JSON) | For each candidate, returns `same_product`, `different_product` or `unclear`, a word-for-word evidence quote and a reason. |
| Verify | `codeNode_389` (Code) | The evidence lock. Rejects decisions that name an unknown candidate or quote text that is not in the recall. Sets the final status. |
| Output | API Response | Summary counts, one result per item, the data source and a disclaimer. |

### Matching rules

Code, not the model, decides which recalls are even considered:

- **UPC**: the item's barcode is in the recall's UPC list.
- **Model**: a model number from the item matches a whole token in the recall text. Sizes and quantities such as `52-Inch`, `60W` or `12oz` are ignored, because they look like codes but are not.
- **Brand**: the brand appears in the recall title or the list of manufacturers, importers, distributors or retailers.
- **Type**: product words overlap with the recalled product names. Words like "risk", "injury" or "fire" from the recall title are not used.

A recall becomes a candidate only with a UPC or model match, or with a brand match plus a type match. Brand alone is not enough, so a shop selling Hampton Bay light bulbs is not flagged for a Hampton Bay ceiling fan recall.

### The evidence lock

- `recalled` needs **both** an identifier match found by code **and** a verified `same_product` decision. The LLM cannot produce `recalled` on its own.
- A `same_product` decision without a UPC or model match becomes `check`.
- A missing, malformed or unverifiable decision becomes `check`, never `clear`. The flow fails closed.
- If the LLM says `different_product` but code matched an identifier, the item becomes `check` and the conflict is recorded in `audit`.

## Input

```json
{
  "items": "name,brand,model,upc\nHalwin 52-Inch Ceiling Fan,Hampton Bay,,840059614922\nCast Iron Skillet 10 inch,Lodge,L8SK3,",
  "lookbackYears": "3"
}
```

Recognised CSV headers: `name`/`product`/`item`/`title`, `brand`/`manufacturer`/`vendor`, `model`/`sku`/`mpn`, `upc`/`barcode`/`gtin`/`ean`. Without a header row, each line is one product name. A sample list is in [`assets/sample-stock-list.csv`](assets/sample-stock-list.csv).

## Output

```json
{
  "summary": { "checked": 7, "recalled": 1, "check": 3, "clear": 3, "notChecked": 0, "recallsScanned": 1304, "recallsSince": "2023-12-23", "truncated": false, "error": "" },
  "items": [
    {
      "itemId": "item-1",
      "name": "Halwin 52-Inch Ceiling Fan",
      "brand": "Hampton Bay",
      "upc": "840059614922",
      "status": "recalled",
      "match": {
        "recallNumber": "26702",
        "recallDate": "2026-08-13",
        "title": "Hampton Bay Halwin 52-Inch Ceiling Fans Recalled Due to Impact and Injury Hazards; Manufactured by Youngo Limited",
        "url": "https://www.cpsc.gov/Recalls/2026/Hampton-Bay-Halwin-52-Inch-Ceiling-Fans-Recalled-Due-to-Impact-and-Injury-Hazards-Manufactured-by-Youngo-Limited",
        "hazard": "The fan blades can separate from the fan motor flywheel, posing impact and injury hazards to consumers.",
        "remedy": "Consumers should stop using the recalled ceiling fans immediately and contact Youngo ...",
        "signals": ["upc", "brand", "type"],
        "modelVerdict": "same_product",
        "evidence": "Hampton Bay Halwin 52-inch Indoor/Outdoor Ceiling Fans",
        "reason": "The brand, product name, and UPC match the recalled ceiling fan.",
        "audit": []
      }
    }
  ],
  "source": "U.S. Consumer Product Safety Commission Recalls API (saferproducts.gov)",
  "disclaimer": "A 'clear' result means no matching recall was found in the period searched, not that a product is safe. Always confirm against the official notice."
}
```

## Test results

Run in Lamatic Studio on 23 December 2026 with the sample list in [`assets/sample-stock-list.csv`](assets/sample-stock-list.csv), `lookbackYears: "3"` and `gemini-3.5-flash-lite`. The flow scanned 1,304 recalls published since 23 December 2023.

| Item | Brand | Expected | Result | Why |
|---|---|---|---|---|
| Halwin 52-Inch Ceiling Fan | Hampton Bay | recalled | `recalled` (26702) | UPC matched; the model quoted "Hampton Bay Halwin 52-inch Indoor/Outdoor Ceiling Fans", which code found in the recall. |
| Tabletop Fire Pit | Brookstone | check | `check` (26687) | Brand and product type match a real recall, but the list has no UPC or model, and the model answered `unclear`. |
| Max 2.1 Swing Set | Vuly Play | check | `check` (27137) | The model said `same_product` with a verified quote, but there is no UPC or model number match, so the lock asks a person to confirm. |
| Digital Stopwatch Timer | Arbor Scientific | check | `check` (27138) | Brand and product type match; no identifier to confirm. |
| LED Light Bulb 60W | Hampton Bay | clear | `clear` | Same brand as the ceiling fan recall, but brand alone is not enough to become a candidate. |
| Cast Iron Skillet 10 inch | Lodge | clear | `clear` | No candidate recall. `10 inch` is not treated as a model number. |
| Wooden Toy Train Set | Melissa and Doug | clear | `clear` | No candidate recall. |

**7 of 7 statuses as expected; no recall missed and no false `recalled`.** The single LLM call used 2,041 tokens (about $0.001).

The four recalled products in the list are real CPSC recalls. The evidence lock was also tested on its own with made-up model answers: an invented quote, a quote for the wrong item, a missing decision and a `different_product` answer that contradicts a UPC match. Each one was turned into `check`, never `clear` or `recalled`.

## Setup

1. Import the flow from `flows/product-recall-matcher.ts` into Lamatic Studio, or rebuild it with the nodes above.
2. On **Judge Candidates**, select a model provider and model. It was tested with `gemini-3.5-flash-lite`; any model that supports structured JSON output should work.
3. Deploy, then call the flow from the API Playground or your app with the input above.

No API key is needed for the CPSC Recalls API.

## Limitations and tradeoffs

- **U.S. CPSC only.** Food, drugs, vehicles and recalls in other countries are not covered.
- **Identifiers matter.** Lists without UPCs or model numbers mostly get `check`, not `recalled`. This is deliberate: it is safer to ask a person than to claim a match.
- **Up to 50 items per run.** Longer lists are cut, and `summary.truncated` is set.
- **Simple text matching.** Unusual brand spellings or very generic product names can still be missed or over-flagged.
- **Depends on the public CPSC API.** If it is down, every item is `not_checked`.

## Project structure

```
product-recall-matcher/
├── lamatic.config.ts
├── agent.md
├── README.md
├── .gitignore
├── assets/
│   └── sample-stock-list.csv
├── constitutions/
│   └── default.md
├── flows/
│   └── product-recall-matcher.ts
├── model-configs/
│   └── product-recall-matcher_instructor-llmnode-848_generative-model-name.ts
├── prompts/
│   ├── product-recall-matcher_instructor-llmnode-848_system_0.md
│   └── product-recall-matcher_instructor-llmnode-848_user_1.md
└── scripts/
    ├── product-recall-matcher_code-node-788_code.ts
    └── product-recall-matcher_code-node-389_code.ts
```

## Data source

Recall data comes from the [CPSC Recalls API](https://www.cpsc.gov/Recalls/CPSC-Recalls-Application-Program-Interface-API-Information), a free public API from the U.S. Consumer Product Safety Commission.

## Author

Pankhi Shukla
