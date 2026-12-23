/*
 * # Rubric Read
 * Lists the criteria in a rubric that was pasted from a table, a PDF or a web page, with the marks of each.
 *
 * ## Purpose
 * The app reads a rubric with plain code first, because that's free and instant. Pasted tables and PDFs are often
 * too messy for that, so the student can let this flow read the text instead. The LLM only copies: the app
 * (`apps/lib/read-rubric.ts`) then looks for every name and number in the pasted text and drops what isn't there.
 * This flow is optional. Without it the app works the same, only the "Let the AI read it" button is gone.
 *
 * ## Inputs (API Request)
 * | Field | Description |
 * |---|---|
 * | `rubric` | The pasted text, up to 10,000 characters |
 *
 * ## Outputs (API Response)
 * `criteria[] { name, description, marks, section, section_marks }`, all strings. A field is empty when the text
 * doesn't say it.
 *
 * ## Node Walkthrough
 * 1. `API Request` (`graphqlNode`) receives the pasted text.
 * 2. `Read Rubric` (`InstructorLLMNode_310`) makes one structured-output LLM call using
 *    `@prompts/rubric-read_instructor-llmnode-310_system_0.md` and
 *    `@prompts/rubric-read_instructor-llmnode-310_user_1.md`. It names the best level of a table first
 *    (`best_level`), which keeps it from copying a description of weak work.
 * 3. `API Response` (`graphqlResponseNode`) returns the list.
 */

// Flow: rubric-read

// -- Meta --
export const meta = {
  "name": "rubric-read",
  "description": "Lists the criteria and marks in a rubric pasted from a table, PDF or web page, copied word for word.",
  "tags": [
    "education",
    "students",
    "rubric",
    "extraction"
  ],
  "testInput": {
    "rubric": "Essay rubric\nCriteria\tExcellent\tGood\tPoor\nThesis\tClear and arguable thesis (10)\tThesis present (6)\tNo thesis (0)\nEvidence\tThree or more sources used well (20)\tTwo sources (12)\tNo sources (0)\nTotal 30"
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
  "InstructorLLMNode_310": [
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
    "rubric_read_instructor_llmnode_310_system_0": "@prompts/rubric-read_instructor-llmnode-310_system_0.md",
    "rubric_read_instructor_llmnode_310_user_1": "@prompts/rubric-read_instructor-llmnode-310_user_1.md"
  },
  "modelConfigs": {
    "rubric_read_instructor_llmnode_310_generative_model_name": "@model-configs/rubric-read_instructor-llmnode-310_generative-model-name.ts"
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
        "advance_schema": "{\n  \"rubric\": \"string\"\n}"
      }
    }
  },
  {
    "id": "InstructorLLMNode_310",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "InstructorLLMNode",
      "values": {
        "tools": [],
        "schema": "{\n  \"type\": \"object\",\n  \"properties\": {\n    \"best_level\": {\n      \"type\": \"string\",\n      \"required\": true\n    },\n    \"criteria\": {\n      \"type\": \"array\",\n      \"items\": {\n        \"type\": \"object\",\n        \"properties\": {\n          \"name\": {\n            \"type\": \"string\",\n            \"required\": true\n          },\n          \"description\": {\n            \"type\": \"string\",\n            \"required\": true\n          },\n          \"marks\": {\n            \"type\": \"string\",\n            \"required\": true\n          },\n          \"section\": {\n            \"type\": \"string\",\n            \"required\": true\n          },\n          \"section_marks\": {\n            \"type\": \"string\",\n            \"required\": true\n          }\n        },\n        \"additionalProperties\": true\n      }\n    }\n  }\n}",
        "prompts": [
          {
            "id": "187c2f4b-c23d-4545-abef-73dc897d6b7b",
            "role": "system",
            "content": "@prompts/rubric-read_instructor-llmnode-310_system_0.md"
          },
          {
            "id": "187c2f4b-c23d-4545-abef-73dc897d6b7d",
            "role": "user",
            "content": "@prompts/rubric-read_instructor-llmnode-310_user_1.md"
          }
        ],
        "memories": "[]",
        "messages": "[]",
        "nodeName": "Read Rubric",
        "attachments": "",
        "generativeModelName": "@model-configs/rubric-read_instructor-llmnode-310_generative-model-name.ts"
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
        "outputMapping": "{\n  \"criteria\": \"{{InstructorLLMNode_310.output.criteria}}\"\n}"
      }
    }
  }
];

export const edges = [
  {
    "id": "triggerNode_1-InstructorLLMNode_310",
    "source": "triggerNode_1",
    "target": "InstructorLLMNode_310",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "InstructorLLMNode_310-responseNode_triggerNode_1",
    "source": "InstructorLLMNode_310",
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
