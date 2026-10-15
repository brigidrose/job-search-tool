import { cn } from "@/lib/utils";
import { FIT_LABELS, type FitScore } from "@/lib/types";

export const FIT_COLORS = {
  strong: "bg-score-strong-bg text-score-strong-fg",
  good: "bg-score-good-bg text-score-good-fg",
  fair: "bg-score-fair-bg text-score-fair-fg",
  weak: "bg-score-weak-bg text-score-weak-fg",
} as const;

/** The 6px left edge a table row gets in its score band's color. */
export const FIT_ROW_EDGE = {
  strong: "border-l-score-strong-bg",
  good: "border-l-score-good-bg",
  fair: "border-l-score-fair-bg",
  weak: "border-l-score-weak-bg",
} as const;

export function FitBadge({ fit, className }: { fit: FitScore; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full px-3 py-1 text-sm font-medium tabular-nums",
        FIT_COLORS[fit.badge],
        className,
      )}
      title={fit.reasoning.join("\n")}
    >
      {FIT_LABELS[fit.badge]} · {fit.score}
    </span>
  );
}
