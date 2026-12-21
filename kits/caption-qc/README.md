# Caption QC

An editor reviewing an auto-captioned tutorial can miss a line that is legible in the transcript but flashes by during playback. Paste a plain-text SRT track to get an audit and an edit list keyed to the original block numbers.

## Run in Lamatic Studio

Configure the flow in `flows/caption-qc.ts` with a realtime API trigger accepting a string named `srt`, the included audit code node, the editor LLM node and the API response. Select a text model and its credential in Studio. Test with the example below, then deploy. The response returns `audit` (measurements) and `review` (editorial suggestions).

```srt
1
00:00:00,000 --> 00:00:02,000
Open the menu.

2
00:00:01,750 --> 00:00:02,750
Choose the blue folder from the list.
```

Block 2 overlaps block 1 by 250 ms. Its 37 characters exceed the 20-character budget for one second. Moving its start to 00:00:02,000 and its end to 00:00:04,000 clears both findings. Check against playback before applying either change.

## Audit rules

Accepts one track up to 40,000 UTF-16 code units. Each block needs a numeric cue identifier and positive duration, using HH:MM:SS,mmm timestamps. Findings use physical block numbers even when cue identifiers repeat. The audit reports one overlapping partner per affected cue. Adjacent boundaries are valid. Reading speed uses Unicode code points including spaces, joins lines with a space and ignores simple bold, italic and underline tags. The 20 characters/second threshold is an editorial preset. Language, audience and simultaneous speakers may justify exceptions.

Run the local checks with Node 22.18 or newer from this directory using `node --test tests/audit.test.mjs`.
