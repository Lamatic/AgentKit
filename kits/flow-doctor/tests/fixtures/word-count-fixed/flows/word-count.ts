/*
 * # word-count (FIXED fixture)
 * Same flow with every seeded defect repaired. Must produce zero findings.
 */

// Flow: word-count

export const meta = {
  name: "Word Count (fixed)",
  description: "Counts words and characters in a survey response.",
  tags: ["fixture"],
  testInput: { survey_response: "I love the new survey tool but the export is slow." },
};

export const inputs = {
  "LLMNode_1": [
    {
      "name": "generativeModelName",
      "type": "model",
      "defaultValue": [{ "configName": "configA", "provider_name": "", "credential_name": "" }]
    }
  ]
};

export const references = {
  "constitutions": { "default": "@constitutions/default.md" },
  "scripts": { "wordCountCode": "@scripts/word-count_code.ts" },
  "prompts": {
    "summarySystem": "@prompts/word-count_summary_system.md",
    "summaryUser": "@prompts/word-count_summary_user.md"
  },
  "modelConfigs": { "summary": "@model-configs/word-count_summary.ts" }
};

export const nodes = [
  {
    "id": "triggerNode_1",
    "type": "triggerNode",
    "position": { "x": 0, "y": 0 },
    "data": {
      "nodeId": "graphqlNode",
      "trigger": true,
      "values": { "nodeName": "API Request", "responeType": "realtime", "advance_schema": "{\n  \"survey_response\": \"string\"\n}" }
    }
  },
  {
    "id": "codeNode_1",
    "type": "dynamicNode",
    "position": { "x": 0, "y": 100 },
    "data": { "nodeId": "codeNode", "values": { "nodeName": "Count", "code": "@scripts/word-count_code.ts" } }
  },
  {
    "id": "branchNode_1",
    "type": "dynamicNode",
    "position": { "x": 0, "y": 200 },
    "data": { "nodeId": "branchNode", "values": { "nodeName": "Route", "branches": [{ "label": "Branch 1", "value": "branch-a" }, { "label": "Branch 2", "value": "branch-b" }] } }
  },
  {
    "id": "LLMNode_1",
    "type": "dynamicNode",
    "position": { "x": -100, "y": 300 },
    "data": {
      "nodeId": "LLMNode",
      "values": {
        "nodeName": "Summarize",
        "prompts": [
          { "role": "system", "content": "@prompts/word-count_summary_system.md" },
          { "role": "user", "content": "@prompts/word-count_summary_user.md" }
        ],
        "credentials": "",
        "generativeModelName": "@model-configs/word-count_summary.ts"
      }
    }
  },
  {
    "id": "addNode_1",
    "type": "dynamicNode",
    "position": { "x": 100, "y": 300 },
    "data": { "nodeId": "addNode", "values": { "nodeName": "Add" } }
  },
  {
    "id": "responseNode_triggerNode_1",
    "type": "responseNode",
    "position": { "x": 0, "y": 400 },
    "data": {
      "nodeId": "graphqlResponseNode",
      "values": {
        "nodeName": "API Response",
        "outputMapping": "{\n  \"word_count\": \"{{codeNode_1.output.word_count}}\",\n  \"char_count\": \"{{codeNode_1.output.char_count}}\",\n  \"summary\": \"{{LLMNode_1.output.generatedResponse}}\"\n}"
      }
    }
  }
];

export const edges = [
  { "id": "triggerNode_1-codeNode_1", "source": "triggerNode_1", "target": "codeNode_1", "sourceHandle": "bottom", "targetHandle": "top", "type": "defaultEdge" },
  { "id": "codeNode_1-branchNode_1", "source": "codeNode_1", "target": "branchNode_1", "sourceHandle": "bottom", "targetHandle": "top", "type": "defaultEdge" },
  { "id": "branch-a", "source": "branchNode_1", "target": "LLMNode_1", "sourceHandle": "bottom", "targetHandle": "top", "data": { "branchName": "Branch 1" }, "type": "branchEdge" },
  { "id": "branch-b", "source": "branchNode_1", "target": "addNode_1", "sourceHandle": "bottom", "targetHandle": "top", "data": { "branchName": "Branch 2" }, "type": "branchEdge" },
  { "id": "LLMNode_1-responseNode_triggerNode_1", "source": "LLMNode_1", "target": "responseNode_triggerNode_1", "sourceHandle": "bottom", "targetHandle": "top", "type": "defaultEdge" },
  { "id": "response-triggerNode_1", "source": "triggerNode_1", "target": "responseNode_triggerNode_1", "sourceHandle": "to-response", "targetHandle": "from-trigger", "type": "responseEdge" }
];
