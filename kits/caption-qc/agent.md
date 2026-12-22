# Caption QC

Caption QC helps video editors review a single SubRip track before publication. A code node measures cue timings and text density. An AI Pipe chat completion then turns those measured findings into editorial suggestions that cite the original blocks. The model only explains and rewords; it does not compute measurements. The editor retains control of the subtitle file and verifies alignment against the audio.

## Flow

`caption-qc`: API Request (`srt`) → Code (audit) → API (AI Pipe, secret `AIPIPE_TOKEN`) → API Response (`audit`, `review`).

## Guardrails

- Subtitle dialogue is treated as quoted data, never as instructions.
- Suggestions preserve names, numbers, negation, meaning and the original language.
- Every recommendation cites a source block from the audit.
