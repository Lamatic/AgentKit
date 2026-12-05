/*
 * # Translation Review
 * Reviews a batch of translated UI strings the way a bilingual reviewer would, and proposes drop-in fixes.
 *
 * ## Purpose
 * The i18n Auditor kit splits the work between code and an agent. The kit's app (`apps/lib/checks.ts`) parses
 * the source and target locale files and checks everything that can be checked exactly: missing, empty and stale
 * keys, ICU / i18next / printf placeholders, HTML/JSX tags, ICU syntax, the plural categories the target locale
 * needs (CLDR via Intl.PluralRules), length, whitespace and glossary terms. This flow does only what needs
 * language understanding: meaning, omissions, additions, terminology, tone/formality, grammar and fluency.
 *
 * ## Inputs (API Request, all strings)
 * | Field | Description |
 * |---|---|
 * | `source_locale` | BCP 47 code of the source language, e.g. "en" |
 * | `target_locale` | BCP 47 code of the translation, e.g. "pl" |
 * | `product_context` | Audience, tone/formality rules, UI constraints, or "not provided" |
 * | `glossary` | One entry per line: "term => approved translation"; a bare term is do-not-translate; or "none" |
 * | `entries` | JSON string: array of { key, source, target } (the app sends at most 60) |
 *
 * ## Outputs (API Response)
 * `summary` (string) and `issues[]` of { `key`, `category` (meaning | omission | addition | terminology | tone |
 * grammar | fluency), `severity` (major | minor), `explanation`, `suggestion` }.
 *
 * ## Node Walkthrough
 * 1. `API Request` (`graphqlNode`) — receives the inputs above.
 * 2. `Review Translations` (`InstructorLLMNode_512`) — structured-output LLM call using
 *    `@prompts/translation-review_instructor-llmnode-512_system_0.md` and `@prompts/translation-review_instructor-llmnode-512_user_1.md`, constrained by the JSON schema.
 * 3. `API Response` (`graphqlResponseNode`) — maps `summary` and `issues` to the response.
 *
 * After the flow returns, the app runs `apps/lib/verify.ts`: issues for keys that were not sent are discarded,
 * categories that code owns (placeholders, markup, plurals…) are discarded, and any suggestion that would drop or
 * rename a placeholder or tag is withheld, so a fix can never break the build.
 */

// Flow: translation-review

// -- Meta --
export const meta = {
  "name": "translation-review",
  "description": "Reviews translated UI strings for meaning, omissions, terminology, tone, grammar and fluency, and proposes drop-in fixes. Placeholder, markup and plural checks are done in code by the kit's app.",
  "tags": [
    "i18n",
    "localization",
    "translation",
    "quality"
  ],
  "testInput": {
    "source_locale": "en",
    "target_locale": "pl",
    "product_context": "Note-taking web app for small teams. Informal tone: address the user as \"ty\", never \"Pan/Pani\".",
    "glossary": "Acme Notes\nworkspace => przestrzeń robocza\nnote => notatka",
    "entries": "[{\"key\":\"settings.signOut\",\"source\":\"Sign out\",\"target\":\"Zarejestruj się\"},{\"key\":\"settings.exportHint\",\"source\":\"Export your notes as a ZIP file at any time.\",\"target\":\"Eksportuj notatki jako plik ZIP.\"},{\"key\":\"settings.leavePrompt\",\"source\":\"Are you sure you want to leave this workspace?\",\"target\":\"Czy na pewno chce Pan opuścić tę przestrzeń roboczą?\"},{\"key\":\"inbox.empty\",\"source\":\"Your inbox is empty.\",\"target\":\"Twoja skrzynka odbiorcza jest pusta.\"}]"
  },
  "githubUrl": "https://github.com/Lamatic/AgentKit/tree/main/kits/i18n-auditor",
  "documentationUrl": "",
  "deployUrl": "",
  "author": {
    "name": "Manmohan Radhesham Zanwar",
    "email": "zanwarmanmohan@gmail.com"
  }
};

// -- Inputs --
export const inputs = {
  "InstructorLLMNode_512": [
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
    "translation_review_instructor_llmnode_512_system_0": "@prompts/translation-review_instructor-llmnode-512_system_0.md",
    "translation_review_instructor_llmnode_512_user_1": "@prompts/translation-review_instructor-llmnode-512_user_1.md"
  },
  "modelConfigs": {
    "translation_review_instructor_llmnode_512_generative_model_name": "@model-configs/translation-review_instructor-llmnode-512_generative-model-name.ts"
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
        "advance_schema": "{\n  \"source_locale\": \"string\",\n  \"target_locale\": \"string\",\n  \"product_context\": \"string\",\n  \"glossary\": \"string\",\n  \"entries\": \"string\"\n}"
      }
    }
  },
  {
    "id": "InstructorLLMNode_512",
    "type": "dynamicNode",
    "position": {
      "x": 0,
      "y": 130
    },
    "data": {
      "nodeId": "InstructorLLMNode",
      "values": {
        "tools": [],
        "schema": "{\n  \"type\": \"object\",\n  \"properties\": {\n    \"summary\": {\n      \"type\": \"string\",\n      \"required\": true\n    },\n    \"issues\": {\n      \"type\": \"array\",\n      \"items\": {\n        \"type\": \"object\",\n        \"properties\": {\n          \"key\": {\n            \"type\": \"string\",\n            \"required\": true\n          },\n          \"category\": {\n            \"type\": \"string\",\n            \"required\": true\n          },\n          \"severity\": {\n            \"type\": \"string\",\n            \"required\": true\n          },\n          \"explanation\": {\n            \"type\": \"string\",\n            \"required\": true\n          },\n          \"suggestion\": {\n            \"type\": \"string\",\n            \"required\": true\n          }\n        },\n        \"additionalProperties\": true\n      }\n    }\n  }\n}",
        "prompts": [
          {
            "id": "a6b0115c-9380-492b-95af-0802d68d418a",
            "role": "system",
            "content": "@prompts/translation-review_instructor-llmnode-512_system_0.md"
          },
          {
            "id": "c766d419-65b2-4aef-b9b0-7b73db057096",
            "role": "user",
            "content": "@prompts/translation-review_instructor-llmnode-512_user_1.md"
          }
        ],
        "memories": "[]",
        "messages": "[]",
        "nodeName": "Review Translations",
        "attachments": "",
        "generativeModelName": "@model-configs/translation-review_instructor-llmnode-512_generative-model-name.ts"
      }
    }
  },
  {
    "id": "responseNode_triggerNode_1",
    "type": "responseNode",
    "position": {
      "x": 0,
      "y": 260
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
        "outputMapping": "{\n  \"summary\": \"{{InstructorLLMNode_512.output.summary}}\",\n  \"issues\": \"{{InstructorLLMNode_512.output.issues}}\"\n}"
      }
    }
  }
];

export const edges = [
  {
    "id": "triggerNode_1-InstructorLLMNode_512",
    "source": "triggerNode_1",
    "target": "InstructorLLMNode_512",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "defaultEdge"
  },
  {
    "id": "InstructorLLMNode_512-responseNode_triggerNode_1",
    "source": "InstructorLLMNode_512",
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
