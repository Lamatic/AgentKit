// Display helpers for the failure cards: what went wrong in plain words, where to fix it in Studio,
// and what to type. They only reshape what the audit and check already return; the Fix text itself
// is always shown verbatim next to them.
import type { Finding } from "./types"
import type { TestLine } from "./format"

/** One plain line per rule, shown above the rule's own title. */
const PLAIN: Record<string, string> = {
  "FD-REF-1": "Sends the variable's name as text, not its value.",
  "FD-REF-2": "Points at a step that isn't in the flow, so it comes out empty.",
  "FD-REF-3": "Looks like a mistyped variable reference.",
  "FD-FILE-1": "Uses a file that isn't in the export.",
  "FD-BR-1": "The branch has connections but no rules, so no path runs.",
  "FD-EDGE-1": "A connection points at a step that doesn't exist.",
  "FD-EDGE-2": "Nothing leads to this step, so it never runs.",
  "FD-CRED-1": "Still uses a placeholder credential.",
  "FD-MODEL-1": "Uses a model the provider has retired.",
}
export const plainWhat = (f: Finding): string => PLAIN[f.rule] ?? f.title

const FIELD: Record<string, string> = {
  outputMapping: "Output mapping", credentials: "Credentials", prompts: "Prompts", model_name: "Model",
  code: "Code", branches: "Branches", generativeModelName: "Model",
}
const FILE_KIND: Record<string, string> = { prompts: "Prompt file", scripts: "Script file", "model-configs": "Model config", constitutions: "Constitution" }
const RULE_FIELD: Record<string, string> = { "FD-BR-1": "Branches", "FD-EDGE-2": "Connections", "FD-EDGE-1": "Connections" }

export interface Where { step: string; field?: string; id?: string }

/** "API Response (responseNode_triggerNode_1) → outputMapping" → API Response step · Output mapping. */
export function wherePlain(f: Finding): Where {
  const w = f.where.trim()
  const file = w.match(/^@([\w-]+)\/(\S+?\.(?:md|ts|js|json))(?:\.(.+))?$/)
  if (file) {
    const tail = file[3]?.split(".").pop()?.replace(/\[\d+\]$/, "")
    return { step: `${FILE_KIND[file[1]] ?? "File"} ${file[2]}`, field: tail ? FIELD[tail] ?? tail : undefined }
  }
  if (w === "flow file") return { step: "Flow file" }
  const node = w.match(/^(.+?) \(([^)]+)\)\s*(?:→\s*|\.)?(.*)$/)
  if (node) {
    const raw = node[3].split(".").pop() || ""
    return { step: `${node[1]} step`, id: node[2], field: raw ? FIELD[raw] ?? raw : RULE_FIELD[f.rule] }
  }
  return { step: w }
}
export const whereText = (w: Where): string => (w.field ? `${w.step} → ${w.field}` : w.step)

/** `workflow.codeNode_1.output.x` → `{{codeNode_1.output.x}}`, or null when it isn't a variable path. */
export function toBraces(literal: string): string | null {
  const m = literal.trim().match(/^workflow\.([A-Za-z_]\w*\.output[\w.[\]]*)$/)
  return m ? `{{${m[1]}}}` : null
}

export interface TypeThis { to: string; from?: string }

/** The exact text to put in, when the Fix is a replacement (FD-REF-1, or FD-REF-2 with a suggestion). */
export function typeThis(f: Finding): TypeThis | null {
  const use = f.fix.match(/^Use (\{\{[^}]+\}\})/)
  if (use) return { to: use[1], from: f.found.match(/workflow\.[\w.[\]]+/)?.[0] }
  const mean = f.fix.match(/Did you mean "([^"]+)"/)
  const ref = f.found.match(/\{\{\s*(\w+)(\.[^}]*)\}\}/)
  if (mean && ref) return { to: `{{${mean[1]}${ref[2]}}}`, from: ref[0] }
  return null
}

/** The leak fix the check flow returns for FD-RUN-1 (scripts/flow-doctor-check …). */
export const RUN1_FIX = "Map this field with double braces around the step's output in the response step."

export interface LineFix { where: Where; type?: TypeThis; fix: string; cause?: Finding }

/** What to do about a failed answer: the wiring problem that causes it when the upload shows one. */
export function lineFix(l: TestLine, findings: Finding[]): LineFix | null {
  if (l.pass) return null
  const mapping = findings.filter((f) => /outputMapping/.test(f.where))
  if (l.returned !== undefined) {
    const cause = mapping.find((f) => f.found.includes(l.returned as string))
    if (cause) return { where: { ...wherePlain(cause), field: `Output mapping → ${l.path}` }, type: typeThis(cause) ?? undefined, fix: cause.fix, cause }
    const step = mapping[0] ? wherePlain(mapping[0]).step : "Response step"
    const to = toBraces(l.returned)
    return { where: { step, field: `Output mapping → ${l.path}` }, type: to ? { to, from: l.returned } : undefined, fix: RUN1_FIX }
  }
  return { where: { step: "The step that sets", field: l.path }, fix: "Check what the flow returns here, or change the expected value." }
}

/** A warning with no failed answer behind it is something to check; anything else failed. */
export function whatLabel(item: { warn: boolean; answers: unknown[] }): string {
  return item.warn && item.answers.length === 0 ? "What to check" : "What failed"
}
