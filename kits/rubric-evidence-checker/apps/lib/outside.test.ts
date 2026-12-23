import { test } from "node:test";
import assert from "node:assert/strict";
import { isOutside } from "./outside.ts";

test("points that no draft can show are recognised", () => {
  for (const c of ["Submitted on time", "The essay is handed in before the deadline.", "Late submission", "Timely submission", "Punctuality", "Meets the deadline", "Class participation", "Eye contact: looks at the audience", "Attendance (all sessions)"]) {
    assert.equal(isOutside(c), true, c);
  }
});

test("a criterion that asks for more than that is still checked", () => {
  for (const c of ["Explains why projects are submitted late", "Submitted on time and uses three sources", "Discusses eye contact in job interviews", "Body language in Hamlet", "Compares attendance before and after", "Describes how the team met the deadline", "Conclusion", "Delivery",
    "Attendance: analyses school attendance data with one chart", "Participation: explains how community participation improves health",
    "Eye contact: explains its role in job interviews", "Submitted on time (and includes five references)",
    "Timeliness: uses recent sources from the last five years"]) {
    assert.equal(isOutside(c), false, c);
  }
});
