/**
 * Splits a long document into chunks on paragraph, line or sentence
 * boundaries so each flow call stays well inside model context and request
 * timeouts. Consecutive chunks overlap by up to `overlap` characters, starting
 * at a sentence or line boundary, so an obligation that crosses a cut is whole
 * in the next chunk. `offset` maps spans back to the full document and
 * `fresh` is where text not seen by the previous chunk begins.
 */
export function chunkDocument(text: string, maxChars = 12000, overlap = 1200): { text: string; offset: number; fresh: number }[] {
  if (text.length <= maxChars) return [{ text, offset: 0, fresh: 0 }];
  const chunks: { text: string; offset: number; fresh: number }[] = [];
  let start = 0;
  let fresh = 0;
  while (start < text.length) {
    let end = Math.min(start + maxChars, text.length);
    if (end < text.length) {
      const window = text.slice(start, end);
      const para = window.lastIndexOf("\n\n");
      const line = window.lastIndexOf("\n");
      const sentence = window.lastIndexOf(". ");
      const cut = para > maxChars * 0.5 ? para : line > maxChars * 0.5 ? line : sentence > maxChars * 0.5 ? sentence + 1 : -1;
      if (cut > 0) end = start + cut;
    }
    chunks.push({ text: text.slice(start, end), offset: start, fresh });
    if (end >= text.length) break;
    // Start the next chunk at the first sentence or line boundary inside the overlap.
    const from = Math.max(start + 1, end - overlap);
    const tail = text.slice(from, end);
    const m = /\n|[.!?;]\s/.exec(tail);
    let next = m ? from + m.index + m[0].length : from;
    while (next < end && /\s/.test(text[next])) next++;
    fresh = end;
    start = next < end ? next : end;
  }
  return chunks;
}

/** Runs async work over items with bounded concurrency, preserving order. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  let failed = false;
  async function worker() {
    // Stop picking up queued items once any worker has failed.
    while (!failed && next < items.length) {
      const i = next++;
      try {
        results[i] = await fn(items[i], i);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export function normalizeKey(s: string): string {
  // Punctuation between digits and currency symbols before a number are kept, as in the extraction lock.
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]/g, (ch, at: number, str: string) => {
      const before = str[at - 1] ?? "";
      const after = str[at + 1] ?? "";
      if (/\d/.test(before) && /\d/.test(after)) return ch; // "1.5" vs "15"
      if (/[$\u20ac\u00a3\u20b9]/.test(ch) && /\d/.test(after)) return ch; // "$500" vs "\u20ac500"
      return " ";
    })
    .replace(/\s+/g, " ")
    .trim();
}
