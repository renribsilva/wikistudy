import type { CSSProperties } from "react";
import styles from "./snacks.module.css";

export type BadgeTone = "gray" | "purple" | "green" | "blue" | "neutral";

const BADGE_COLORS: Record<BadgeTone, string> = {
  gray: "#9ca3af",
  purple: "#a855f7",
  green: "#22c55e",
  blue: "#3b82f6",
  neutral: "#9ca3af",
};

interface StatusBadgeProps {
  text: string;
  color?: BadgeTone | (string & {});
  className?: string;
}

export function StatusBadge({
  text,
  color = "gray",
  className = "",
}: StatusBadgeProps) {
  const resolvedColor =
    color in BADGE_COLORS ? BADGE_COLORS[color as BadgeTone] : color;

  const badgeStyle = {
    "--badge-color": resolvedColor,
  } as CSSProperties;

  return (
    <span style={badgeStyle} className={`${styles.badge} ${className}`.trim()}>
      {text}
    </span>
  );
}
