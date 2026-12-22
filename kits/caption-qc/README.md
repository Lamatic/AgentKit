# Caption QC

An editor reviewing an auto-captioned tutorial can miss a line that reads fine in the transcript but flashes by during playback. Caption QC takes a plain-text SubRip (`.srt`) track and returns two things: a deterministic audit of timing and reading speed, and editorial suggestions that cite the original block numbers. The editor keeps control of the subtitle file. Nothing is rewritten automatically.

## How it works

```
API Request (srt) → Code (audit) → API (AI Pipe chat completion) → API Response
```

1. **API Request** accepts one string field, `srt`.
2. **Code** (`scripts/caption-qc_code-node-559_code.ts`) parses the track and measures malformed cues, empty text, overlapping cues and text above 20 characters per second. The model never computes these numbers.
3. **API** sends the audit to an OpenAI-compatible chat completions endpoint on [AI Pipe](https://aipipe.org/). The system message tells the model to treat dialogue as quoted data, cite every affected block, explain timing collisions first, and suggest shorter wording only in the original language when the meaning is preserved and the measured budget is met.
4. **API Response** returns `audit` (the Code output) and `review` (`choices[0].message.content` from the API node).

## Setup in Lamatic Studio

1. Import this template.
2. Create a project secret named `AIPIPE_TOKEN` holding your AI Pipe token (Project → Secrets). The API node sends it as `Authorization: Bearer {{secrets.project.AIPIPE_TOKEN}}`. Never paste the token into the flow, the README or a commit.
3. Optional: change `model` in the API node body. The exported flow uses `openrouter/free`, which lets OpenRouter pick a free model, so the wording of `review` differs between runs. Pin a specific model (for example `openai/gpt-4.1-nano`) for consistent output if your AI Pipe account has credit for it. Any OpenRouter model that returns `choices[0].message.content` works without changing the response mapping.
4. Deploy. Project secret changes take effect only after a deployment.

## Example

Input (`srt`):

```srt
1
00:00:00,000 --> 00:00:02,000
Open the menu.

2
00:00:01,750 --> 00:00:02,750
Choose the blue folder from the list.
```

GraphQL request through the deployed API (API Playground or `executeWorkflow`):

```graphql
query ExecuteWorkflow($workflowId: String!, $srt: String) {
  executeWorkflow(workflowId: $workflowId, payload: { srt: $srt }) {
    status
    result
  }
}
```

Response observed from the deployed flow (`review` is model output and will vary):

```json
{
  "data": {
    "executeWorkflow": {
      "status": "success",
      "result": {
        "audit": {
          "status": "review",
          "blocks": 2,
          "findings": [
            { "block": 2, "cue": "2", "issue": "fast_reading", "text": "Choose the blue folder from the list.", "characters": 37, "durationMs": 1000, "budget": 20 },
            { "block": 2, "cue": "2", "issue": "overlap", "withBlock": 1, "overlapMs": 250 }
          ]
        },
        "review": "Timing collision: block 1 and block 2 overlap 250 ms.\n\nAffected blocks: 1, 2.\n\nOriginal quoted text (block 2): \"Choose the blue folder from the list.\"\n\nShorter wording that preserves meaning and fits the 20-character budget: \"Pick blue folder.\" (17 characters)",
        "requestId": "…"
      }
    }
  }
}
```

After retiming block 2 to `00:00:02,000 --> 00:00:04,000` with the same text, the audit returns `{ "status": "clear", "blocks": 2, "findings": [] }` and the review reports that no changes are needed. A reversed interval such as `00:00:09,000 --> 00:00:08,000` is reported as `invalid_cue` for that block. Always check suggestions against playback before applying them.

## Audit rules

- Accepts one track of 1 to 40,000 UTF-16 code units. Anything else returns `status: "invalid_input"` with a message.
- Each block needs a numeric cue identifier and a positive duration, using `HH:MM:SS,mmm` timestamps. Otherwise the block is reported as `invalid_cue`.
- Findings use physical block numbers (position in the file), even when cue identifiers repeat or blocks are out of chronological order.
- Overlaps are reported once per affected cue, against the latest-ending earlier cue. Adjacent boundaries (one cue ends exactly when the next starts) are valid.
- Reading speed counts Unicode code points including spaces, joins lines with a space and ignores simple `<i>`, `<b>` and `<u>` tags. The 20 characters/second threshold is an editorial preset. Language, audience and simultaneous speakers may justify exceptions.
- `status` is `review` when there is at least one finding, otherwise `clear`.

## Local checks

From the repository root, with Node 22.18 or newer:

```sh
node --test kits/caption-qc/tests/audit.test.mjs
```

The tests run the exact audit script with the Studio placeholder replaced, and check the flow's references, edges, secret reference and response mapping. They do not call AI Pipe or Lamatic.
