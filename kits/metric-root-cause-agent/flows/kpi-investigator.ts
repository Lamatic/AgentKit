// Flow: kpi-investigator

// -- Meta --
export const meta = {
  "name": "kpi-investigator",
  "description": "",
  "tags": [],
  "testInput": null,
  "githubUrl": "",
  "documentationUrl": "",
  "deployUrl": "",
  "author": {
    "name": "GAURAV JADLI",
    "email": "gjadli22comp@student.mes.ac.in"
  }
};

// -- Inputs --
export const inputs = {
  "postgresNode_416": [
    {
      "name": "credentials",
      "label": "Credentials",
      "type": "select"
    }
  ],
  "postgresNode_118": [
    {
      "name": "credentials",
      "label": "Credentials",
      "type": "select"
    }
  ],
  "postgresNode_974": [
    {
      "name": "credentials",
      "label": "Credentials",
      "type": "select"
    }
  ],
  "postgresNode_684": [
    {
      "name": "credentials",
      "label": "Credentials",
      "type": "select"
    }
  ],
  "LLMNode_187": [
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
    "kpi_investigator_llmnode_187_system_0": "@prompts/kpi-investigator_llmnode-187_system_0.md",
    "kpi_investigator_llmnode_187_user_1": "@prompts/kpi-investigator_llmnode-187_user_1.md"
  },
  "modelConfigs": {
    "kpi_investigator_llmnode_187_generative_model_name": "@model-configs/kpi-investigator_llmnode-187_generative-model-name.ts"
  },
  "scripts": {
    "kpi_investigator_code_node_167_code": "@scripts/kpi-investigator_code-node-167_code.ts",
    "kpi_investigator_code_node_306_code": "@scripts/kpi-investigator_code-node-306_code.ts"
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
        "advance_schema": "{\n  \"question\": \"string\",\n  \"current_month\": \"string\",\n  \"previous_month\": \"string\"\n}"
      }
    }
  },
  {
    "id": "codeNode_167",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "codeNode",
      "values": {
        "code": "@scripts/kpi-investigator_code-node-167_code.ts",
        "nodeName": "Code"
      }
    }
  },
  {
    "id": "postgresNode_416",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "postgresNode",
      "values": {
        "id": "postgresNode_416",
        "query": "SELECT r.region_name, p.category, o.channel,\n  round(SUM(o.revenue) FILTER (WHERE to_char(o.order_date,'YYYY-MM')='{{codeNode_167.output.current}}')) AS current_rev,\n  round(SUM(o.revenue) FILTER (WHERE to_char(o.order_date,'YYYY-MM')='{{codeNode_167.output.previous}}')) AS previous_rev\nFROM orders o JOIN regions r USING (region_id) JOIN products p USING (product_id)\nWHERE to_char(o.order_date,'YYYY-MM') IN ('{{codeNode_167.output.previous}}','{{codeNode_167.output.current}}')\nGROUP BY 1,2,3\nORDER BY COALESCE(SUM(o.revenue) FILTER (WHERE to_char(o.order_date,'YYYY-MM')='{{codeNode_167.output.current}}'),0)\n       - COALESCE(SUM(o.revenue) FILTER (WHERE to_char(o.order_date,'YYYY-MM')='{{codeNode_167.output.previous}}'),0)\nLIMIT 6;",
        "action": "runQuery",
        "nodeName": "Drill-down by category",
        "credentials": "neon-reader-2"
      }
    }
  },
  {
    "id": "postgresNode_118",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "postgresNode",
      "values": {
        "id": "postgresNode_118",
        "query": "SELECT p.product_name,\n  round(SUM(o.revenue) FILTER (WHERE to_char(o.order_date,'YYYY-MM')='{{codeNode_167.output.current}}')) AS current_rev,\n  round(SUM(o.revenue) FILTER (WHERE to_char(o.order_date,'YYYY-MM')='{{codeNode_167.output.previous}}')) AS previous_rev,\n  SUM(o.quantity) FILTER (WHERE to_char(o.order_date,'YYYY-MM')='{{codeNode_167.output.current}}') AS current_units,\n  SUM(o.quantity) FILTER (WHERE to_char(o.order_date,'YYYY-MM')='{{codeNode_167.output.previous}}') AS previous_units,\n  round(AVG(o.discount_pct) FILTER (WHERE to_char(o.order_date,'YYYY-MM')='{{codeNode_167.output.current}}'),2) AS current_discount,\n  round(AVG(o.discount_pct) FILTER (WHERE to_char(o.order_date,'YYYY-MM')='{{codeNode_167.output.previous}}'),2) AS previous_discount\nFROM orders o JOIN products p USING (product_id)\nGROUP BY 1;",
        "action": "runQuery",
        "nodeName": "Product drill-down",
        "credentials": "neon-reader-2"
      }
    }
  },
  {
    "id": "postgresNode_974",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "postgresNode",
      "values": {
        "id": "postgresNode_974",
        "query": "SELECT r.region_name,\n  round(SUM(o.revenue) FILTER (WHERE to_char(o.order_date,'YYYY-MM')='{{codeNode_167.output.current}}')) AS current_rev,\n  round(SUM(o.revenue) FILTER (WHERE to_char(o.order_date,'YYYY-MM')='{{codeNode_167.output.previous}}')) AS previous_rev\nFROM orders o JOIN regions r USING (region_id)\nGROUP BY 1;",
        "action": "runQuery",
        "nodeName": "Postgres",
        "credentials": "neon-reader-2"
      }
    }
  },
  {
    "id": "postgresNode_684",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "postgresNode",
      "values": {
        "id": "postgresNode_684",
        "query": "SELECT to_char(order_date,'YYYY-MM') AS month, round(sum(revenue)) AS revenue\nFROM orders GROUP BY 1 ORDER BY 1;",
        "action": "runQuery",
        "nodeName": "Monthly trend",
        "credentials": "neon-reader-2"
      }
    }
  },
  {
    "id": "codeNode_306",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "codeNode",
      "values": {
        "code": "@scripts/kpi-investigator_code-node-306_code.ts",
        "nodeName": "Rank causes"
      }
    }
  },
  {
    "id": "LLMNode_187",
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
            "content": "@prompts/kpi-investigator_llmnode-187_system_0.md"
          },
          {
            "id": "187c2f4b-c23d-4545-abef-73dc897d6b7d",
            "role": "user",
            "content": "@prompts/kpi-investigator_llmnode-187_user_1.md"
          }
        ],
        "memories": "[]",
        "messages": "[]",
        "nodeName": "Generate Text",
        "nodeTools": [],
        "mcpServers": [],
        "attachments": "",
        "credentials": "",
        "generativeModelName": "@model-configs/kpi-investigator_llmnode-187_generative-model-name.ts"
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
        "outputMapping": "{\n  \"answer\": \"{{LLMNode_187.output.generatedResponse}}\",\n  \"evidence\": \"{{codeNode_306.output.evidence}}\",\n  \"trend\": \"{{postgresNode_684.output.queryResult}}\"\n}"
      }
    }
  }
];

export const edges = [
  {
    "id": "LLMNode_187-responseNode_triggerNode_1-520",
    "source": "LLMNode_187",
    "target": "responseNode_triggerNode_1",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "postgresNode_416-postgresNode_118-774",
    "source": "postgresNode_416",
    "target": "postgresNode_118",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "postgresNode_118-postgresNode_974",
    "source": "postgresNode_118",
    "target": "postgresNode_974",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "triggerNode_1-codeNode_167-436",
    "source": "triggerNode_1",
    "target": "codeNode_167",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "codeNode_167-postgresNode_416-758",
    "source": "codeNode_167",
    "target": "postgresNode_416",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "codeNode_306-LLMNode_187-216",
    "source": "codeNode_306",
    "target": "LLMNode_187",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "postgresNode_974-postgresNode_684-815",
    "source": "postgresNode_974",
    "target": "postgresNode_684",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "postgresNode_684-codeNode_306-507",
    "source": "postgresNode_684",
    "target": "codeNode_306",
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
