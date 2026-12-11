export type Obligation = "mandatory" | "desirable" | "informational";
export type Status = "met" | "partial" | "conflict" | "missing" | "verify";
export type Category =
  | "technical"
  | "security"
  | "legal"
  | "commercial"
  | "delivery"
  | "staffing"
  | "support"
  | "submission";

export interface SourceSpan {
  quote: string;
  start: number;
  end: number;
}

export interface Requirement {
  id: string;
  clause_ref: string | null;
  requirement: string;
  obligation: Obligation;
  obligation_corrected: boolean;
  category: Category;
  source: SourceSpan;
}

export interface RejectedRequirement {
  requirement: string;
  source_quote: string;
  reason: string;
}

export interface ExtractStats {
  extracted: number;
  traced: number;
  rejected: number;
  obligations_corrected: number;
  mandatory: number;
  desirable: number;
  informational: number;
}

export interface ExtractResult {
  requirements: Requirement[];
  rejected: RejectedRequirement[];
  stats: ExtractStats;
  chunks: number;
}

export interface Evidence extends SourceSpan {
  relevance: number;
}

export interface Assessment {
  id: string;
  status: Status;
  claimed_status: Status;
  evidence: Evidence[];
  rejected_evidence: { quote: string; reason: string }[];
  reasoning: string;
  gap: string;
  flags: string[];
}

export interface LockStats {
  quotes_claimed: number;
  quotes_verified: number;
  quotes_rejected: number;
  verdicts_downgraded: number;
  not_assessed: number;
}

export interface TraceResult {
  matrix: Assessment[];
  lock: LockStats;
  batches: number;
}

export interface Fix {
  id: string;
  fix_text: string;
  placement: string;
  owner: string;
  effort: "quick" | "moderate" | "significant";
  guard_flagged: string[];
  signoff_required?: boolean;
  placeholders: number;
}

export interface RemediationSummary {
  headline: string;
  top_risks: string[];
  win_themes: string[];
}

export interface RemediationResult {
  fixes: Fix[];
  summary: RemediationSummary;
  guard: { fixes_checked: number; specifics_flagged: number };
  skipped: number;
}

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };
