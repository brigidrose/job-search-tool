import { FitBadge } from "@/components/fit-badge";
import type { FitScore } from "@/lib/types";

/** The score and every reason behind it, collapsed by default. */
export function FitReasons({ fit, note }: { fit: FitScore; note?: string }) {
  return (
    <details className="group text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
        <FitBadge fit={fit} />
        <span className="text-xs text-muted-foreground underline-offset-4 group-hover:underline">
          Why this score
        </span>
      </summary>
      <ul className="mt-2 list-disc pl-5 text-xs text-muted-foreground">
        {fit.reasoning.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
    </details>
  );
}
