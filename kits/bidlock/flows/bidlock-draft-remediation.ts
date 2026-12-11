// Flow: bidlock-draft-remediation

// -- Meta --
export const meta = {
  "name": "bidlock-draft-remediation",
  "description": "BidLock 3: drafts drop-in proposal text for each gap; a code guard marks any unsupported specific as [CONFIRM].",
  "tags": [
    "bidlock",
    "compliance"
  ],
  "testInput": {
    "rfp_title": "Sample RFP",
    "snapshot": "Weighted readiness 60%.",
    "gaps": "[{\"id\":\"R001\",\"requirement\":\"Hold a current SOC 2 Type II report\",\"source_quote\":\"The vendor shall hold a current SOC 2 Type II report\",\"obligation\":\"mandatory\",\"status\":\"partial\",\"gap\":\"Type II audit still in progress\"}]",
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
  "InstructorLLMNode_fix": [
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
    "bidlock_draft_remediation_instructor_llmnode_fix_system_0": "@prompts/bidlock-draft-remediation_instructor-llmnode-fix_system_0.md",
    "bidlock_draft_remediation_instructor_llmnode_fix_user_1": "@prompts/bidlock-draft-remediation_instructor-llmnode-fix_user_1.md"
  },
  "modelConfigs": {
    "bidlock_draft_remediation_instructor_llmnode_fix_generative_model_name": "@model-configs/bidlock-draft-remediation_instructor-llmnode-fix_generative-model-name.ts"
  },
  "scripts": {
    "bidlock_draft_remediation_code_node_guard_code": "@scripts/bidlock-draft-remediation_code-node-guard_code.ts"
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
        "advance_schema": "{\n  \"rfp_title\": \"string\",\n  \"snapshot\": \"string\",\n  \"gaps\": \"string\",\n  \"proposal_text\": \"string\"\n}"
      }
    }
  },
  {
    "id": "InstructorLLMNode_fix",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 150
    },
    "data": {
      "nodeId": "InstructorLLMNode",
      "values": {
        "id": "InstructorLLMNode_fix",
        "tools": [],
        "schema": "{\n  \"type\": \"object\",\n  \"properties\": {\n    \"fixes\": {\n      \"type\": \"array\",\n      \"items\": {\n        \"type\": \"object\",\n        \"properties\": {\n          \"id\": {\n            \"type\": \"string\"\n          },\n          \"fix_text\": {\n            \"type\": \"string\"\n          },\n          \"placement\": {\n            \"type\": \"string\"\n          },\n          \"owner\": {\n            \"type\": \"string\"\n          },\n          \"effort\": {\n            \"type\": \"string\",\n            \"enum\": [\n              \"quick\",\n              \"moderate\",\n              \"significant\"\n            ]\n          }\n        },\n        \"required\": [\n          \"id\",\n          \"fix_text\",\n          \"placement\",\n          \"owner\",\n          \"effort\"\n        ]\n      }\n    },\n    \"summary\": {\n      \"type\": \"object\",\n      \"properties\": {\n        \"headline\": {\n          \"type\": \"string\"\n        },\n        \"top_risks\": {\n          \"type\": \"array\",\n          \"items\": {\n            \"type\": \"string\"\n          }\n        },\n        \"win_themes\": {\n          \"type\": \"array\",\n          \"items\": {\n            \"type\": \"string\"\n          }\n        }\n      },\n      \"required\": [\n        \"headline\",\n        \"top_risks\",\n        \"win_themes\"\n      ]\n    }\n  },\n  \"required\": [\n    \"fixes\",\n    \"summary\"\n  ]\n}",
        "prompts": [
          {
            "id": "p-system",
            "role": "system",
            "content": "@prompts/bidlock-draft-remediation_instructor-llmnode-fix_system_0.md"
          },
          {
            "id": "p-user",
            "role": "user",
            "content": "@prompts/bidlock-draft-remediation_instructor-llmnode-fix_user_1.md"
          }
        ],
        "nodeName": "Draft Fixes",
        "generativeModelName": "@model-configs/bidlock-draft-remediation_instructor-llmnode-fix_generative-model-name.ts"
      }
    }
  },
  {
    "id": "codeNode_guard",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 300
    },
    "data": {
      "nodeId": "codeNode",
      "values": {
        "id": "codeNode_guard",
        "code": "@scripts/bidlock-draft-remediation_code-node-guard_code.ts",
        "nodeName": "Guard Commitments"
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
        "outputMapping": "{\n  \"fixes\": \"{{codeNode_guard.output.fixes}}\",\n  \"summary\": \"{{codeNode_guard.output.summary}}\",\n  \"guard\": \"{{codeNode_guard.output.guard}}\"\n}"
      }
    }
  }
];

export const edges = [
  {
    "id": "triggerNode_1-InstructorLLMNode_fix",
    "source": "triggerNode_1",
    "target": "InstructorLLMNode_fix",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "InstructorLLMNode_fix-codeNode_guard",
    "source": "InstructorLLMNode_fix",
    "target": "codeNode_guard",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "codeNode_guard-responseNode_triggerNode_1",
    "source": "codeNode_guard",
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
