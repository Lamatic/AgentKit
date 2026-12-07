/*
 * # flow-doctor-check
 * Runtime check of one test case: compares what a flow actually returned with what was expected, and
 * flags response fields that hold a variable path instead of data.
 *
 * ## Inputs
 * | Field | Type | Required | Description |
 * |---|---|---|---|
 * | `request` | string | Yes | JSON `{ name, actual, expect[] }`; each expectation is `{ path, match, value, tolerance? }`. |
 *
 * ## Outputs
 * | Field | Type | Description |
 * |---|---|---|
 * | `result` | object | `{ name, status, summary, verdicts[], leaks[] }` — see agent.md |
 *
 * ## Node Walkthrough
 * 1. `API Request` (graphqlNode) — receives `request`.
 * 2. `Match` (codeNode_688) — runs `@scripts/flow-doctor-check_code-node-688_code.ts`.
 * 3. `API Response` (graphqlResponseNode) — returns the code step's result as `result`.
 * Code only: no model, no credentials.
 */

// Flow: flow-doctor-check

// -- Meta --
export const meta = {
  "name": "flow-doctor-check",
  "description": "Checks one test case's actual output against expectations and catches unfilled variable paths.",
  "tags": [
    "testing",
    "assertions"
  ],
  "testInput": {
    "request": "{\"name\":\"word count\",\"actual\":{\"word_count\":\"workflow.codeNode_1.output.word_count\",\"char_count\":50},\"expect\":[{\"path\":\"word_count\",\"match\":\"numeric\",\"value\":11},{\"path\":\"char_count\",\"match\":\"numeric\",\"value\":50}]}"
  },
  "githubUrl": "https://github.com/Lamatic/AgentKit/tree/main/kits/flow-doctor",
  "documentationUrl": "",
  "deployUrl": "",
  "author": {
    "name": "Sharif Amlani",
    "email": "sharifocc@gmail.com"
  }
};

// -- Inputs --
export const inputs = {};

// -- References --
export const references = {
  "constitutions": {
    "default": "@constitutions/default.md"
  },
  "scripts": {
    "flow_doctor_check_code_node_688_code": "@scripts/flow-doctor-check_code-node-688_code.ts"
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
        "advance_schema": "{\n  \"request\": \"string\"\n}"
      }
    }
  },
  {
    "id": "codeNode_688",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "codeNode",
      "values": {
        "code": "@scripts/flow-doctor-check_code-node-688_code.ts",
        "nodeName": "Match"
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
        "outputMapping": "{\n  \"result\": \"{{codeNode_688.output}}\"\n}"
      }
    }
  }
];

export const edges = [
  {
    "id": "triggerNode_1-codeNode_688",
    "source": "triggerNode_1",
    "target": "codeNode_688",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "codeNode_688-responseNode_triggerNode_1",
    "source": "codeNode_688",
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
