"use server";

import { getFlow } from "../lib/lamatic-client";
import { allowRequest, checkInput, fixSeparators, unverifiedNumbers } from "../lib/analysis.mjs";
import samples from "../data/samples.json";

export type Row = { label: string; before: number; after: number; change: number };
export type Report = {
  answer: string;
  evidence: Row[];
  trend: { month: string; revenue: number | string }[];
  unverified: string[];
  sample: boolean;
};

const list = (value: unknown) => {
  const parsed = typeof value === "string" ? JSON.parse(value) : value;
  return Array.isArray(parsed) ? parsed : [];
};

export async function investigate(question: string, current: string, previous: string): Promise<Report | string> {
  const problem = checkInput(question, current, previous);
  if (problem) return problem;

  const sample = !process.env.LAMATIC_API_KEY;
  try {
    let result: any;
    if (sample) {
      result = (samples as Record<string, unknown>)[`${current}|${previous}`];
      if (!result) return "Sample mode only has March vs February and June vs May 2026.";
    } else {
      // Live queries use your credentials, so a public deployment must opt in.
      if (process.env.NODE_ENV === "production" && process.env.ALLOW_PUBLIC_LIVE !== "true") {
        return "Live mode is off in production. Add authentication, then set ALLOW_PUBLIC_LIVE=true.";
      }
      if (!allowRequest()) return "Too many requests. Wait a minute and try again.";
      const { client, flowId } = getFlow();
      const res = await client.executeFlow(flowId, { question, current_month: current, previous_month: previous });
      if (res.status === "error") {
        console.error("Lamatic error:", res.message);
        return "Lamatic returned an error. Check the terminal for details.";
      }
      result = res.result;
    }
    if (result?.answer) {
      const evidence: Row[] = list(result.evidence);
      // Models sometimes write 2.017.000; show it as 2,017,000.
      const answer = fixSeparators(String(result.answer)).replace(/percentOfDrop/g, "share of the drop");
      return { answer, evidence, trend: list(result.trend), unverified: unverifiedNumbers(answer, evidence), sample };
    }
  } catch (error) {
    console.error(error);
  }
  return "No answer came back. Check the terminal for details.";
}
