// Step 3: compare the AI's decisions and explain the result. No AI is used here.
const plan = {{codeNode_101.output}};
const loop = {{forLoopEndNode_202.output.loopOutput}};

// Reads {"decision": "approve", "reason": "..."}, even with code marks around it.
function readAnswer(item) {
  try {
    const node = Object.values(item)[0];
    const text = String(node.output.generatedResponse);
    const answer = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    const decision = String(answer.decision).trim().toLowerCase();
    if (decision !== "approve" && decision !== "reject") return null;
    return { decision: decision, reason: String(answer.reason || "") };
  } catch (e) {
    return null;
  }
}

function ask(gap) {
  if (gap.type === "missing") return "Proof of " + gap.name;
  return "Which " + gap.name + " is right: " +
    gap.stated.map(function (s) { return s.value + " (" + s.source + ")"; }).join(" or ") + "?";
}

function names(list) { return list.map(function (g) { return g.name; }).join(" and "); }
function describe(list) {
  return list.map(function (g) { return g.name + " (" + g.type + ")"; }).join(" and ");
}

const gaps = plan.gaps;
const items = Array.isArray(loop) ? loop : [];
const answers = plan.questions.map(function (q, i) { return readAnswer(items[i]); });

const tried = plan.copies.map(function (values, c) {
  // With no gaps, the original file (copy -1) is the same question, so its answer counts too.
  const mine = answers.filter(function (a, i) { return plan.questions[i].copy === c || gaps.length === 0; });
  const good = mine.filter(Boolean);
  const shown = {};
  gaps.forEach(function (g) { shown[g.name] = values[g.key]; });
  return {
    values: shown,
    decisions: mine.map(function (a) { return a ? a.decision : "no usable answer"; }),
    reason: good.length ? good[0].reason : ""
  };
});
const incomplete = tried.some(function (t) { return t.decisions.includes("no usable answer"); });
const mixed = tried.some(function (t) { return new Set(t.decisions).size > 1; });
const first = tried.map(function (t) { return t.decisions[0]; });

// A detail matters if changing it alone changes the decision.
const matters = gaps.filter(function (g) {
  return plan.copies.some(function (a, i) {
    return plan.copies.some(function (b, j) {
      return first[i] !== first[j] && gaps.every(function (o) { return o.key === g.key || a[o.key] === b[o.key]; });
    });
  });
});

let result, why, askFor = [];
if (plan.questions.length === 0) {
  result = "TOO MUCH MISSING";
  why = gaps.length + " details are missing or conflicting: " + describe(gaps) + ". The AI was not asked.";
  askFor = gaps.map(ask);
} else if (incomplete || mixed) {
  result = "UNSTABLE";
  why = incomplete
    ? "The AI did not give a usable answer every time, so the check is not complete."
    : "The AI changed its decision on the very same file, so its answer cannot be relied on.";
  askFor = ["A person should read the whole file"].concat(gaps.map(ask));
} else if (gaps.length === 0) {
  result = "NO GAPS";
  why = "Nothing is missing or conflicting, and the AI gave the same decision every time.";
} else if (matters.length === 0) {
  result = "GAP DOES NOT MATTER";
  why = "There is a gap in " + describe(gaps) + ", but every value tried gave the same decision.";
} else {
  result = "GAP MATTERS";
  why = "There is a gap in " + describe(matters) + ", and it changes the decision.";
  askFor = matters.map(ask);
}

const aiDecides = result === "NO GAPS" || result === "GAP DOES NOT MATTER";
const alone = plan.questions.length ? answers[0] : null;
output = {
  result: result,
  person_needed: !aiDecides,
  decision: aiDecides ? first[0] : "none",
  why: why,
  gap_that_matters: result === "GAP MATTERS" ? names(matters) : "none",
  ask_for: askFor,
  what_we_tried: tried,
  ai_on_its_own: alone ? alone.decision + ": " + alone.reason : plan.questions.length ? "no usable answer" : "not asked"
};