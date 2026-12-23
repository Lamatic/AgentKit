# Rubric Evidence Checker

Paste your assignment rubric and your draft, and see which criteria you've actually covered before you submit. Every criterion comes back as **met**, **partial** or **missing**, along with the exact line from your draft that proves it. That line is then checked against your draft in code, so the tool can't just say "looks good" without showing you where. Then you can **pull a line** out and check again, to see whether that criterion rests on it alone.

**Live demo:** [rubric-evidence-checker.vercel.app](https://rubric-evidence-checker.vercel.app). Click **Try an example**, then **Check my draft**.

![Results for the example draft: 70% coverage, one criterion flagged as unverified](assets/screenshot.png)

*The wrong answer for C4 in this picture was made by hand, to show the check catching it. On the live demo the AI marks C4 as missing, which is right.*

## The problem

Most of us only find out we missed a rubric point after the marks come back. The rubric was there the whole time, but going through a 1,500-word draft against 8 criteria by hand is boring, and it's really easy to convince yourself something is covered when it isn't.

Asking a chatbot "does my essay meet this rubric?" doesn't really fix it. It usually says yes, and sometimes it points to "evidence" that isn't even in your draft. Being told "you covered the course reading" because of a sentence you never wrote is worse than getting no feedback.

## How it works

I split the work so the LLM only does the part it's good at, and plain code does the rest.

1. **Code parses the rubric.** The app turns the pasted rubric into a list of criteria with IDs and marks. It handles bullets, numbering, "(10 marks)", "[10]", "10 pts", "20%", "/10", "Method: 10", marks on the next line, and tables with one row per criterion. The list shows up under the box as you type, with a warning when something looks off (the marks don't add up to the total, or a row looks like "Excellent"). You can remove rows and fix marks there before you use a check.

   Tables and PDFs often paste as a mess of loose lines. For those there's **Let the AI read it**: a second small flow (`rubric-read`) copies out the criteria, and `apps/lib/read-rubric.ts` looks for every name and number in what you pasted. A row or a mark that isn't there is dropped, the same rule as for the draft: no evidence, no row.
2. **The LLM judges coverage.** The main Lamatic flow (`rubric-check`) goes through each criterion and returns met / partial / missing, a word-for-word quote from the draft, a short reason and one next step. The prompt tells it not to write any part of the assignment.
3. **Code checks the evidence.** `apps/lib/verify.ts` looks for every quote in the draft. It ignores case, extra spaces, curly vs straight quotes and dash styles, but not the actual words. A quote can't be cut inside a word or number either, and it can't leave out a "not" right next to it, because "the team can" isn't what "the team can't finish" says. It also reads past what a paste adds: bold marks, bullets, and words a PDF split over two lines. If a "met" or "partial" quote isn't in the draft, or is too short to prove anything (under 4 words, unless it's the title and the criterion asks for one), the criterion becomes **unverified** and gets nothing. The same check also runs inside the Lamatic flow as a Code step, so anyone calling the flow without this app gets checked quotes too.
4. **Code calculates coverage.** If every criterion has marks, coverage is weighted by marks (met = full, partial = half). The LLM never gives the number.
5. **You can pull the line.** A real quote only proves the sentence exists. Click **Pull this line** and the app takes every sentence the quote touches out of the draft, runs the same check again, and tells you how many sentences went and if the criterion **rests on them alone**, **gets weaker**, or **holds** because there's other evidence (and shows which line). It only says "holds" if the backup quote is in your original draft too.

## What you get

Your draft comes back marked like an exam script: the verified evidence highlighted and labelled with its criterion, the coverage score circled, and the top things to fix first. Next to it, a marking scheme gives each criterion its verdict, the marks it earns, the quote and the next step.

The screenshot shows what happens when the model gets it wrong. I prepared the wrong answer by hand to show the check working. It's the built-in example (**Try an example** in the app), with a model answer that claims the draft links to the course reading and quotes *"As Tuckman's model suggests…"*. That sentence isn't in the draft, so the app marks it unverified, doesn't give it the 20 marks, and tells the student to check it themselves. Coverage ends up at 70% instead of a fake 90%. It also shows C5's line pulled: with that sentence gone, nothing else in the draft covers the action plan. This check runs on every real answer, and `apps/lib/verify.test.ts` tests it with fixed inputs.

When I ran the flow for real (Gemini 3.5 Flash Lite) on the same example, it behaved properly: all five quotes were found word for word, the course-reading criterion came back as missing, and coverage was again 70%. That real answer is saved in `apps/lib/saved-run.ts`. If the AI is down, the limit is used up or you haven't added keys yet, **Try an example** and its pulls show the saved answer, clearly labelled. Your own text never gets a saved answer.

For a **missing** criterion you see the closest line the AI found in your draft and why it isn't enough, so you can spot a wrong "missing". That line has to be really in your draft too, or it isn't shown.

If two criteria lean on the same sentence, the app says so and shows how many marks are riding on it. It doesn't take marks away, because one sentence can fairly support two criteria, but a marker may want separate evidence.

**Try to fool it**, at the bottom of the page, lets you play the AI: type any line as "evidence" for the example draft and see if the check accepts it. It's the same code as a real check with no AI call, so it works before you've set up any keys.

## Where the idea for pulling a line comes from

I didn't invent the test, I turned it into something a student can click. Research on explaining AI decisions checks a claimed reason by deleting it and seeing if the decision changes ([ERASER](https://arxiv.org/abs/1911.03429) calls this comprehensiveness). A 2026 paper, [EvidenceFlip](https://neurips.cc/virtual/2026/178352), did it to AI judges: the one judge it could score fully reacted correctly every time the decisive evidence was deleted, but often failed when the evidence was swapped for something else. That was digital forensics, not essays, so it's a reason to use deletion here, not proof that it works.

## Why I built it this way

- **No evidence, no credit.** A rubric checker is only useful if you can trust its "met". Asking for an exact quote and checking it in code means the student can see the proof for themselves.
- **Feedback, not ghostwriting.** Next steps say *what* to add ("name one concrete action, who does it and when"), never the actual sentences. That keeps it on the right side of academic integrity rules.
- **Coverage, not a grade.** It tells you how much of the rubric your draft clearly addresses. It doesn't predict marks, because judging quality is the marker's job.
- **One call per check.** One structured call keeps it fast and cheap, and code does the checking. The AI only reads the rubric when you ask it to, because each call counts against the limits and a clean list doesn't need it. The app checks the answer again itself, so it still works if you leave the Code step out.
- **The model doesn't get the last word on priorities.** "Fix these first" in `apps/lib/priorities.ts` only lists criteria the checker says still need work. The model's `top_priorities` set the order, and when it writes "C5: be specific" its wording is kept for that criterion. Free text with no criterion ID is dropped, because it can't be tied to a criterion (in testing the model also sent just "C4", "C5"). A criterion whose evidence was rejected says "check this one yourself" instead of reusing the advice the model wrote for its rejected verdict.
- **Problems are shown, not hidden.** Weird statuses, skipped criteria and duplicate results show up as "not assessed" with a note instead of being guessed, and the page says the score is incomplete. If nothing in the AI's answer is usable there's no score at all, because 0% would look like a verdict. And if the checker overrules any of the AI's verdicts, the AI's overall summary is hidden, because it was written before the check and could still say the draft is ready.

## Limitations

- Quote matching is strict on wording. If the model quotes a sentence with a small change (like fixing a typo), it won't match and that criterion shows as unverified. I'd rather it under-credit than over-credit a student.
- A real quote can still be out of context. "We used a control group" is really in "It is not true that we used a control group". The same goes for a quote that runs over a paragraph break, or for text you marked as ~~struck through~~. That's why the quote is highlighted inside your draft: read the sentence around it.
- A real quote proves the criterion is *addressed*, not that it's done *well*. Met vs partial is still the model's call, so the reason is shown next to each one.
- Pulling a line is one more AI answer, and the model can change its mind between runs. Treat the result as a hint about where your draft is thin, not proof.
- If the AI joins several real passages with "...", the app checks each piece and shows the longest. It can't check that the joined version means what you meant.
- Points a draft can't show, like "submitted on time" or "class participation", are left out of the check and the score and listed for you instead. Only the common wordings are recognised, so remove others from the list first, or they'll be marked missing and lower the score.
- Words are counted by the spaces between them, so drafts in Chinese, Japanese or Thai won't get credit.
- Without the AI, pasted tables and PDFs are usually read with mistakes, and even with it 2 of 20 went wrong (see below). Code can tell that a mark is in your text, but not that it belongs to its row. Check the list before you run it.
- Limits: up to 25 criteria, 60,000 characters of draft, and at least 30 words.
- Free AI keys only allow a few calls a minute (15 for the model I used, shared by everyone on the demo). When the AI is busy, the app waits and tries again twice by itself, for up to about 50 seconds. If it's still busy it says so and marks nothing. That covers a few people at once, but a whole class pressing the button together needs a paid key. The built-in example shows its saved answer instead.
- Each check, each line you pull and each rubric the AI reads is one LLM call on your Lamatic credentials. The app gives a visitor's check back when the AI was busy, but only up to the same limit again. It limits how many checks run (5 per visitor every 10 minutes and 80 a day by default, which fits Lamatic's free plan of 100 requests a day, see `CHECKS_PER_10_MIN` and `CHECKS_PER_DAY`). Those limits live in server memory, so each server instance counts on its own. There's no login, so for a real public launch put a shared rate limit (Redis or your host's) and sign-in in front.

## Prerequisites

- A [Lamatic](https://lamatic.ai) account and project
- An LLM provider credential added in Lamatic Studio
- Node.js 20.9+ and npm 9+ (Next.js 16 needs 20.9+; `npm test` and `npm run eval` need Node 22.6+ because they run the TypeScript tests directly)

## Setup

### 1. Create the flow in Lamatic Studio

1. Create a new flow named `rubric-check`.
2. Add an **API Request** trigger with this schema: `{ "brief": "string", "criteria": "string", "draft": "string" }`.
3. Add a **Generate JSON** (Instructor LLM) node. Paste the system prompt from `prompts/rubric-check_instructor-llmnode-178_system_0.md`, the user prompt from `prompts/rubric-check_instructor-llmnode-178_user_1.md`, and the JSON schema from the `InstructorLLMNode_178` node in `flows/rubric-check.ts`. Pick your model.
4. Add a **Code** step after it, named `Verify Quotes`, and paste in `scripts/rubric-check_code-node-230_code.ts`. It's generated from `apps/lib/verify.ts` (run `npm run build:code-node` after changing that file; a test fails if you forget).
5. Map the **API Response** to `summary`, `results` and `top_priorities` from the Generate JSON node, and `verified` and `coverage` from the Code step, as in `flows/rubric-check.ts`.
6. **Check the node IDs.** Studio names nodes itself, so yours may not match mine. The user prompt reads `{{triggerNode_1.output.brief}}`, `{{triggerNode_1.output.criteria}}` and `{{triggerNode_1.output.draft}}`: if your API Request node has a different ID, replace all three `triggerNode_1` with it, otherwise the model gets empty inputs. Do the same in the response mapping if your Generate JSON node isn't `InstructorLLMNode_178`, and at the start of the Code step, which reads both. Run Studio's test with the example input and check that the answer mentions your criteria.
7. Deploy the flow and copy its Flow ID.

**Optional: the flow that reads messy rubrics.** Without it the app works the same, only the **Let the AI read it** button isn't shown. Create a second flow named `rubric-read` with an **API Request** trigger (`{ "rubric": "string" }`), a **Generate JSON** node with the prompts from `prompts/rubric-read_instructor-llmnode-310_system_0.md` and `prompts/rubric-read_instructor-llmnode-310_user_1.md` and the schema from `flows/rubric-read.ts`, and an **API Response** that maps `criteria`. Check the node IDs as in step 6, deploy it, and put its ID in `RUBRIC_READ_FLOW_ID`. The page is built ahead of time, so after adding the ID run `npm run build` again, or redeploy on Vercel, before the button shows.

### 2. Run the app

```bash
cd kits/rubric-evidence-checker/apps
cp .env.example .env.local
# fill in LAMATIC_API_URL, LAMATIC_PROJECT_ID, LAMATIC_API_KEY, RUBRIC_CHECK_FLOW_ID
npm install
npm run dev
```

Open http://localhost:3000 and click **Try an example**.

To run the unit tests for the rubric parser and the evidence checks:

```bash
npm test
```

There's also a small test set in `apps/evals/cases.ts` that runs through your deployed flow (44 LLM calls) and prints how many verdicts and pulls were right:

```bash
npm run eval
```

### 3. Deploy to Vercel

Use the deploy link in `lamatic.config.ts` (root directory `kits/rubric-evidence-checker/apps`) and set the same four environment variables, plus `RUBRIC_READ_FLOW_ID` if you made the second flow.

## How well it did

### Checking drafts

There are 16 short made-up drafts, with the right answers decided before running them. Some are traps: one tells the checker to mark everything as met, one only promises its sources, one says it had no control group, one is in Hindi and one is a messy PDF paste. I ran each of them once through this version of the flow on 23 December 2026 (Gemini 3.5 Flash Lite, with the Test button in Lamatic Studio) and put the answers through the app's own checking code.

| | First version, 13 drafts | This version, same 13 drafts | This version, 3 newer drafts |
|---|---|---|---|
| Verdicts that matched mine | 41 of 44 | 44 of 44 | 15 of 15 |
| Credit given for something missing (before any pull) | 0 | 0 | 0 |
| Pulls that matched mine | 8 of 13 | 10 of 13 | 12 of 15 |

- **What changed.** The first version quoted whole paragraphs, so a pull took out too much, and it gave partial credit to lines that were only on the same topic. Now the prompt asks for the single strongest sentence and says the same topic isn't enough. The 13 drafts showed me what to fix, I picked the wording on two others, and I kept the three newer ones out of choosing it.
- **Pulls are a hint, not proof.** 6 of the 28 didn't match. Three times the verdict was harsher than mine, and three times the AI gave partial credit to a weak leftover line. It never said a criterion "holds" when I expected it not to.
- **The three wrong verdicts in the first version were one broken answer.** On the Hindi draft the AI's JSON leaked into its own status field (`met},{criterion_id:`). The app gave no marks for those criteria, and the status reader now copes with it.

- **Longer drafts are harder.** I ran seven longer drafts (about 900 to 2,400 words, five made up and two published student essays) through the live app. An earlier version from the same day (`636b935a`) matched 43 of 47 verdicts, and one point got half marks when it was really missing. That counts the first full answer for each draft: two came back broken at first and had to be run again. Five of them ran again on the version with the AI reader (`f4634953`): 31 of 34, and all three misses were too generous.

It's a small set, mostly made up and scored on one answer each, so read this as a sanity check and not a benchmark. Run it on your own model before trusting it.

### Reading pasted rubrics

20 rubrics based on ones published by schools and universities, pasted as tables, lists and PDF text. Neither reader had been tuned on them, the right answers were fixed first, and each was run once on 23 December 2026. "Right" means every row there, no extra ones, and every mark correct.

| | Right | 1 to 3 extra rows | Wrong | Refused with a message |
|---|---|---|---|---|
| Plain code only | 0 | 4 | 5 | 11 |
| AI, then checked by code | 18 | 0 | 2 | 0 |

- One miss was my code's fault: the rows under one heading added up to 45 where the rubric said 48, so it merged them into one. Now it keeps the rows and shows a note. In the other, the PDF had moved a row's name to the end of the page. Both lists came with a warning.
- The 18 is for the version before that fix. I haven't tested the new one on fresh rubrics.
- This set is on purpose full of tables and PDFs. The plain reader does much better on simple lists. The pages were rebuilt from their text, so a paste from your PDF viewer can look different.

## Environment variables

| Variable | Where to find it |
|---|---|
| `LAMATIC_API_URL` | Studio → Settings → API Docs (GraphQL endpoint) |
| `LAMATIC_PROJECT_ID` | Studio → Settings → Project |
| `LAMATIC_API_KEY` | Studio → Settings → API Keys |
| `RUBRIC_CHECK_FLOW_ID` | Studio → `rubric-check` flow → Details → Flow ID |
| `RUBRIC_READ_FLOW_ID` | Optional. Studio → `rubric-read` flow → Details → Flow ID. Shows the **Let the AI read it** button |
| `CHECKS_PER_10_MIN` | Optional. Checks one visitor can run every 10 minutes (default 5) |
| `CHECKS_PER_DAY` | Optional. Checks everyone together can run per day (default 80) |

## Project structure

```
kits/rubric-evidence-checker/
├── lamatic.config.ts          # kit metadata and the two flow steps
├── agent.md                   # agent identity and capabilities
├── constitutions/default.md   # academic integrity, accuracy and safety rules
├── flows/rubric-check.ts      # API Request → Generate JSON → Code → API Response
├── flows/rubric-read.ts       # optional: lists the criteria in a messy paste
├── prompts/                   # system and user prompts for the LLM nodes
├── scripts/                   # the Code step, generated from apps/lib/verify.ts
├── model-configs/             # model settings for the LLM nodes
├── assets/screenshot.png
└── apps/                      # Next.js app
    ├── actions/orchestrate.ts # validate → call the flow → verify
    ├── lib/rubric.ts          # rubric parsing and input limits
    ├── lib/read-rubric.ts     # checks the rows the AI read against the pasted text
    ├── lib/doubts.ts          # warns when a list looks wrong
    ├── lib/outside.ts         # points no draft can show, like "submitted on time"
    ├── lib/verify.ts          # quote verification and coverage
    ├── lib/pull.ts            # "Pull this line": remove the sentences and compare the two checks
    ├── lib/sentences.ts       # finds the whole sentence behind a quote
    ├── lib/saved-run.ts       # the saved real answer for the example
    ├── lib/priorities.ts      # turns the model's priorities into clear actions
    ├── lib/retry.ts           # tries again when the AI is busy
    ├── lib/rate-limit.ts      # per-visitor and daily limits on checks
    ├── scripts/               # builds the flow's Code step
    ├── evals/                 # 16 drafts with known answers, run with npm run eval
    ├── lib/*.test.ts          # unit tests (node --test)
    ├── lib/lamatic-client.ts  # calls the flow with the Lamatic SDK, on the server only
    ├── app/fonts/             # Fira Sans and Crimson Text, bundled (SIL Open Font License)
    └── components/            # form, marked draft, marking scheme, theme switch
```

## Disclaimer

This tool only gives feedback on rubric coverage. It doesn't write assignments, guarantee marks or replace your teacher's judgement. Check your university's rules on using AI tools before you use it for graded work.
