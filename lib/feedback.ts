// Notes the owner leaves with the Feedback button. They live in the owner's
// database only; the Feedback page lists them and copies them as text.

export const FEEDBACK_KINDS = {
  bug: "Bug",
  feature: "Feature",
  design: "Design",
} as const;

export type FeedbackKind = keyof typeof FEEDBACK_KINDS;

export function isFeedbackKind(value: unknown): value is FeedbackKind {
  return typeof value === "string" && value in FEEDBACK_KINDS;
}

export type FeedbackItem = {
  id: string;
  kind: FeedbackKind;
  note: string;
  page: string;
  screen: string | null;
  createdAt: string;
  doneAt: string | null;
};

/** A database row as the API returns it. */
export function toFeedbackItem(row: {
  id: string;
  kind: string;
  note: string;
  page: string;
  screen: string | null;
  createdAt: Date;
  doneAt: Date | null;
}): FeedbackItem {
  return {
    id: row.id,
    kind: isFeedbackKind(row.kind) ? row.kind : "bug",
    note: row.note,
    page: row.page,
    screen: row.screen,
    createdAt: row.createdAt.toISOString(),
    doneAt: row.doneAt?.toISOString() ?? null,
  };
}

/** Open notes as plain text, oldest first, ready to paste into a chat with Claude. */
export function feedbackAsText(items: FeedbackItem[]) {
  const open = items.filter((item) => !item.doneAt).reverse();
  if (open.length === 0) return "No open ScoutReach feedback.";
  return [
    `ScoutReach feedback: ${open.length} open note${open.length === 1 ? "" : "s"}`,
    "",
    ...open.map((item, index) =>
      [
        `${index + 1}. [${FEEDBACK_KINDS[item.kind]}] on ${item.page}, ${item.createdAt.slice(0, 10)}` +
          (item.screen ? `, screen ${item.screen}` : ""),
        ...item.note.split("\n").map((line) => `   ${line}`),
      ].join("\n"),
    ),
  ].join("\n");
}
