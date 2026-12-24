/*
 * Product Recall Matcher
 *
 *   API Request [triggerNode_1]  items (CSV or one product per line), lookbackYears
 *   -> Code [codeNode_788]  Find Candidate Recalls: CPSC Recalls API + deterministic matching (UPC, model, brand, type)
 *   -> Generate JSON [InstructorLLMNode_848]  Judge Candidates: same_product / different_product / unclear + verbatim quote
 *   -> Code [codeNode_389]  Evidence Lock: verifies every quote and identifier, fails closed
 *   -> API Response (summary, items, source, disclaimer)
 *
 * Full documentation: README.md and agent.md in this kit.
 */
// Flow: product-recall-matcher

// -- Meta --
export const meta = {
  "name": "Product Recall Matcher",
  "description": "Checks a shop's stock list against U.S. CPSC product recalls. Deterministic retrieval finds candidate recalls, an LLM judges each one with a word-for-word quote, and an evidence lock verifies every quote and identifier before anything is reported.",
  "tags": [
    "product-safety",
    "recalls",
    "cpsc",
    "retail",
    "ecommerce",
    "inventory",
    "compliance",
    "deterministic"
  ],
  "testInput": {
    "items": "name,brand,model,upc\nHalwin 52-Inch Ceiling Fan,Hampton Bay,,840059614922\nTabletop Fire Pit,Brookstone,,\nMax 2.1 Swing Set,Vuly Play,,\nDigital Stopwatch Timer,Arbor Scientific,,\nLED Light Bulb 60W,Hampton Bay,,\nCast Iron Skillet 10 inch,Lodge,L8SK3,\nWooden Toy Train Set,Melissa and Doug,,\n",
    "lookbackYears": "3"
  },
  "githubUrl": "https://github.com/Lamatic/AgentKit/tree/main/kits/product-recall-matcher",
  "documentationUrl": "https://github.com/Lamatic/AgentKit/blob/main/kits/product-recall-matcher/README.md",
  "deployUrl": "",
  "author": {
    "name": "Pankhi Shukla",
    "email": "shukla.pankhi@gmail.com"
  }
};

// -- Inputs --
export const inputs = {
  "InstructorLLMNode_848": [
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
    "product_recall_matcher_instructor_llmnode_848_system_0": "@prompts/product-recall-matcher_instructor-llmnode-848_system_0.md",
    "product_recall_matcher_instructor_llmnode_848_user_1": "@prompts/product-recall-matcher_instructor-llmnode-848_user_1.md"
  },
  "modelConfigs": {
    "product_recall_matcher_instructor_llmnode_848_generative_model_name": "@model-configs/product-recall-matcher_instructor-llmnode-848_generative-model-name.ts"
  },
  "scripts": {
    "product_recall_matcher_code_node_788_code": "@scripts/product-recall-matcher_code-node-788_code.ts",
    "product_recall_matcher_code_node_389_code": "@scripts/product-recall-matcher_code-node-389_code.ts"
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
        "advance_schema": "{\n  \"items\": \"string\",\n  \"lookbackYears\": \"string\"\n}"
      }
    }
  },
  {
    "id": "codeNode_788",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "codeNode",
      "values": {
        "code": "@scripts/product-recall-matcher_code-node-788_code.ts",
        "nodeName": "Find Candidate Recalls"
      }
    }
  },
  {
    "id": "InstructorLLMNode_848",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "InstructorLLMNode",
      "values": {
        "tools": [],
        "schema": "{\n  \"type\": \"object\",\n  \"properties\": {\n    \"decisions\": {\n      \"type\": \"array\",\n      \"items\": {\n        \"type\": \"object\",\n        \"properties\": {\n          \"itemId\": {\n            \"type\": \"string\",\n            \"description\": \"The itemId exactly as given\"\n          },\n          \"candidateId\": {\n            \"type\": \"string\",\n            \"description\": \"The candidateId exactly as given\"\n          },\n          \"verdict\": {\n            \"type\": \"string\",\n            \"enum\": [\n              \"same_product\",\n              \"different_product\",\n              \"unclear\"\n            ]\n          },\n          \"evidence\": {\n            \"type\": \"string\",\n            \"description\": \"8 to 40 words copied word for word from the candidate title, product names or description\"\n          },\n          \"reason\": {\n            \"type\": \"string\",\n            \"description\": \"One short sentence for a shop owner\"\n          }\n        },\n        \"additionalProperties\": true\n      },\n      \"description\": \"One decision for every candidate recall\"\n    }\n  }\n}",
        "prompts": [
          {
            "id": "187c2f4b-c23d-4545-abef-73dc897d6b7b",
            "role": "system",
            "content": "@prompts/product-recall-matcher_instructor-llmnode-848_system_0.md"
          },
          {
            "id": "187c2f4b-c23d-4545-abef-73dc897d6b7d",
            "role": "user",
            "content": "@prompts/product-recall-matcher_instructor-llmnode-848_user_1.md"
          }
        ],
        "memories": "[]",
        "messages": "[]",
        "nodeName": "Judge Candidates",
        "attachments": "",
        "generativeModelName": "@model-configs/product-recall-matcher_instructor-llmnode-848_generative-model-name.ts"
      }
    }
  },
  {
    "id": "codeNode_389",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "codeNode",
      "values": {
        "code": "@scripts/product-recall-matcher_code-node-389_code.ts",
        "nodeName": "Evidence Lock"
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
        "outputMapping": "{\n  \"summary\": \"{{codeNode_389.output.summary}}\",\n  \"items\": \"{{codeNode_389.output.items}}\",\n  \"source\": \"{{codeNode_389.output.source}}\",\n  \"disclaimer\": \"{{codeNode_389.output.disclaimer}}\"\n}"
      }
    }
  }
];

export const edges = [
  {
    "id": "triggerNode_1-codeNode_788",
    "source": "triggerNode_1",
    "target": "codeNode_788",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "codeNode_788-InstructorLLMNode_848",
    "source": "codeNode_788",
    "target": "InstructorLLMNode_848",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "InstructorLLMNode_848-codeNode_389",
    "source": "InstructorLLMNode_848",
    "target": "codeNode_389",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "codeNode_389-responseNode_triggerNode_1",
    "source": "codeNode_389",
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
