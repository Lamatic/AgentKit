/*
 * # Rubric Check
 * Compares a student's draft with the criteria of an assignment rubric. For each criterion it decides
 * whether the draft meets it, partly meets it or misses it, and backs every "met" or "partial" with a
 * short quote copied word for word from the draft.
 *
 * ## Purpose
 * Students usually find out which rubric criteria they missed only after marking. This flow gives that
 * feedback before submission, without writing any of the assignment for them. The LLM judges coverage;
 * it never rewrites the draft. The kit's app (`apps/lib/verify.ts`) then checks every quote against the
 * draft and refuses to count a criterion whose quote cannot be found, so a hallucinated quote can never
 * turn into a "met".
 *
 * ## Inputs (API Request, all strings)
 * | Field | Description |
 * |---|---|
 * | `brief` | The assignment question or task, or "not provided" |
 * | `criteria` | JSON string: array of `{ id, criterion, marks }` parsed from the rubric by the app |
 * | `draft` | The student's draft text |
 *
 * ## Outputs (API Response)
 * `summary` (string), `results[] { criterion_id, status, evidence_quote, closest_quote, reasoning, next_step }`,
 * `top_priorities[]` (strings), `verified[]` and `coverage` (after the quote check). `status` is one of
 * `met`, `partial`, `missing`; in `verified` it can also be `unverified` or `not_assessed`.
 *
 * ## Node Walkthrough
 * 1. `API Request` (`graphqlNode`) receives the inputs above.
 * 2. `Check Rubric` (`InstructorLLMNode_178`) makes one structured-output LLM call using
 *    `@prompts/rubric-check_instructor-llmnode-178_system_0.md` and
 *    `@prompts/rubric-check_instructor-llmnode-178_user_1.md`, constrained by the JSON schema.
 * 3. `Verify Quotes` (`codeNode_210`) checks every quote against the draft in code and works out coverage.
 *    The script is generated from `apps/lib/verify.ts`.
 * 4. `API Response` (`graphqlResponseNode`) maps each schema field to the response.
 *
 * After the flow returns, the app runs the same check itself on the raw `results`, fills in any criterion the
 * model skipped as "not assessed", and computes the marks-weighted coverage itself.
 */

// Flow: rubric-check

// -- Meta --
export const meta = {
  "name": "rubric-check",
  "description": "Checks a draft against rubric criteria and returns, per criterion, met/partial/missing with a verbatim quote from the draft as evidence and one concrete next step.",
  "tags": [
    "education",
    "students",
    "writing",
    "feedback",
    "rubric"
  ],
  "testInput": {
    "brief": "Write a 600-word reflective essay on one team project. Use Gibbs' reflective cycle.",
    "criteria": "[{\"id\": \"C1\", \"criterion\": \"Describes the situation clearly (what happened, who was involved)\", \"marks\": 10}, {\"id\": \"C2\", \"criterion\": \"Analyses what went well and what went badly, with reasons\", \"marks\": 20}, {\"id\": \"C3\", \"criterion\": \"Includes an action plan for next time\", \"marks\": 10}]",
    "draft": "Last semester four of us built a library app for our DBMS course. I handled the database schema while two teammates built the interface.\n\nThe schema work went well because we agreed on the tables in the first week. Our deadlines slipped because nobody owned testing.\n\nI learned that I should speak up earlier when I see a gap."
  },
  "githubUrl": "https://github.com/Lamatic/AgentKit/tree/main/kits/rubric-evidence-checker",
  "documentationUrl": "",
  "deployUrl": "",
  "author": {
    "name": "Man Pratap Singh Shekhawat",
    "email": "manpratapsinghshekhawat11@gmail.com"
  }
};

// -- Inputs --
export const inputs = {
  "InstructorLLMNode_178": [
    {
      "name": "generativeModelName",
      "label": "Generative Model Name",
      "type": "model"
    }
  ]
};

// -- References --
export const references = {
  "constitutions": {
    "default": "@constitutions/default.md"
  },
  "prompts": {
    "rubric_check_instructor_llmnode_178_system_0": "@prompts/rubric-check_instructor-llmnode-178_system_0.md",
    "rubric_check_instructor_llmnode_178_user_1": "@prompts/rubric-check_instructor-llmnode-178_user_1.md"
  },
  "scripts": {
    "rubric_check_code_node_210_code": "@scripts/rubric-check_code-node-210_code.ts"
  },
  "modelConfigs": {
    "rubric_check_instructor_llmnode_178_generative_model_name": "@model-configs/rubric-check_instructor-llmnode-178_generative-model-name.ts"
  }
};

// -- Nodes & Edges --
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
        "id": "triggerNode_1",
        "nodeName": "API Request",
        "responeType": "realtime",
        "advance_schema": "{\n  \"brief\": \"string\",\n  \"criteria\": \"string\",\n  \"draft\": \"string\"\n}"
      }
    }
  },
  {
    "id": "InstructorLLMNode_178",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "InstructorLLMNode",
      "values": {
        "tools": [],
        "schema": "{\n  \"type\": \"object\",\n  \"properties\": {\n    \"summary\": {\n      \"type\": \"string\",\n      \"required\": true\n    },\n    \"results\": {\n      \"type\": \"array\",\n      \"items\": {\n        \"type\": \"object\",\n        \"properties\": {\n          \"criterion_id\": {\n            \"type\": \"string\",\n            \"required\": true\n          },\n          \"status\": {\n            \"type\": \"string\",\n            \"required\": true\n          },\n          \"evidence_quote\": {\n            \"type\": \"string\",\n            \"required\": true\n          },\n          \"closest_quote\": {\n              \"type\": \"string\",\n              \"required\": true\n            },\n            \"reasoning\": {\n            \"type\": \"string\",\n            \"required\": true\n          },\n          \"next_step\": {\n            \"type\": \"string\",\n            \"required\": true\n          }\n        },\n        \"additionalProperties\": true\n      }\n    },\n    \"top_priorities\": {\n      \"type\": \"array\",\n      \"items\": {\n        \"type\": \"string\"\n      }\n    }\n  }\n}",
        "prompts": [
          {
            "id": "187c2f4b-c23d-4545-abef-73dc897d6b7b",
            "role": "system",
            "content": "@prompts/rubric-check_instructor-llmnode-178_system_0.md"
          },
          {
            "id": "187c2f4b-c23d-4545-abef-73dc897d6b7d",
            "role": "user",
            "content": "@prompts/rubric-check_instructor-llmnode-178_user_1.md"
          }
        ],
        "memories": "[]",
        "messages": "[]",
        "nodeName": "Check Rubric",
        "attachments": "",
        "generativeModelName": "@model-configs/rubric-check_instructor-llmnode-178_generative-model-name.ts"
      }
    }
  },
  {
    "id": "codeNode_210",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "codeNode",
      "values": {
        "code": "@scripts/rubric-check_code-node-210_code.ts",
        "nodeName": "Verify Quotes"
      }
    }
  },
  {
    "id": "responseNode_triggerNode_1",
    "type": "responseNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "graphqlResponseNode",
      "values": {
        "id": "responseNode_triggerNode_1",
        "headers": "{\"content-type\":\"application/json\"}",
        "retries": "0",
        "nodeName": "API Response",
        "webhookUrl": "",
        "retry_delay": "0",
        "outputMapping": "{\n  \"summary\": \"{{InstructorLLMNode_178.output.summary}}\",\n  \"results\": \"{{InstructorLLMNode_178.output.results}}\",\n  \"top_priorities\": \"{{InstructorLLMNode_178.output.top_priorities}}\",\n  \"verified\": \"{{codeNode_210.output.results}}\",\n  \"coverage\": \"{{codeNode_210.output.coverage}}\"\n}"
      }
    }
  }
];

export const edges = [
  {
    "id": "triggerNode_1-InstructorLLMNode_178",
    "source": "triggerNode_1",
    "target": "InstructorLLMNode_178",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "InstructorLLMNode_178-codeNode_210",
    "source": "InstructorLLMNode_178",
    "target": "codeNode_210",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "codeNode_210-responseNode_triggerNode_1",
    "source": "codeNode_210",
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
