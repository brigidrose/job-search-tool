import type { BoardProvider } from "@/app/generated/prisma/client";

// Recognizes job board addresses wherever they turn up: a pasted job link, a
// careers page, a Hacker News post. A recognized link names the board
// exactly, so it needs no guessing by company name. Client-safe.

export type BoardLink = { provider: BoardProvider; slug: string; jobId: string | null; url: string };

const PATTERNS: [BoardProvider, RegExp][] = [
  // boards.greenhouse.io/acme/jobs/123, job-boards.greenhouse.io/acme/jobs/123
  ["greenhouse", /^(?:job-)?boards(?:\.eu)?\.greenhouse\.io\/(?!embed\b)([\w-]+)(?:\/jobs\/(\d+))?/i],
  // boards.greenhouse.io/embed/job_board?for=acme, .../embed/job_app?for=acme&token=123
  ["greenhouse", /^(?:job-)?boards\.greenhouse\.io\/embed\/job_(?:board|app)\?(?:.*&)?for=([\w-]+)(?:.*[?&]token=(\d+))?/i],
  ["lever", /^jobs(?:\.eu)?\.lever\.co\/([\w.-]+)(?:\/([0-9a-f-]{36}))?/i],
  ["ashby", /^jobs\.ashbyhq\.com\/([\w.%-]+)(?:\/([0-9a-f-]{36}))?/i],
  ["workable", /^apply\.workable\.com\/([\w-]+)(?:\/j\/(\w+))?/i],
  ["workable", /^([\w-]+)\.workable\.com(?:\/j\/(\w+))?/i],
  ["smartrecruiters", /^(?:jobs|careers)\.smartrecruiters\.com\/([\w-]+)(?:\/(\d+))?/i],
];

// Path segments that aren't company boards.
const NOT_SLUGS = new Set(["embed", "api", "v1", "jobs", "www", "apply", "careers", "search"]);

export function parseBoardLink(raw: string): BoardLink | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol)) return null;
  const rest = `${url.host}${url.pathname}${url.search}`.replace(/^www\./, "");
  for (const [provider, pattern] of PATTERNS) {
    const m = rest.match(pattern);
    if (m && m[1] && !NOT_SLUGS.has(m[1].toLowerCase())) {
      return { provider, slug: decodeURIComponent(m[1]), jobId: m[2] ?? null, url: url.toString() };
    }
  }
  return null;
}

const URL_IN_TEXT = /https?:\/\/[^\s"'<>)\]]+/gi;

/** Every distinct job board named by links in some text or HTML. */
export function findBoardLinks(text: string): BoardLink[] {
  const seen = new Map<string, BoardLink>();
  for (const match of text.replace(/&amp;/g, "&").match(URL_IN_TEXT) ?? []) {
    const link = parseBoardLink(match.replace(/[.,;]+$/, ""));
    if (link && !seen.has(`${link.provider}:${link.slug}`)) seen.set(`${link.provider}:${link.slug}`, link);
  }
  return [...seen.values()];
}

/** Links in text that aren't job boards, e.g. a company's own site. */
export function findOtherLinks(text: string): string[] {
  return (text.replace(/&amp;/g, "&").match(URL_IN_TEXT) ?? [])
    .map((u) => u.replace(/[.,;]+$/, ""))
    .filter((u) => !parseBoardLink(u));
}
