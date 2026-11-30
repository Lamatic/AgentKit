/*
 * # flow-doctor-audit
 * Static audit of one exported Lamatic flow: finds wiring mistakes that let a flow test green while
 * returning empty or wrong output.
 *
 * ## Inputs
 * | Field | Type | Required | Description |
 * |---|---|---|---|
 * | `flow` | string | Yes | The exported flow file text, or a JSON envelope `{ flow, resources, files }`, or either as base64. |
 *
 * ## Outputs
 * | Field | Type | Description |
 * |---|---|---|
 * | `report` | object | `{ status, flow, summary, findings[], problems[] }` — see agent.md |
 *
 * ## Node Walkthrough
 * 1. `API Request` (graphqlNode) — receives `flow`.
 * 2. `Lint` (codeNode) — runs `@scripts/flow-doctor-audit_lint.ts`: parses the flow and applies the checks.
 * 3. `API Response` (graphqlResponseNode) — returns the code step's report as `report`.
 * Code only: no model, no credentials.
 */

// Flow: flow-doctor-audit

export const meta = {
  "name": "flow-doctor-audit",
  "description": "Finds wiring mistakes in an exported Lamatic flow that still let it test green.",
  "tags": ["testing", "lint"],
  "testInput": {
    "flow": "export const nodes = [{\"id\":\"triggerNode_1\",\"type\":\"triggerNode\",\"data\":{\"nodeId\":\"graphqlNode\",\"trigger\":true,\"values\":{\"nodeName\":\"API Request\"}}},{\"id\":\"responseNode_triggerNode_1\",\"type\":\"responseNode\",\"data\":{\"nodeId\":\"graphqlResponseNode\",\"values\":{\"nodeName\":\"API Response\",\"outputMapping\":\"{\\\"answer\\\": \\\"workflow.codeNode_1.output.answer\\\"}\"}}}];\nexport const edges = [{\"id\":\"response-trigger_triggerNode_1\",\"source\":\"triggerNode_1\",\"target\":\"responseNode_triggerNode_1\",\"type\":\"responseEdge\"}];"
  },
  "githubUrl": "https://github.com/Lamatic/AgentKit/tree/main/kits/flow-doctor",
  "documentationUrl": "",
  "deployUrl": ""
};

export const inputs = {};

export const references = {
  "constitutions": {
    "default": "@constitutions/default.md"
  },
  "scripts": {
    "flow_doctor_audit_lint": "@scripts/flow-doctor-audit_lint.ts"
  }
};

export const nodes = [
  {
    "id": "triggerNode_1",
    "type": "triggerNode",
    "position": { "x": 0, "y": 0 },
    "data": {
      "nodeId": "graphqlNode",
      "trigger": true,
      "values": {
        "id": "triggerNode_1",
        "nodeName": "API Request",
        "responeType": "realtime",
        "advance_schema": "{\n  \"flow\": \"string\"\n}"
      }
    }
  },
  {
    "id": "codeNode_1",
    "type": "dynamicNode",
    "position": { "x": 0, "y": 130 },
    "data": {
      "nodeId": "codeNode",
      "values": {
        "code": "@scripts/flow-doctor-audit_lint.ts",
        "nodeName": "Lint"
      }
    }
  },
  {
    "id": "responseNode_triggerNode_1",
    "type": "responseNode",
    "position": { "x": 0, "y": 260 },
    "data": {
      "nodeId": "graphqlResponseNode",
      "values": {
        "id": "responseNode_triggerNode_1",
        "headers": "{\"content-type\":\"application/json\"}",
        "retries": "0",
        "nodeName": "API Response",
        "webhookUrl": "",
        "retry_delay": "0",
        "outputMapping": "{\n  \"report\": \"{{codeNode_1.output}}\"\n}"
      }
    }
  }
];

export const edges = [
  { "id": "triggerNode_1-codeNode_1", "source": "triggerNode_1", "target": "codeNode_1", "sourceHandle": "bottom", "targetHandle": "top", "type": "defaultEdge" },
  { "id": "codeNode_1-responseNode_triggerNode_1", "source": "codeNode_1", "target": "responseNode_triggerNode_1", "sourceHandle": "bottom", "targetHandle": "top", "type": "defaultEdge" },
  { "id": "response-trigger_triggerNode_1", "source": "triggerNode_1", "target": "responseNode_triggerNode_1", "sourceHandle": "to-response", "targetHandle": "from-trigger", "type": "responseEdge" }
];

export default { meta, inputs, references, nodes, edges };
