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
 * 2. `Parse` (codeNode_620) — `@scripts/flow-doctor-audit_code-node-620_code.ts`: reads the input, parses the flow.
 * 3. `References` (codeNode_874) — `@scripts/flow-doctor-audit_code-node-874_code.ts`: FD-REF-1/2/3.
 * 4. `Structure` (codeNode_940) — `@scripts/flow-doctor-audit_code-node-940_code.ts`: the other checks + the report.
 * 5. `API Response` (graphqlResponseNode) — returns the report as `report`.
 * Three code steps because Lamatic caps a code step at ~10 KB of code.
 * Code only: no model, no credentials.
 */

// Flow: flow-doctor-audit

// -- Meta --
export const meta = {
  "name": "flow-doctor-audit",
  "description": "Finds wiring mistakes in an exported Lamatic flow that still let it test green.",
  "tags": [
    "testing",
    "lint"
  ],
  "testInput": {
    "flow": "export const nodes = [{\"id\":\"triggerNode_1\",\"type\":\"triggerNode\",\"data\":{\"nodeId\":\"graphqlNode\",\"trigger\":true,\"values\":{\"nodeName\":\"API Request\"}}},{\"id\":\"responseNode_triggerNode_1\",\"type\":\"responseNode\",\"data\":{\"nodeId\":\"graphqlResponseNode\",\"values\":{\"nodeName\":\"API Response\",\"outputMapping\":\"{\\\"answer\\\": \\\"workflow.codeNode_1.output.answer\\\"}\"}}}];\nexport const edges = [{\"id\":\"response-trigger_triggerNode_1\",\"source\":\"triggerNode_1\",\"target\":\"responseNode_triggerNode_1\",\"type\":\"responseEdge\"}];"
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
    "flow_doctor_audit_code_node_620_code": "@scripts/flow-doctor-audit_code-node-620_code.ts",
    "flow_doctor_audit_code_node_874_code": "@scripts/flow-doctor-audit_code-node-874_code.ts",
    "flow_doctor_audit_code_node_940_code": "@scripts/flow-doctor-audit_code-node-940_code.ts"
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
        "advance_schema": "{\n  \"flow\": \"string\"\n}"
      }
    }
  },
  {
    "id": "codeNode_620",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "codeNode",
      "values": {
        "code": "@scripts/flow-doctor-audit_code-node-620_code.ts",
        "nodeName": "Parse"
      }
    }
  },
  {
    "id": "codeNode_874",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "codeNode",
      "values": {
        "code": "@scripts/flow-doctor-audit_code-node-874_code.ts",
        "nodeName": "References"
      }
    }
  },
  {
    "id": "codeNode_940",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "codeNode",
      "values": {
        "code": "@scripts/flow-doctor-audit_code-node-940_code.ts",
        "nodeName": "Structure"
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
        "outputMapping": "{\n  \"report\": \"{{codeNode_940.output}}\"\n}"
      }
    }
  }
];

export const edges = [
  {
    "id": "triggerNode_1-codeNode_620",
    "source": "triggerNode_1",
    "target": "codeNode_620",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "codeNode_620-codeNode_874",
    "source": "codeNode_620",
    "target": "codeNode_874",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "codeNode_874-codeNode_940",
    "source": "codeNode_874",
    "target": "codeNode_940",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "codeNode_940-responseNode_triggerNode_1",
    "source": "codeNode_940",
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
