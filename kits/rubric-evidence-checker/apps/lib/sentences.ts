/** Finds sentence boundaries in the draft, so a quote can be traced back to the whole line it came from. */

export type Range = { start: number; end: number };

// a full stop after one of these (or after a single initial, "J. Smith") doesn't end the sentence
const ABBREVIATION = /(?:^|[\s([])(?:dr|mr|mrs|ms|prof|st|vs|etc|fig|figs|no|vol|pp|ed|eds|al|approx|e\.g|i\.e|cf|\p{Lu})\.\s*$/iu;
const BLANK_LINE = /\n[ \t\r]*\n/;
// a line this long with no full stop is a wrapped sentence, even if the next one starts with a capital
// or a number ("a study by\nSmith"). A shorter one could be a heading
const LONG_LINE = /[^\n]{50}\n[ \t\r]*$/;
const ENDS_SENTENCE = /[.!?。！？।…]["'”’)\]]*\s*$/u;

/** Every sentence as a start/end position in the original text, in order, without surrounding spaces. */
export function sentenceRanges(text: string): Range[] {
  const merged: Range[] = [];
  for (const { segment, index } of new Intl.Segmenter("en", { granularity: "sentence" }).segment(text)) {
    const last = merged[merged.length - 1];
    if (last) {
      // only the end matters, and looking at all of it gets slow when many pieces are joined
      const before = text.slice(Math.max(last.start, last.end - 200), last.end);
      // text pasted from a PDF has a line break in the middle of sentences
      const wrappedLine = /\n\s*$/.test(before) && !ENDS_SENTENCE.test(before) && (/^\p{Ll}/u.test(segment) || LONG_LINE.test(before));
      if (!BLANK_LINE.test(before.slice(before.trimEnd().length)) && (ABBREVIATION.test(before) || wrappedLine)) {
        last.end = index + segment.length;
        continue;
      }
    }
    merged.push({ start: index, end: index + segment.length });
  }
  return merged
    .map(({ start, end }) => {
      const s = text.slice(start, end);
      return { start: start + (s.length - s.trimStart().length), end: start + s.trimEnd().length };
    })
    .filter((r) => r.end > r.start);
}

/** Grows a range so it covers every sentence it touches. */
export function wholeSentences(sentences: Range[], range: Range): Range {
  const touched = sentences.filter((s) => s.start < range.end && range.start < s.end);
  if (touched.length === 0) return range;
  return {
    start: Math.min(range.start, touched[0].start),
    end: Math.max(range.end, touched[touched.length - 1].end),
  };
}
