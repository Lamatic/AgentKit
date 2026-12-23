/** Seconds to wait before each new try. The AI's limit is counted per minute, so the second wait is longer. */
const WAITS = [8, 25];

/**
 * Runs a check again when the AI was too busy to answer. Each wait is up to half as long again, so people who
 * were turned away together don't all come back in the same second.
 */
export async function withRetry<T extends { ok: boolean; busy?: boolean }>(
  run: () => Promise<T>,
  onWait: (seconds: number | null) => void,
  pause = (seconds: number) => new Promise<void>((done) => setTimeout(done, seconds * 1000)),
): Promise<T> {
  let answer = await run();
  for (const wait of WAITS) {
    if (!answer.busy) break;
    const seconds = Math.round(wait * (1 + Math.random() / 2));
    onWait(seconds);
    await pause(seconds);
    onWait(null);
    answer = await run();
  }
  return answer;
}
