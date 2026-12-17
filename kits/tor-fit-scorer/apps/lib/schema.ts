import { z } from "zod";

/** Shape of `report` returned by the flow's "Compute Verdict" code node. */
export const criterionSchema = z.object({
  id: z.string(),
  criterion: z.string(),
  weight: z.number(),
  weight_stated: z.boolean(),
  what_evaluators_look_for: z.string().default(""),
  model_score: z.number(),
  score: z.number(),
  weighted_points: z.number(),
  rationale: z.string().default(""),
  evidence: z.array(z.string()).default([]),
  gaps: z.array(z.string()).default([]),
  flags: z.array(z.string()).default([]),
});

export const mandatorySchema = z.object({
  id: z.string(),
  requirement: z.string(),
  status: z.enum(["met", "not_met", "unclear"]),
  evidence: z.array(z.string()).default([]),
  note: z.string().default(""),
  flags: z.array(z.string()).default([]),
});

export const reportSchema = z.object({
  assignment: z.object({
    title: z.string().default(""),
    contracting_entity: z.string().default(""),
    funding_source: z.string().default(""),
    selection_method: z.string().default(""),
    submission_deadline: z.string().default(""),
  }),
  verdict: z.enum(["go", "go-with-fixes", "no-go"]),
  verdict_reason: z.string(),
  weighted_score: z.number(),
  weights_stated_in_tor: z.boolean(),
  mandatory_extraction: z.enum(["complete", "none_found", "possibly_incomplete"]).default("complete"),
  excluded: z
    .array(z.object({ id: z.string(), kind: z.enum(["criterion", "mandatory", "tor_sentence"]), text: z.string() }))
    .default([]),
  criteria: z.array(criterionSchema),
  mandatory: z.array(mandatorySchema),
  submission_checklist: z.array(z.string()).default([]),
  suggested_improvements: z.array(z.string()).default([]),
  integrity: z.object({
    quotes_checked: z.number(),
    quotes_verified: z.number(),
    quotes_removed: z.number(),
  }),
});

export type Report = z.infer<typeof reportSchema>;
export type Criterion = z.infer<typeof criterionSchema>;
export type MandatoryCheck = z.infer<typeof mandatorySchema>;

export type ScoreResult =
  | { success: true; report: Report; coverLetter: string; letterMissing: boolean }
  | { success: false; error: string };

export const MAX_INPUT_CHARS = 60_000;
