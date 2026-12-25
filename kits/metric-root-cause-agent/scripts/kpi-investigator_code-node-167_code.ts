const ok = /^\d{4}-(0[1-9]|1[0-2])$/;
const c = {{triggerNode_1.output.current_month}};
const p = {{triggerNode_1.output.previous_month}};
output = {
  current: ok.test(c) ? c : "0000-00",
  previous: ok.test(p) ? p : "0000-00",
  received: String(c)
};