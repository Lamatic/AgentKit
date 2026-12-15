/*
 * # invoice-audit
 * Checks a vendor tax invoice against the purchase order (PO) and the goods receipt note (GRN)
 * before payment, the "three-way match" accounts teams do by hand.
 *
 * 1. Audit Request (GraphQL trigger) takes po_text, invoice_text and grn_text.
 * 2. Document Extractor (LLM, LLMNode_946) copies the three documents into one JSON object. It does no maths.
 * 3. Three Way Match and GST Checker (code, codeNode_648) does every check: quantity vs ordered and received,
 *    rate vs PO, line maths, GSTIN checksum, CGST+SGST vs IGST from the two state codes,
 *    GST amount per slab, and the invoice total. Any number it can't find in the original
 *    text is marked unverified and not used.
 * 4. Audit Explainer (LLM, LLMNode_947) turns the checker result into a short summary, next steps and a
 *    draft email to the vendor. It may only use figures that are in the checker output.
 * 5. Audit Response returns { audit, explanation }.
 */
// Flow: invoice-audit

// -- Meta --
export const meta = {
  "name": "invoice-audit",
  "description": "Three-way match of a vendor invoice against the purchase order and goods receipt, with GST checks done in code.",
  "tags": [
    "finance",
    "accounts-payable",
    "gst",
    "invoice",
    "india"
  ],
  "testInput": {
    "po_text": "NIMBUS LABS PRIVATE LIMITED\n4th Floor, Prestige Tech Park, Bengaluru, Karnataka 560103\nGSTIN: 29AAGCN5678K1ZO\n\nPURCHASE ORDER\nPO No: NL/PO/2026/0412          PO Date: 02-12-2026\nVendor: Vertex Systems Pvt Ltd, Pune (GSTIN 27AABCV1234F1ZO)\n\n#  Item                                   HSN        Qty   Rate (Rs)    Amount (Rs)\n1  Dell Latitude 3550 Laptop (i5/16GB)    84713010   20    52,000.00    10,40,000.00\n2  Logitech MK270 Keyboard Mouse Combo    84716060   20     1,450.00       29,000.00\n3  LG 27MP400 27 inch Monitor             85285200   10     9,800.00       98,000.00\n\nSub total: 11,67,000.00\nIGST @ 18%: 2,10,060.00\nPO Total: 13,77,060.00\n\nDelivery to Bengaluru office. Payment 30 days from receipt of goods.\nApproved by: Priya Raman, Procurement\n",
    "invoice_text": "VERTEX SYSTEMS PVT LTD\nPlot 18, Hinjewadi Phase 2, Pune, Maharashtra 411057\nGSTIN: 27AABCV1234F1ZO\n\nTAX INVOICE\nInvoice No: VS/26-27/1187     Invoice Date: 10-12-2026\nPO Ref: NL/PO/2026/0412\nBill To: Nimbus Labs Private Limited, Bengaluru, Karnataka\nBuyer GSTIN: 29AAGCN5678K1ZO\n\n#  Description                            HSN/SAC    Qty   Rate       Taxable     GST%  CGST       SGST\n1  Dell Latitude 3550 Laptop (i5/16GB)    84713010   20    54,500.00  10,90,000.00 18   98,100.00  98,100.00\n2  Logitech MK270 Keyboard Mouse Combo    84716060   20     1,450.00     29,000.00 18    2,610.00   2,610.00\n3  LG 27MP400 27 inch Monitor             85285200   10     9,800.00     98,000.00 18    8,820.00   8,820.00\n4  Installation and setup charges         998713      1    15,000.00     15,000.00 18    1,350.00   1,350.00\n\nTaxable value: 12,32,000.00\nCGST: 1,10,880.00\nSGST: 1,10,880.00\nGrand Total: 14,53,760.00\nAmount in words: Fourteen lakh fifty three thousand seven hundred sixty only\n\nBank: HDFC Bank, Pune. Payment due in 30 days.\n",
    "grn_text": "NIMBUS LABS PRIVATE LIMITED - STORES\nGOODS RECEIPT NOTE\nGRN No: GRN-2026-1093       Date: 09-12-2026\nAgainst PO: NL/PO/2026/0412   Vendor: Vertex Systems Pvt Ltd\n\n#  Item                                   Qty Ordered   Qty Received   Remarks\n1  Dell Latitude 3550 Laptop (i5/16GB)    20            18             2 units short, vendor to send later\n2  Logitech MK270 Keyboard Mouse Combo    20            20             OK\n3  LG 27MP400 27 inch Monitor             10            10             OK\n\nReceived by: Arjun K (Stores)\n"
  },
  "githubUrl": "https://github.com/Lamatic/AgentKit/tree/main/kits/invoiceguard",
  "documentationUrl": "",
  "deployUrl": "",
  "author": {
    "name": "Rahul Ranjan",
    "email": "ranjanr24@iitk.ac.in"
  }
};

// -- Inputs --
export const inputs = {
  "LLMNode_946": [
    {
      "name": "generativeModelName",
      "label": "Generative Model Name",
      "type": "model"
    }
  ],
  "LLMNode_947": [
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
    "invoice_audit_llmnode_946_system_0": "@prompts/invoice-audit_llmnode-946_system_0.md",
    "invoice_audit_llmnode_946_user_1": "@prompts/invoice-audit_llmnode-946_user_1.md",
    "invoice_audit_llmnode_947_system_0": "@prompts/invoice-audit_llmnode-947_system_0.md",
    "invoice_audit_llmnode_947_user_1": "@prompts/invoice-audit_llmnode-947_user_1.md"
  },
  "modelConfigs": {
    "invoice_audit_llmnode_946_generative_model_name": "@model-configs/invoice-audit_llmnode-946_generative-model-name.ts",
    "invoice_audit_llmnode_947_generative_model_name": "@model-configs/invoice-audit_llmnode-947_generative-model-name.ts"
  },
  "scripts": {
    "invoice_audit_code_node_648_code": "@scripts/invoice-audit_code-node-648_code.ts"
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
        "nodeName": "Audit Request",
        "responeType": "realtime",
        "advance_schema": "{\"po_text\":\"string\",\"invoice_text\":\"string\",\"grn_text\":\"string\"}"
      }
    }
  },
  {
    "id": "LLMNode_946",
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
            "id": "extract-system-0001",
            "role": "system",
            "content": "@prompts/invoice-audit_llmnode-946_system_0.md"
          },
          {
            "id": "extract-user-0001",
            "role": "user",
            "content": "@prompts/invoice-audit_llmnode-946_user_1.md"
          }
        ],
        "memories": "[]",
        "messages": "[]",
        "nodeName": "Document Extractor",
        "nodeTools": [],
        "mcpServers": [],
        "attachments": "",
        "credentials": "",
        "generativeModelName": "@model-configs/invoice-audit_llmnode-946_generative-model-name.ts"
      }
    }
  },
  {
    "id": "codeNode_648",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 0
    },
    "data": {
      "nodeId": "codeNode",
      "values": {
        "code": "@scripts/invoice-audit_code-node-648_code.ts",
        "nodeName": "Three Way Match and GST Checker"
      }
    }
  },
  {
    "id": "LLMNode_947",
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
            "id": "explain-system-0001",
            "role": "system",
            "content": "@prompts/invoice-audit_llmnode-947_system_0.md"
          },
          {
            "id": "explain-user-0001",
            "role": "user",
            "content": "@prompts/invoice-audit_llmnode-947_user_1.md"
          }
        ],
        "memories": "[]",
        "messages": "[]",
        "nodeName": "Audit Explainer",
        "nodeTools": [],
        "mcpServers": [],
        "attachments": "",
        "credentials": "",
        "generativeModelName": "@model-configs/invoice-audit_llmnode-947_generative-model-name.ts"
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
        "headers": "{\"content-type\":\"application/json\"}",
        "retries": "0",
        "nodeName": "Audit Response",
        "webhookUrl": "",
        "retry_delay": "0",
        "outputMapping": "{\"audit\":\"{{codeNode_648.output}}\",\"explanation\":\"{{LLMNode_947.output.generatedResponse}}\"}"
      }
    }
  }
];

export const edges = [
  {
    "id": "triggerNode_1-LLMNode_946",
    "source": "triggerNode_1",
    "target": "LLMNode_946",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "LLMNode_946-codeNode_648",
    "source": "LLMNode_946",
    "target": "codeNode_648",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "codeNode_648-LLMNode_947",
    "source": "codeNode_648",
    "target": "LLMNode_947",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "LLMNode_947-responseNode_triggerNode_1",
    "source": "LLMNode_947",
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
