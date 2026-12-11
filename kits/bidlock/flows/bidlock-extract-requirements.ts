// Flow: bidlock-extract-requirements

// -- Meta --
export const meta = {
  "name": "bidlock-extract-requirements",
  "description": "BidLock 1: shreds an RFP into atomic requirements; a code lock drops any requirement whose source quote is not in the RFP.",
  "tags": [
    "bidlock",
    "compliance"
  ],
  "testInput": {
    "rfp_title": "Sample RFP",
    "rfp_text": "4.2 The vendor shall hold a current SOC 2 Type II report covering the hosting environment.\n5.5 The vendor should provide a named customer success manager for the duration of the contract."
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
  "InstructorLLMNode_shred": [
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
    "bidlock_extract_requirements_instructor_llmnode_shred_system_0": "@prompts/bidlock-extract-requirements_instructor-llmnode-shred_system_0.md",
    "bidlock_extract_requirements_instructor_llmnode_shred_user_1": "@prompts/bidlock-extract-requirements_instructor-llmnode-shred_user_1.md"
  },
  "modelConfigs": {
    "bidlock_extract_requirements_instructor_llmnode_shred_generative_model_name": "@model-configs/bidlock-extract-requirements_instructor-llmnode-shred_generative-model-name.ts"
  },
  "scripts": {
    "bidlock_extract_requirements_code_node_lock_code": "@scripts/bidlock-extract-requirements_code-node-lock_code.ts"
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
        "advance_schema": "{\n  \"rfp_title\": \"string\",\n  \"rfp_text\": \"string\"\n}"
      }
    }
  },
  {
    "id": "InstructorLLMNode_shred",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 150
    },
    "data": {
      "nodeId": "InstructorLLMNode",
      "values": {
        "id": "InstructorLLMNode_shred",
        "tools": [],
        "schema": "{\n  \"type\": \"object\",\n  \"properties\": {\n    \"requirements\": {\n      \"type\": \"array\",\n      \"description\": \"Every obligation in the RFP, one per independently verifiable requirement\",\n      \"items\": {\n        \"type\": \"object\",\n        \"properties\": {\n          \"clause_ref\": {\n            \"type\": \"string\",\n            \"description\": \"Clause or section number exactly as printed; empty if none\"\n          },\n          \"requirement\": {\n            \"type\": \"string\",\n            \"description\": \"Concise imperative restatement, max 25 words, numbers kept exactly\"\n          },\n          \"obligation\": {\n            \"type\": \"string\",\n            \"enum\": [\n              \"mandatory\",\n              \"desirable\",\n              \"informational\"\n            ]\n          },\n          \"category\": {\n            \"type\": \"string\",\n            \"enum\": [\n              \"technical\",\n              \"security\",\n              \"legal\",\n              \"commercial\",\n              \"delivery\",\n              \"staffing\",\n              \"support\",\n              \"submission\"\n            ]\n          },\n          \"source_quote\": {\n            \"type\": \"string\",\n            \"description\": \"Exact sentence(s) from the RFP that create this obligation, copied character-for-character\"\n          }\n        },\n        \"required\": [\n          \"clause_ref\",\n          \"requirement\",\n          \"obligation\",\n          \"category\",\n          \"source_quote\"\n        ]\n      }\n    }\n  },\n  \"required\": [\n    \"requirements\"\n  ]\n}",
        "prompts": [
          {
            "id": "p-system",
            "role": "system",
            "content": "@prompts/bidlock-extract-requirements_instructor-llmnode-shred_system_0.md"
          },
          {
            "id": "p-user",
            "role": "user",
            "content": "@prompts/bidlock-extract-requirements_instructor-llmnode-shred_user_1.md"
          }
        ],
        "nodeName": "Shred RFP",
        "generativeModelName": "@model-configs/bidlock-extract-requirements_instructor-llmnode-shred_generative-model-name.ts"
      }
    }
  },
  {
    "id": "codeNode_lock",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 300
    },
    "data": {
      "nodeId": "codeNode",
      "values": {
        "id": "codeNode_lock",
        "code": "@scripts/bidlock-extract-requirements_code-node-lock_code.ts",
        "nodeName": "Lock Requirements"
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
        "outputMapping": "{\n  \"requirements\": \"{{codeNode_lock.output.requirements}}\",\n  \"rejected\": \"{{codeNode_lock.output.rejected}}\",\n  \"stats\": \"{{codeNode_lock.output.stats}}\"\n}"
      }
    }
  }
];

export const edges = [
  {
    "id": "triggerNode_1-InstructorLLMNode_shred",
    "source": "triggerNode_1",
    "target": "InstructorLLMNode_shred",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "InstructorLLMNode_shred-codeNode_lock",
    "source": "InstructorLLMNode_shred",
    "target": "codeNode_lock",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "codeNode_lock-responseNode_triggerNode_1",
    "source": "codeNode_lock",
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
