// Flow: does-the-gap-matter

// -- Meta --
export const meta = {
  "name": "does-the-gap-matter",
  "description": "",
  "tags": [],
  "testInput": null,
  "githubUrl": "",
  "documentationUrl": "",
  "deployUrl": "",
  "author": {
    "name": "Prasoon Kumar Kashyap",
    "email": "prasoonkashyapoff@gmail.com"
  }
};

// -- Inputs --
export const inputs = {
  "LLMNode_301": [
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
    "does_the_gap_matter_llmnode_301_system_0": "@prompts/does-the-gap-matter_llmnode-301_system_0.md",
    "does_the_gap_matter_llmnode_301_user_1": "@prompts/does-the-gap-matter_llmnode-301_user_1.md"
  },
  "modelConfigs": {
    "does_the_gap_matter_llmnode_301_generative_model_name": "@model-configs/does-the-gap-matter_llmnode-301_generative-model-name.ts"
  },
  "scripts": {
    "does_the_gap_matter_code_node_101_code": "@scripts/does-the-gap-matter_code-node-101_code.ts",
    "does_the_gap_matter_code_node_102_code": "@scripts/does-the-gap-matter_code-node-102_code.ts"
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
        "advance_schema": "{\n  \"loan_file\": \"string\"\n}"
      }
    }
  },
  {
    "id": "codeNode_101",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "codeNode",
      "values": {
        "id": "codeNode_101",
        "code": "@scripts/does-the-gap-matter_code-node-101_code.ts",
        "nodeName": "Find Gaps"
      }
    }
  },
  {
    "id": "forLoopNode_201",
    "type": "forLoopNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "forLoopNode",
      "values": {
        "id": "forLoopNode_201",
        "wait": 0,
        "endValue": "10",
        "nodeName": "Ask Each Question",
        "increment": "1",
        "connectedTo": "forLoopEndNode_202",
        "iterateOver": "list",
        "initialValue": "0",
        "iteratorValue": "{{codeNode_101.output.questions}}"
      }
    }
  },
  {
    "id": "LLMNode_301",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "LLMNode",
      "values": {
        "tools": [],
        "prompts": [
          {
            "id": "187c2f4b-c23d-4545-abef-73dc897d6b7b",
            "role": "system",
            "content": "@prompts/does-the-gap-matter_llmnode-301_system_0.md"
          },
          {
            "id": "187c2f4b-c23d-4545-abef-73dc897d6b7d",
            "role": "user",
            "content": "@prompts/does-the-gap-matter_llmnode-301_user_1.md"
          }
        ],
        "memories": "[]",
        "messages": "[]",
        "nodeName": "Decide",
        "nodeTools": [],
        "mcpServers": [],
        "attachments": "",
        "credentials": "",
        "generativeModelName": "@model-configs/does-the-gap-matter_llmnode-301_generative-model-name.ts"
      }
    }
  },
  {
    "id": "forLoopEndNode_202",
    "type": "forLoopEndNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "forLoopEndNode",
      "values": {
        "nodeName": "Loop End",
        "connectedTo": "forLoopNode_201"
      }
    }
  },
  {
    "id": "codeNode_102",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "codeNode",
      "values": {
        "id": "codeNode_102",
        "code": "@scripts/does-the-gap-matter_code-node-102_code.ts",
        "nodeName": "Compare Answers"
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
        "outputMapping": "{\n  \"report\": \"{{codeNode_102.output}}\"\n}"
      }
    }
  }
];

export const edges = [
  {
    "id": "triggerNode_1-codeNode_101",
    "source": "triggerNode_1",
    "target": "codeNode_101",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "codeNode_101-forLoopNode_201",
    "source": "codeNode_101",
    "target": "forLoopNode_201",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "forLoopNode_201-LLMNode_301",
    "source": "forLoopNode_201",
    "target": "LLMNode_301",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "conditionEdge"
  },
  {
    "id": "LLMNode_301-forLoopEndNode_202",
    "source": "LLMNode_301",
    "target": "forLoopEndNode_202",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "forLoopEndNode_202-codeNode_102",
    "source": "forLoopEndNode_202",
    "target": "codeNode_102",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "codeNode_102-responseNode_triggerNode_1",
    "source": "codeNode_102",
    "target": "responseNode_triggerNode_1",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "forLoopNode_201-forLoopEndNode_202",
    "source": "forLoopNode_201",
    "target": "forLoopEndNode_202",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "loopEdge"
  },
  {
    "id": "forLoopEndNode_202-forLoopNode_201",
    "source": "forLoopEndNode_202",
    "target": "forLoopNode_201",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "loopEdge"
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
