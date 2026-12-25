import type { ReactNode } from "react";

type BadgeTone = "gray" | "green" | "amber" | "red" | "blue";

type StatusBadgeProps = {
  children: ReactNode;
  tone: BadgeTone;
};

const toneClassMap: Record<BadgeTone, string> = {
  gray: "border-status-neutral-border bg-status-neutral-bg text-status-neutral-text",
  green: "border-status-success-border bg-status-success-bg text-status-success-text",
  amber: "border-status-warning-border bg-status-warning-bg text-status-warning-text",
  red: "border-status-danger-border bg-status-danger-bg text-status-danger-text",
  blue: "border-status-info-border bg-status-info-bg text-status-info-text",
};

export default function StatusBadge({ children, tone }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-semibold tracking-[0.04em] ${toneClassMap[tone]}`}
    >
      {children}
    </span>
  );
}