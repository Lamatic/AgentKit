"use server";

import { getFlow } from "../lib/lamatic-client";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export async function investigate(question: string, current: string, previous: string) {
  if (!question.trim() || question.length > 300) return "Type a question of up to 300 characters.";
  if (!MONTH.test(current) || !MONTH.test(previous)) return "Pick both months.";

  try {
    const { client, flowId } = getFlow();
    const res = await client.executeFlow(flowId, {
      question,
      current_month: current,
      previous_month: previous,
    });
    if (res.result?.answer) return String(res.result.answer);
    console.error(res);
  } catch (error) {
    console.error(error);
  }
  return "No answer came back. Check the terminal for details.";
}
