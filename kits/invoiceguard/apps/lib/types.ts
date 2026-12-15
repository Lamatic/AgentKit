export type Verdict = "HOLD" | "REVIEW" | "APPROVE";

export interface Finding {
  severity: "hold" | "review" | "info";
  code: string;
  line: number | string | null;
  message: string;
}

export interface AuditLine {
  line: number;
  description: string;
  hsn: string | null;
  invoice_qty: number | null;
  po_qty: number | null;
  received_qty: number | null;
  invoice_rate: number | null;
  po_rate: number | null;
  status: string;
  overbilled_by?: number;
}

export interface Audit {
  verdict: Verdict;
  summary: { holds: number; reviews: number; lines_checked: number; unverified_values: number };
  money: {
    invoice_total?: number | null;
    computed_total?: number;
    taxable?: number;
    cgst?: number;
    sgst?: number;
    igst?: number;
    overbilled_taxable?: number;
    not_on_po_taxable?: number;
    amount_to_hold?: number;
  };
  gst: {
    seller?: { ok: boolean; value?: string; stateName?: string; reason?: string };
    buyer?: { ok: boolean; value?: string; stateName?: string; reason?: string };
    supply?: string;
  };
  lines: AuditLine[];
  findings: Finding[];
}

export interface Explanation {
  headline: string;
  explanation: string[];
  vendor_email: { subject: string; body: string };
  next_steps: string[];
}

export interface AuditResult {
  audit: Audit;
  explanation: Explanation | null;
  demo: boolean;
}

export interface AuditInput {
  po_text: string;
  invoice_text: string;
  grn_text: string;
}
