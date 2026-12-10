// Flow: bidlock-trace-evidence

// -- Meta --
export const meta = {
  "name": "bidlock-trace-evidence",
  "description": "BidLock 2: judges each requirement against the proposal; the Evidence Lock verifies every quoted piece of evidence and downgrades verdicts it cannot prove.",
  "tags": [
    "bidlock",
    "compliance"
  ],
  "testInput": {
    "requirements": "[{\"id\":\"R001\",\"clause_ref\":\"4.2\",\"requirement\":\"Hold a current SOC 2 Type II report\",\"obligation\":\"mandatory\"}]",
    "proposal_text": "Halcyon completed a SOC 2 Type I examination in 2025. Our SOC 2 Type II audit is currently in progress."
  },
  "githubUrl": "https://github.com/Lamatic/AgentKit/tree/main/kits/bidlock",
  "documentationUrl": "",
  "deployUrl": "",
  "author": {
    "name": "Tanisha Agrawal",
    "email": "b24es1016@iitj.ac.in"
  }
};

// -- Inputs --
export const inputs = {
  "InstructorLLMNode_trace": [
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
    "bidlock_trace_evidence_instructor_llmnode_trace_system_0": "@prompts/bidlock-trace-evidence_instructor-llmnode-trace_system_0.md",
    "bidlock_trace_evidence_instructor_llmnode_trace_user_1": "@prompts/bidlock-trace-evidence_instructor-llmnode-trace_user_1.md"
  },
  "modelConfigs": {
    "bidlock_trace_evidence_instructor_llmnode_trace_generative_model_name": "@model-configs/bidlock-trace-evidence_instructor-llmnode-trace_generative-model-name.ts"
  },
  "scripts": {
    "bidlock_trace_evidence_code_node_evidence_code": "@scripts/bidlock-trace-evidence_code-node-evidence_code.ts"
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
        "advance_schema": "{\n  \"requirements\": \"string\",\n  \"proposal_text\": \"string\"\n}"
      }
    }
  },
  {
    "id": "InstructorLLMNode_trace",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 150
    },
    "data": {
      "nodeId": "InstructorLLMNode",
      "values": {
        "id": "InstructorLLMNode_trace",
        "tools": [],
        "schema": "{\n  \"type\": \"object\",\n  \"properties\": {\n    \"assessments\": {\n      \"type\": \"array\",\n      \"items\": {\n        \"type\": \"object\",\n        \"properties\": {\n          \"id\": {\n            \"type\": \"string\"\n          },\n          \"status\": {\n            \"type\": \"string\",\n            \"enum\": [\n              \"met\",\n              \"partial\",\n              \"conflict\",\n              \"missing\",\n              \"verify\"\n            ]\n          },\n          \"evidence\": {\n            \"type\": \"array\",\n            \"items\": {\n              \"type\": \"object\",\n              \"properties\": {\n                \"quote\": {\n                  \"type\": \"string\",\n                  \"description\": \"Exact text copied from the PROPOSAL\"\n                }\n              },\n              \"required\": [\n                \"quote\"\n              ]\n            }\n          },\n          \"reasoning\": {\n            \"type\": \"string\"\n          },\n          \"gap\": {\n            \"type\": \"string\"\n          }\n        },\n        \"required\": [\n          \"id\",\n          \"status\",\n          \"evidence\",\n          \"reasoning\",\n          \"gap\"\n        ]\n      }\n    }\n  },\n  \"required\": [\n    \"assessments\"\n  ]\n}",
        "prompts": [
          {
            "id": "p-system",
            "role": "system",
            "content": "@prompts/bidlock-trace-evidence_instructor-llmnode-trace_system_0.md"
          },
          {
            "id": "p-user",
            "role": "user",
            "content": "@prompts/bidlock-trace-evidence_instructor-llmnode-trace_user_1.md"
          }
        ],
        "nodeName": "Trace Evidence",
        "generativeModelName": "@model-configs/bidlock-trace-evidence_instructor-llmnode-trace_generative-model-name.ts"
      }
    }
  },
  {
    "id": "codeNode_evidence",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 300
    },
    "data": {
      "nodeId": "codeNode",
      "values": {
        "id": "codeNode_evidence",
        "code": "@scripts/bidlock-trace-evidence_code-node-evidence_code.ts",
        "nodeName": "Evidence Lock"
      }
    }
  },
  {
    "id": "responseNode_triggerNode_1",
    "type": "responseNode",
    "position": {
      "x": 0,
      "y": 450
    },
    "data": {
      "nodeId": "graphqlResponseNode",
      "values": {
        "id": "responseNode_triggerNode_1",
        "headers": "{}",
        "retries": "0",
        "nodeName": "API Response",
        "webhookUrl": "",
        "retry_delay": "0",
        "outputMapping": "{\n  \"matrix\": \"{{codeNode_evidence.output.matrix}}\",\n  \"lock\": \"{{codeNode_evidence.output.lock}}\"\n}"
      }
    }
  }
];

export const edges = [
  {
    "id": "triggerNode_1-InstructorLLMNode_trace",
    "source": "triggerNode_1",
    "target": "InstructorLLMNode_trace",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "InstructorLLMNode_trace-codeNode_evidence",
    "source": "InstructorLLMNode_trace",
    "target": "codeNode_evidence",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "codeNode_evidence-responseNode_triggerNode_1",
    "source": "codeNode_evidence",
    "target": "responseNode_triggerNode_1",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "response-responseNode_triggerNode_1",
    "source": "triggerNode_1",
    "target": "responseNode_triggerNode_1",
    "sourceHandle": "to-response",
    "targetHandle": "from-trigger",
    "type": "responseEdge"
  }
];

export default { meta, inputs, references, nodes, edges };
