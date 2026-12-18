import type { FinalStatus } from "@/lib/verify";
import { STATUS } from "@/lib/status";

/** The examiner's red-pen mark for a verdict. Decorative: the label next to it carries the meaning. */
export function PenMark({ status, className = "" }: { status: FinalStatus; className?: string }) {
  const pen = STATUS[status].pen;
  const common = {
    className: `shrink-0 text-red-pen ${className}`,
    width: 28,
    height: 28,
    viewBox: "0 0 28 28",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2.4,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  if (pen === "tick") {
    return (
      <svg {...common}>
        <path d="M4.5 15.5c2 1.4 4 3.6 5.6 6.4C13.2 14.6 18 8.4 24 4.5" />
      </svg>
    );
  }
  if (pen === "cross") {
    return (
      <svg {...common}>
        <path d="M6 5.5c5.3 5.4 10.6 11.2 16 17.5" />
        <path d="M22.5 5c-5.8 5.9-11 11.7-16.5 18" />
      </svg>
    );
  }
  if (pen === "half") {
    return (
      <svg {...common}>
        <text x="2" y="22" fontSize="22" fill="currentColor" stroke="none" fontFamily="var(--font-crimson), serif" fontWeight="600">
          ½
        </text>
      </svg>
    );
  }
  if (pen === "query") {
    return (
      <svg {...common}>
        <text x="7" y="23" fontSize="24" fill="currentColor" stroke="none" fontFamily="var(--font-crimson), serif" fontStyle="italic" fontWeight="600">
          ?
        </text>
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M7 14.5c4.5-.6 9.5-.6 14 0" />
    </svg>
  );
}
