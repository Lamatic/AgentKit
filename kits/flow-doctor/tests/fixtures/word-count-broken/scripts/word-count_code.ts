// Count words and characters. Code syntax is legal here.
const text = String(workflow.triggerNode_1.output.survey_response || "");
const words = text.trim().split(/\s+/).filter(Boolean).length;
output = { word_count: words, char_count: text.length };
