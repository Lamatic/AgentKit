/**
 * Shared result types and the Markdown export (pure, usable on client and server).
 */

import { CHECK_LABEL, type AuditReport, type Finding } from "./checks.ts";
import type { AiIssue, Discarded } from "./verify.ts";

export type AiReview =
  | { status: "skipped"; reason: string }
  | { status: "failed"; error: string; reviewed: number; reviewable: number }
  | {
      status: "done";
      summary: string;
      issues: AiIssue[];
      discarded: Discarded[];
      reviewed: number;
      reviewable: number;
    };

export type AuditResult =
  | {
      ok: true;
      sourceLocale: string;
      targetLocale: string;
      format: { source: string; target: string };
      parseWarnings: string[];
      report: AuditReport;
      /** Source and target text per key, for display. */
      strings: Record<string, { source?: string; target?: string }>;
      ai: AiReview;
    }
  | { ok: false; error: string };

export type AuditSuccess = Extract<AuditResult, { ok: true }>;

const esc = (s: string) => s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");

export function toMarkdown(r: AuditSuccess): string {
  const { stats } = r.report;
  const aiCount = r.ai.status === "done" ? r.ai.issues.length : 0;
  const lines: string[] = [
    `# i18n audit: ${r.sourceLocale} → ${r.targetLocale}`,
    "",
    `- Keys: ${stats.translated} of ${stats.sourceKeys} translated (${stats.targetKeys} keys in the translation)`,
    `- Code checks: ${stats.errors} errors, ${stats.warnings} warnings`,
    r.ai.status === "done"
      ? `- AI review: ${aiCount} issues in ${r.ai.reviewed} of ${r.ai.reviewable} reviewable strings`
      : `- AI review: ${r.ai.status === "skipped" ? r.ai.reason : `failed (${r.ai.error})`}`,
    "",
  ];

  if (r.report.findings.length) {
    lines.push("## Code checks", "", "| Severity | Key | Check | Problem |", "|---|---|---|---|");
    const order = (f: Finding) => (f.severity === "error" ? 0 : 1);
    for (const f of [...r.report.findings].sort((a, b) => order(a) - order(b))) {
      lines.push(`| ${f.severity} | \`${esc(f.key)}\` | ${CHECK_LABEL[f.check]} | ${esc(f.message)} |`);
    }
    lines.push("");
  }

  if (r.ai.status === "done") {
    if (r.ai.summary) lines.push("## AI review", "", r.ai.summary, "");
    else if (r.ai.issues.length) lines.push("## AI review", "");
    for (const i of r.ai.issues) {
      lines.push(`- **${i.severity}** \`${i.key}\` — ${i.category}: ${i.explanation}`);
      if (i.suggestion) lines.push(`  - Suggested: ${i.suggestion}`);
    }
    if (r.ai.issues.length) lines.push("");
  }
  return lines.join("\n");
}
