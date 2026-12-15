// Feedback the owner leaves on the site becomes a GitHub issue, so Claude
// (or anyone working on the code) can pick notes up in batches.

export const FEEDBACK_KINDS = {
  bug: { label: "Bug", issueLabel: "bug" },
  feature: { label: "Feature", issueLabel: "feature" },
  design: { label: "Design", issueLabel: "design" },
} as const;

export type FeedbackKind = keyof typeof FEEDBACK_KINDS;

export type FeedbackInput = {
  kind: FeedbackKind;
  note: string;
  page: string;
  screen: string | null;
};

const DEFAULT_REPO = "brigidrose/job-search-tool";

/** The token and repo come from the hosting settings; no token, no feedback. */
export function feedbackConfig() {
  const token = process.env.GITHUB_FEEDBACK_TOKEN?.trim();
  const repo = process.env.FEEDBACK_REPO?.trim() || DEFAULT_REPO;
  return token ? { token, repo } : null;
}

function issueTitle({ kind, note }: FeedbackInput) {
  const firstLine = note.split("\n").find((line) => line.trim())?.trim() ?? "";
  const short = firstLine.length > 70 ? `${firstLine.slice(0, 67).trimEnd()}…` : firstLine;
  return `[${FEEDBACK_KINDS[kind].label}] ${short}`;
}

function issueBody({ kind, note, page, screen }: FeedbackInput, sentAt: Date) {
  return [
    `**Type:** ${FEEDBACK_KINDS[kind].label}`,
    `**Page:** \`${page}\``,
    ...(screen ? [`**Screen:** ${screen}`] : []),
    `**Sent:** ${sentAt.toISOString()}`,
    "",
    "---",
    "",
    note,
    "",
    "<!-- Sent from the ScoutReach feedback button. -->",
  ].join("\n");
}

export type CreatedIssue = { number: number; url: string };

/**
 * Opens the issue. Labels make the notes easy to filter; if the token can't
 * add them, the issue is opened without labels rather than lost.
 */
export async function createFeedbackIssue(
  input: FeedbackInput,
  config: { token: string; repo: string },
): Promise<CreatedIssue> {
  const payload = { title: issueTitle(input), body: issueBody(input, new Date()) };
  const labels = ["feedback", FEEDBACK_KINDS[input.kind].issueLabel];

  async function post(body: object) {
    return fetch(`https://api.github.com/repos/${config.repo}/issues`, {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${config.token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
        "User-Agent": "ScoutReach-feedback",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  }

  let res = await post({ ...payload, labels });
  if (res.status === 422 || res.status === 403) res = await post(payload);
  if (!res.ok) {
    const detail = await res.json().catch(() => null);
    throw new Error(
      `GitHub said ${res.status}${detail?.message ? `: ${detail.message}` : ""}`,
    );
  }
  const issue = (await res.json()) as { number: number; html_url: string };
  return { number: issue.number, url: issue.html_url };
}
