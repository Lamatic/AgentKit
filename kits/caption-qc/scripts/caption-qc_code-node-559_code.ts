// Lamatic binds the API request field and collects the output variable.
const subtitles = {{triggerNode_1.output.srt}};

function audit(srt) {
  if (typeof srt !== "string" || !srt.trim() || srt.length > 40000) {
    return { status: "invalid_input", message: "Supply 1 to 40,000 characters of SRT." };
  }
  const blocks = srt.trim().replace(/\r\n?/g, "\n").split(/\n[ \t]*\n+/);
  const cues = [];
  const findings = [];
  const time = /^(\d{2}):([0-5]\d):([0-5]\d),(\d{3})$/;

  function milliseconds(stamp) {
    const parts = time.exec(stamp);
    if (!parts) return NaN;
    const [, hours, minutes, seconds, millis] = parts.map(Number);
    return ((hours * 60 + minutes) * 60 + seconds) * 1000 + millis;
  }

  for (const [index, block] of blocks.entries()) {
    const [number, timing = "", ...lines] = block.trim().split("\n");
    const location = { block: index + 1, cue: number.trim() };
    const stamps = timing.trim().split(/\s*-->\s*/);
    const [start, end] = stamps.map(milliseconds);
    if (!/^\d+$/.test(location.cue) || stamps.length !== 2 ||
        !Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      findings.push({ block: location.block, issue: "invalid_cue" });
      continue;
    }
    cues.push({ ...location, start, end });
    const text = lines.join(" ").replace(/<\/?(?:i|b|u)>/gi, "").trim();
    const characters = Array.from(text).length;
    if (characters === 0) {
      findings.push({ ...location, issue: "empty_text" });
    } else if (characters * 1000 > 20 * (end - start)) {
      findings.push({ ...location, issue: "fast_reading", text,
        characters, durationMs: end - start, budget: Math.floor(20 * (end - start) / 1000) });
    }
  }

  cues.sort((a, b) => a.start - b.start || a.block - b.block);
  let latestEnd;
  for (const cue of cues) {
    if (latestEnd && cue.start < latestEnd.end) {
      findings.push({ block: cue.block, cue: cue.cue, issue: "overlap",
        withBlock: latestEnd.block, overlapMs: Math.min(cue.end, latestEnd.end) - cue.start });
    }
    if (!latestEnd || cue.end > latestEnd.end) latestEnd = cue;
  }
  return { status: findings.length ? "review" : "clear", blocks: blocks.length, findings };
}

output = audit(subtitles);
