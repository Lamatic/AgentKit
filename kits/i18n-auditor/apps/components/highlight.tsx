import { Fragment } from "react";

// Visual only: marks placeholders and tags so reviewers can compare them at a glance.
const TOKEN =
  /\{\{[^{}]+\}\}|\$t\([^()]+\)|\{[^{}]*\}|%(?:\d+\$)?(?:\([A-Za-z_]\w*\))?[-+0#]*(?:\d+|\*)?(?:\.(?:\d+|\*))?(?:hh|h|ll|l|L|z|j|t)?[diouxXeEfFgGaAcspn@]|<\/?[A-Za-z0-9][^<>]*>/g;

export function Highlight({ text }: { text: string }) {
  if (text === "") return <span className="italic text-muted">(empty)</span>;
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    const at = m.index ?? 0;
    if (at > last) parts.push(text.slice(last, at));
    parts.push(
      <span key={at} className="rounded bg-token-soft px-0.5 font-mono text-[0.85em] text-token">
        {m[0]}
      </span>,
    );
    last = at + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return (
    <span className="whitespace-pre-wrap break-words">
      {parts.map((p, i) => (
        <Fragment key={i}>{p}</Fragment>
      ))}
    </span>
  );
}
