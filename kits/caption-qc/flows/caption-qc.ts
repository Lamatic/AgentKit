export const meta = {
  "name": "caption-qc",
  "description": "Audit SubRip subtitle timing and reading speed, then suggest edits for the flagged cues.",
  "tags": [
    "subtitles",
    "video-editing",
    "accessibility"
  ],
  "author": {
    "name": "Chauhan Saumyakumar Dilipkumar",
    "email": "saumyac56@gmail.com"
  },
  "testInput": {
    "srt": "1\n00:00:00,000 --> 00:00:02,000\nOpen the menu."
  }
};

export const inputs = {
  "LLMNode_1": [
    {
      "name": "generativeModelName",
      "label": "Editorial model",
      "type": "model"
    }
  ]
};

export const references = {
  "constitutions": {
    "default": "@constitutions/default.md"
  },
  "scripts": {
    "audit": "@scripts/audit.ts"
  },
  "prompts": {
    "editor": "@prompts/editor.md",
    "findings": "@prompts/findings.md"
  },
  "modelConfigs": {
    "editor": "@model-configs/editor.ts"
  }
};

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
        "advance_schema": "{\"srt\":\"string\"}"
      }
    }
  },
  {
    "id": "codeNode_1",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 180
    },
    "data": {
      "nodeId": "codeNode",
      "values": {
        "nodeName": "Audit subtitles",
        "code": "@scripts/audit.ts"
      }
    }
  },
  {
    "id": "LLMNode_1",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 360
    },
    "data": {
      "nodeId": "LLMNode",
      "values": {
        "nodeName": "Suggest edits",
        "tools": [],
        "prompts": [
          {
            "id": "caption-editor-system",
            "role": "system",
            "content": "@prompts/editor.md"
          },
          {
            "id": "caption-editor-user",
            "role": "user",
            "content": "@prompts/findings.md"
          }
        ],
        "messages": "[]",
        "memories": "[]",
        "credentials": "",
        "generativeModelName": "@model-configs/editor.ts"
      }
    }
  },
  {
    "id": "responseNode_triggerNode_1",
    "type": "responseNode",
    "position": {
      "x": 0,
      "y": 540
    },
    "data": {
      "nodeId": "graphqlResponseNode",
      "values": {
        "id": "responseNode_triggerNode_1",
        "nodeName": "API Response",
        "headers": "{\"content-type\":\"application/json\"}",
        "outputMapping": "{\"audit\":\"{{codeNode_1.output}}\",\"review\":\"{{LLMNode_1.output.generatedResponse}}\"}"
      }
    }
  }
];

export const edges = [
  {
    "id": "triggerNode_1-codeNode_1",
    "source": "triggerNode_1",
    "target": "codeNode_1",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "codeNode_1-LLMNode_1",
    "source": "codeNode_1",
    "target": "LLMNode_1",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "LLMNode_1-responseNode_triggerNode_1",
    "source": "LLMNode_1",
    "target": "responseNode_triggerNode_1",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "triggerNode_1-responseNode_triggerNode_1",
    "source": "triggerNode_1",
    "target": "responseNode_triggerNode_1",
    "sourceHandle": "to-response",
    "targetHandle": "from-trigger",
    "type": "responseEdge"
  }
];

export default { meta, inputs, references, nodes, edges };
