/**
 * Splits a long document into chunks on paragraph boundaries so each flow
 * call stays well inside model context and request timeouts. Offsets are
 * preserved so spans found inside a chunk map back to the full document.
 */
export function chunkDocument(text: string, maxChars = 12000): { text: string; offset: number }[] {
  if (text.length <= maxChars) return [{ text, offset: 0 }];
  const chunks: { text: string; offset: number }[] = [];
  let start = 0;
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
    chunks.push({ text: text.slice(start, end), offset: start });
    start = end;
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
  // Punctuation between digits is kept ("1.5" vs "1/5" vs "15"), as in the extraction lock.
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]/g, (ch, at: number, str: string) => (/\d/.test(str[at - 1] ?? "") && /\d/.test(str[at + 1] ?? "") ? ch : " "))
    .replace(/\s+/g, " ")
    .trim();
}
