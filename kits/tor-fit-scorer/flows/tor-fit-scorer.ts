/*
 * # ToR Fit Scorer
 * Scores an applicant's CV or firm profile against the evaluation criteria of a consultancy Terms of Reference (ToR), verifies every piece of evidence against the applicant's own text, checks pass/fail mandatory requirements, returns a deterministic Go / Go-with-fixes / No-go verdict, and drafts an Expression of Interest (EOI) that only uses verified evidence.
 *
 * ## Purpose
 * Consultants and small firms bidding on government and development-partner assignments (World Bank, AfDB, UN, EU) spend hours deciding whether a ToR is worth bidding on, and then rewrite the same CV and cover letter for each one. Panels score against weighted criteria that are stated in the ToR, and a single unmet mandatory requirement disqualifies a submission outright.
 *
 * This flow mirrors how a panel actually evaluates: it first extracts the evaluation frame from the ToR alone, then scores the applicant against that frame, then lets code (not the model) verify evidence, apply weights and decide the verdict. The LLM proposes; code decides.
 *
 * ## When To Use
 * - Use when an applicant has a ToR / REOI text and a CV or firm profile and wants a bid / no-bid decision with reasons.
 * - Use when the ToR has weighted evaluation criteria (or when you want sensible weights inferred and clearly labelled as assumed).
 * - Use to produce a first-draft EOI that is mapped to the client's own criteria.
 *
 * ## When Not To Use
 * - Do not use for full technical/financial proposals for firms (methodology, work plan, pricing) — this flow covers shortlisting-stage fit and the EOI.
 * - Do not use when inputs are PDFs or scans — convert to text first.
 * - Do not treat the verdict as a guarantee of how a panel will score.
 *
 * ## Inputs
 * | Field | Type | Required | Description |
 * |---|---|---|---|
 * | `tor_text` | `string` | Yes | Full text of the Terms of Reference or Request for Expressions of Interest. |
 * | `profile_text` | `string` | Yes | The applicant's CV (individual) or company profile (firm), as plain text. |
 * | `applicant_name` | `string` | No | Name used to sign the EOI. |
 *
 * ## Outputs
 * | Field | Type | Description |
 * |---|---|---|
 * | `report` | `object` | `assignment`, `verdict` (`go` / `go-with-fixes` / `no-go`), `verdict_reason`, `weighted_score` (0–100), `criteria[]` (weight, score, verified evidence, gaps, flags), `mandatory[]` (status, verified evidence), `submission_checklist[]`, `suggested_improvements[]`, `integrity` (quotes checked / verified / removed), `mandatory_extraction` (`complete` / `none_found` / `possibly_incomplete`), `eoi_input`. |
 * | `cover_letter` | `string` | Markdown Expression of Interest drafted only from verified quotes; AI-written, so it must be reviewed before sending. |
 *
 * ## Dependencies
 * ### Upstream Flows
 * - None. Standalone entry-point flow invoked via API.
 *
 * ### Downstream Flows
 * - None. Returns directly to the caller (the kit's Next.js app).
 *
 * ### External Services
 * - An LLM provider (Gemini 3.5 Flash-Lite by default) for the two `InstructorLLMNode` steps and the `LLMNode` step, configured in the files under `model-configs/`.
 *
 * ### Environment Variables
 * - LLM provider credentials as referenced in the three files under `model-configs/`.
 *
 * ## Node Walkthrough
 * 1. `API Request` (`graphqlNode`) — receives `tor_text`, `profile_text`, `applicant_name`.
 * 2. `Extract Criteria` (`InstructorLLMNode`) — reads only the ToR and returns a schema-validated evaluation frame: assignment metadata, mandatory requirements (`M1…`), weighted evaluation criteria (`C1…`, with `weight_stated`), and the submission checklist. Prompts: `@prompts/tor-fit-scorer_extract-criteria_system.md`, `@prompts/tor-fit-scorer_extract-criteria_user.md`.
 * 3. `Score Fit` (`InstructorLLMNode`) — scores the profile 0–100 per criterion on a fixed rubric with verbatim evidence quotes and gaps, and marks each mandatory requirement `met` / `not_met` / `unclear`. Prompts: `@prompts/tor-fit-scorer_score-fit_system.md`, `@prompts/tor-fit-scorer_score-fit_user.md`.
 * 4. `Compute Verdict` (`codeNode`) — `@scripts/tor-fit-scorer_compute-verdict.ts`. Drops any quote not found in the profile (short quotes such as "TOGAF" must match a whole word), withholds the model's rationale or note when its quote is rejected, caps unevidenced scores at 40, downgrades unevidenced `met` to `unclear`, keeps anything that may mention a protected characteristic out of the score, lists it under `excluded` and blocks "go", downgrades `met`/`not_met` without a verified quote to `unclear`, flags a `possibly_incomplete` extraction when the ToR has more qualification-gate sentences than requirements were extracted (heuristic), computes the weighted score at full precision and applies the fixed verdict rule (any `not_met` → no-go; ≥70 with all mandatory met and a complete extraction → go; ≥55 → go-with-fixes; else no-go). It also builds `eoi_input`: verified quotes only.
 * 5. `Draft EOI` (`LLMNode`) — writes the Expression of Interest from `eoi_input` only (criterion names, weights and verified quotes; no model rationales, gaps or notes), ordered by criterion weight. Prompts: `@prompts/tor-fit-scorer_draft-eoi_system.md`, `@prompts/tor-fit-scorer_draft-eoi_user.md`.
 * 6. `API Response` (`graphqlResponseNode`) — returns `{ report, cover_letter }` in realtime mode.
 *
 * ## Error Scenarios
 * | Symptom | Likely Cause | Recommended Fix |
 * |---|---|---|
 * | Empty `criteria` | ToR text has no qualification or evaluation section | Paste the full ToR including the qualifications/evaluation section. |
 * | Many quotes removed in `integrity` | Model paraphrased instead of quoting | Re-run; consider a stronger model in `@model-configs/tor-fit-scorer_score-fit.ts`. |
 * | All criteria capped at 40 | Profile text is very short or not the applicant's CV | Paste the full CV text. |
 * | `network error` after exactly 60 s | Model too slow (e.g. a reasoning/"thinking" model on a long ToR) and the node timed out | Use a fast model such as a Flash-Lite variant in the three files under `model-configs/`. |
 * | LLM node fails | Missing provider credential | Set the credential in Lamatic Studio for each model config. |
 *
 * ## Notes
 * - Protected characteristics (nationality, age, gender, religion, ethnicity, marital status, disability) are never assessed. A ToR eligibility rule based on one of them is moved to the submission checklist for the applicant to confirm.
 * - Weights are normalised to 100 even if the ToR uses a different total.
 * - The verdict thresholds (70 / 55) and the unverified-score cap (40) are constants at the top of the code node and can be tuned.
 */

// Flow: tor-fit-scorer

// ── Meta ────────────────────────────────────────
export const meta = {
  "name": "ToR Fit Scorer",
  "description": "Scores a CV or firm profile against a consultancy Terms of Reference's own evaluation criteria with verified evidence, checks mandatory requirements, returns a Go / Go-with-fixes / No-go verdict and drafts an Expression of Interest.",
  "tags": [
    "procurement",
    "consulting",
    "bid",
    "evaluation",
    "generative"
  ],
  "testInput": {
    "tor_text": "REQUEST FOR EXPRESSIONS OF INTEREST (CONSULTING SERVICES – INDIVIDUAL CONSULTANT)\n\nRepublic of Kantara (fictional – sample data)\nMinistry of Digital Economy\nDigital Public Infrastructure Acceleration Project (DPIAP)\nCredit No.: IDA-0000-KT (sample)\nAssignment Title: Enterprise Architect – Government Interoperability Platform\nReference No.: KT-MDE-DPIAP-CS-INDV-014\n\n1. Background\nThe Government of Kantara has received financing from the International Development Association (IDA) toward the cost of the Digital Public Infrastructure Acceleration Project and intends to apply part of the proceeds for consulting services. The Ministry of Digital Economy (MDE) is establishing a national data exchange layer to allow ministries, departments and agencies to securely share data and deliver integrated e-services.\n\n2. Objective of the Assignment\nThe Enterprise Architect will design the target architecture for the Government Interoperability Platform, define integration standards, and guide the implementation vendor through deployment of the national data exchange layer and the first ten connected services.\n\n3. Scope of Work\n- Assess the current state of government systems, data registries and network infrastructure.\n- Design the target enterprise architecture, including security, identity and data-exchange components.\n- Prepare interoperability standards, API guidelines and onboarding procedures for agencies.\n- Review vendor designs, test plans and deliverables, and certify readiness for go-live.\n- Build the capacity of MDE technical staff through hands-on training and documentation.\n\n4. Duration\nThe assignment is expected to take 12 months, with an estimated 180 working days, starting in the second quarter.\n\n5. Qualifications and Experience\nMinimum requirements (failure to meet any of these will lead to disqualification):\n- A minimum of a Master's degree in Computer Science, Information Technology, Information Systems or a related field.\n- At least 8 years of professional experience in designing and implementing large-scale government or enterprise information systems.\n- Demonstrated experience with at least one national or cross-government data exchange or interoperability platform (e.g. X-Road or equivalent).\n- Fluency in written and spoken English.\n\nDesirable:\n- Professional certification in enterprise architecture (TOGAF or equivalent).\n- Experience in Sub-Saharan Africa or similar low-resource contexts.\n- Experience with digital ID, payments or social registry systems.\n\n6. Evaluation Criteria\nInterested consultants will be evaluated on the following criteria:\na) General qualifications and relevant education – 20 points\nb) Experience in designing and implementing interoperability / data-exchange platforms – 35 points\nc) Experience in large-scale government digital transformation projects – 25 points\nd) Experience in Sub-Saharan Africa or similar contexts – 10 points\ne) Capacity building and training experience – 10 points\nTotal: 100 points. Minimum qualifying score: 70 points.\n\n7. Selection Method\nThe consultant will be selected in accordance with the Individual Consultant Selection (INDV) method set out in the World Bank Procurement Regulations for IPF Borrowers.\n\n8. Submission\nInterested consultants must submit:\n- A cover letter (Expression of Interest) of no more than two pages describing how they meet the criteria.\n- A detailed CV, including names and contact details of three professional referees.\n- A signed declaration of no conflict of interest.\nExpressions of interest must be delivered by email to procurement@mde.example no later than 17:00 local time on 30 January 2027, with the subject line \"EOI – Enterprise Architect – DPIAP\".\n",
    "profile_text": "AMINA YUSUF (fictional – sample data)\nSolutions & Enterprise Architect\nEmail: amina.yusuf@example.com\n\nPROFILE\nSolutions architect with 11 years of experience designing and delivering government and financial-sector information systems across East Africa. Led the technical design of a national data exchange layer based on X-Road connecting 14 government agencies. Comfortable working with ministries, development partners and implementation vendors.\n\nEDUCATION\n- MSc Information Systems, University of Nairobi (2014)\n- BSc Computer Science, Makerere University (2011)\n\nEXPERIENCE\nIndependent Consultant – Digital Government Architecture (2019 – present)\n- Lead architect for the national government data exchange platform (X-Road) for a Ministry of ICT in East Africa, funded by the World Bank; designed the security server topology, PKI and onboarding process for 14 agencies.\n- Designed the integration architecture for a social registry linking civil registration, health and education databases for a cash transfer programme.\n- Reviewed vendor technical proposals and acceptance test plans for a national digital ID rollout.\n- Delivered 9 hands-on training workshops on API design and interoperability standards to over 200 government ICT officers.\n\nSenior Systems Architect – Mobile Payments Company, Nairobi (2015 – 2019)\n- Architected the integration of mobile money with 30 banks and 3 utility billers, handling 2 million transactions per day.\n- Introduced an API gateway and service catalogue that cut partner onboarding time from 3 months to 3 weeks.\n\nSoftware Engineer – Banking Software House, Kampala (2013 – 2015)\n- Built core banking integration modules for microfinance institutions.\n\nSKILLS\nEnterprise architecture, X-Road, REST and SOAP APIs, PKI, identity management, cloud and on-premise deployment, vendor management.\n\nLANGUAGES\nEnglish (fluent), Swahili (fluent), Somali (working knowledge).\n\nREFEREES\nAvailable on request.\n",
    "applicant_name": "Amina Yusuf"
  },
  "githubUrl": "https://github.com/Lamatic/AgentKit/tree/main/kits/tor-fit-scorer",
  "documentationUrl": "",
  "deployUrl": "",
  "author": {
    "name": "Abdirisaq Macalin",
    "email": "abdipilot@gmail.com"
  }
};

// ── Inputs ────────────────────────────────────────
export const inputs = {
  "triggerNode_1": [
    {
      "name": "tor_text",
      "label": "Terms of Reference",
      "type": "string",
      "required": true
    },
    {
      "name": "profile_text",
      "label": "CV or Firm Profile",
      "type": "string",
      "required": true
    },
    {
      "name": "applicant_name",
      "label": "Applicant Name",
      "type": "string",
      "required": false
    }
  ],
  "InstructorLLMNode_208": [
    {
      "name": "generativeModelName",
      "label": "Generative Model Name",
      "type": "model"
    }
  ],
  "InstructorLLMNode_833": [
    {
      "name": "generativeModelName",
      "label": "Generative Model Name",
      "type": "model"
    }
  ],
  "LLMNode_751": [
    {
      "name": "generativeModelName",
      "label": "Generative Model Name",
      "type": "model"
    }
  ]
};

// ── References ────────────────────────────────────────
export const references = {
  "constitutions": {
    "default": "@constitutions/default.md"
  },
  "prompts": {
    "extract_criteria_system": "@prompts/tor-fit-scorer_extract-criteria_system.md",
    "extract_criteria_user": "@prompts/tor-fit-scorer_extract-criteria_user.md",
    "score_fit_system": "@prompts/tor-fit-scorer_score-fit_system.md",
    "score_fit_user": "@prompts/tor-fit-scorer_score-fit_user.md",
    "draft_eoi_system": "@prompts/tor-fit-scorer_draft-eoi_system.md",
    "draft_eoi_user": "@prompts/tor-fit-scorer_draft-eoi_user.md"
  },
  "scripts": {
    "compute_verdict": "@scripts/tor-fit-scorer_compute-verdict.ts"
  },
  "modelConfigs": {
    "extract_criteria": "@model-configs/tor-fit-scorer_extract-criteria.ts",
    "score_fit": "@model-configs/tor-fit-scorer_score-fit.ts",
    "draft_eoi": "@model-configs/tor-fit-scorer_draft-eoi.ts"
  }
};

// ── Nodes & Edges ────────────────────────────────────────
export const nodes = [
  {
    "id": "triggerNode_1",
    "type": "triggerNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "graphqlNode",
      "trigger": true,
      "values": {
        "nodeName": "API Request",
        "responeType": "realtime",
        "advance_schema": "{\n  \"tor_text\": \"string\",\n  \"profile_text\": \"string\",\n  \"applicant_name\": \"string\"\n}"
      }
    }
  },
  {
    "id": "InstructorLLMNode_208",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 150
    },
    "data": {
      "nodeId": "InstructorLLMNode",
      "values": {
        "nodeName": "Extract Criteria",
        "tools": [],
        "schema": "{\n  \"type\": \"object\",\n  \"properties\": {\n    \"assignment_title\": {\n      \"type\": \"string\"\n    },\n    \"contracting_entity\": {\n      \"type\": \"string\"\n    },\n    \"funding_source\": {\n      \"type\": \"string\"\n    },\n    \"selection_method\": {\n      \"type\": \"string\"\n    },\n    \"submission_deadline\": {\n      \"type\": \"string\"\n    },\n    \"mandatory_requirements\": {\n      \"type\": \"array\",\n      \"items\": {\n        \"type\": \"object\",\n        \"properties\": {\n          \"id\": {\n            \"type\": \"string\"\n          },\n          \"requirement\": {\n            \"type\": \"string\"\n          },\n          \"source_quote\": {\n            \"type\": \"string\"\n          }\n        },\n        \"required\": [\n          \"id\",\n          \"requirement\",\n          \"source_quote\"\n        ],\n        \"additionalProperties\": false\n      }\n    },\n    \"evaluation_criteria\": {\n      \"type\": \"array\",\n      \"items\": {\n        \"type\": \"object\",\n        \"properties\": {\n          \"id\": {\n            \"type\": \"string\"\n          },\n          \"criterion\": {\n            \"type\": \"string\"\n          },\n          \"weight\": {\n            \"type\": \"number\"\n          },\n          \"weight_stated\": {\n            \"type\": \"boolean\"\n          },\n          \"what_evaluators_look_for\": {\n            \"type\": \"string\"\n          },\n          \"source_quote\": {\n            \"type\": \"string\"\n          }\n        },\n        \"required\": [\n          \"id\",\n          \"criterion\",\n          \"weight\",\n          \"weight_stated\",\n          \"what_evaluators_look_for\",\n          \"source_quote\"\n        ],\n        \"additionalProperties\": false\n      }\n    },\n    \"submission_checklist\": {\n      \"type\": \"array\",\n      \"items\": {\n        \"type\": \"string\"\n      }\n    }\n  },\n  \"required\": [\n    \"assignment_title\",\n    \"contracting_entity\",\n    \"funding_source\",\n    \"selection_method\",\n    \"submission_deadline\",\n    \"mandatory_requirements\",\n    \"evaluation_criteria\",\n    \"submission_checklist\"\n  ],\n  \"additionalProperties\": false\n}",
        "prompts": [
          {
            "id": "InstructorLLMNode_208-system",
            "role": "system",
            "content": "@prompts/tor-fit-scorer_extract-criteria_system.md"
          },
          {
            "id": "InstructorLLMNode_208-user",
            "role": "user",
            "content": "@prompts/tor-fit-scorer_extract-criteria_user.md"
          }
        ],
        "memories": "[]",
        "messages": "[]",
        "attachments": "",
        "generativeModelName": "@model-configs/tor-fit-scorer_extract-criteria.ts"
      }
    }
  },
  {
    "id": "InstructorLLMNode_833",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 300
    },
    "data": {
      "nodeId": "InstructorLLMNode",
      "values": {
        "nodeName": "Score Fit",
        "tools": [],
        "schema": "{\n  \"type\": \"object\",\n  \"properties\": {\n    \"criteria_scores\": {\n      \"type\": \"array\",\n      \"items\": {\n        \"type\": \"object\",\n        \"properties\": {\n          \"criterion_id\": {\n            \"type\": \"string\"\n          },\n          \"score\": {\n            \"type\": \"number\"\n          },\n          \"rationale\": {\n            \"type\": \"string\"\n          },\n          \"evidence\": {\n            \"type\": \"array\",\n            \"items\": {\n              \"type\": \"string\"\n            }\n          },\n          \"gaps\": {\n            \"type\": \"array\",\n            \"items\": {\n              \"type\": \"string\"\n            }\n          }\n        },\n        \"required\": [\n          \"criterion_id\",\n          \"score\",\n          \"rationale\",\n          \"evidence\",\n          \"gaps\"\n        ],\n        \"additionalProperties\": false\n      }\n    },\n    \"mandatory_checks\": {\n      \"type\": \"array\",\n      \"items\": {\n        \"type\": \"object\",\n        \"properties\": {\n          \"requirement_id\": {\n            \"type\": \"string\"\n          },\n          \"status\": {\n            \"type\": \"string\",\n            \"enum\": [\n              \"met\",\n              \"not_met\",\n              \"unclear\"\n            ]\n          },\n          \"evidence\": {\n            \"type\": \"array\",\n            \"items\": {\n              \"type\": \"string\"\n            }\n          },\n          \"note\": {\n            \"type\": \"string\"\n          }\n        },\n        \"required\": [\n          \"requirement_id\",\n          \"status\",\n          \"evidence\",\n          \"note\"\n        ],\n        \"additionalProperties\": false\n      }\n    },\n    \"suggested_improvements\": {\n      \"type\": \"array\",\n      \"items\": {\n        \"type\": \"string\"\n      }\n    }\n  },\n  \"required\": [\n    \"criteria_scores\",\n    \"mandatory_checks\",\n    \"suggested_improvements\"\n  ],\n  \"additionalProperties\": false\n}",
        "prompts": [
          {
            "id": "InstructorLLMNode_833-system",
            "role": "system",
            "content": "@prompts/tor-fit-scorer_score-fit_system.md"
          },
          {
            "id": "InstructorLLMNode_833-user",
            "role": "user",
            "content": "@prompts/tor-fit-scorer_score-fit_user.md"
          }
        ],
        "memories": "[]",
        "messages": "[]",
        "attachments": "",
        "generativeModelName": "@model-configs/tor-fit-scorer_score-fit.ts"
      }
    }
  },
  {
    "id": "codeNode_108",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 450
    },
    "data": {
      "nodeId": "codeNode",
      "values": {
        "nodeName": "Compute Verdict",
        "code": "@scripts/tor-fit-scorer_compute-verdict.ts"
      }
    }
  },
  {
    "id": "LLMNode_751",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 600
    },
    "data": {
      "nodeId": "LLMNode",
      "values": {
        "nodeName": "Draft EOI",
        "tools": [],
        "prompts": [
          {
            "id": "LLMNode_751-system",
            "role": "system",
            "content": "@prompts/tor-fit-scorer_draft-eoi_system.md"
          },
          {
            "id": "LLMNode_751-user",
            "role": "user",
            "content": "@prompts/tor-fit-scorer_draft-eoi_user.md"
          }
        ],
        "memories": "[]",
        "messages": "[]",
        "attachments": "",
        "credentials": "",
        "generativeModelName": "@model-configs/tor-fit-scorer_draft-eoi.ts"
      }
    }
  },
  {
    "id": "responseNode_triggerNode_1",
    "type": "responseNode",
    "position": {
      "x": 0,
      "y": 750
    },
    "data": {
      "nodeId": "graphqlResponseNode",
      "values": {
        "id": "responseNode_triggerNode_1",
        "nodeName": "API Response",
        "headers": "{\"content-type\":\"application/json\"}",
        "retries": "0",
        "retry_delay": "0",
        "webhookUrl": "",
        "outputMapping": "{\n  \"report\": \"{{codeNode_108.output}}\",\n  \"cover_letter\": \"{{LLMNode_751.output.generatedResponse}}\"\n}"
      }
    }
  }
];

export const edges = [
  {
    "id": "triggerNode_1-InstructorLLMNode_208",
    "source": "triggerNode_1",
    "target": "InstructorLLMNode_208",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "InstructorLLMNode_208-InstructorLLMNode_833",
    "source": "InstructorLLMNode_208",
    "target": "InstructorLLMNode_833",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "InstructorLLMNode_833-codeNode_108",
    "source": "InstructorLLMNode_833",
    "target": "codeNode_108",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "codeNode_108-LLMNode_751",
    "source": "codeNode_108",
    "target": "LLMNode_751",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "LLMNode_751-responseNode_triggerNode_1",
    "source": "LLMNode_751",
    "target": "responseNode_triggerNode_1",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "response-trigger_triggerNode_1",
    "source": "triggerNode_1",
    "target": "responseNode_triggerNode_1",
    "sourceHandle": "to-response",
    "targetHandle": "from-trigger",
    "type": "responseEdge"
  }
];

export default { meta, inputs, references, nodes, edges };
