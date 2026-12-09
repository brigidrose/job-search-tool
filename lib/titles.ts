import type { SearchProfile } from "@/lib/search-profile";

// Title matching: synonyms, seniority, and exclusions, so "Sr. PM, Growth"
// matches "Product Manager" but "Product Marketing Manager" and "PM Intern"
// don't. Also maps a title to a job function, which decides who usually hires
// for it. Pure and client-safe.

// Spelled-out forms for common abbreviations, applied before matching.
const ABBREVIATIONS: [RegExp, string][] = [
  [/\btpm\b/g, "technical program manager"],
  [/\bgpm\b/g, "group product manager"],
  [/\bpm\b/g, "product manager"],
  [/\bsr\b\.?/g, "senior"],
  [/\bjr\b\.?/g, "junior"],
  [/\bmgr\b\.?/g, "manager"],
  [/\beng\b\.?/g, "engineering"],
  [/\bswe\b/g, "software engineer"],
  [/\bvp\b/g, "vice president"],
  [/\bux\b/g, "user experience"],
  [/\bcpo\b/g, "chief product officer"],
  [/\bcto\b/g, "chief technology officer"],
  [/\bcoo\b/g, "chief operating officer"],
  [/\bcmo\b/g, "chief marketing officer"],
  [/\bcro\b/g, "chief revenue officer"],
];

// A profile title also matches these phrasings.
const SYNONYMS: Record<string, string[]> = {
  "product manager": ["product lead", "product owner", "product management", "group product manager"],
  "technical program manager": ["technical program lead", "engineering program manager"],
  "program manager": ["program lead", "program management"],
  "chief of staff": ["chief of staff"],
  "software engineer": ["software developer", "backend engineer", "frontend engineer", "full stack engineer"],
  "product designer": ["ux designer", "user experience designer", "product design"],
  "data scientist": ["machine learning scientist", "applied scientist"],
};

// Roles that contain a wanted title's words but are a different job.
const LOOKALIKES: Record<string, RegExp> = {
  "product manager": /\bproduct marketing\b|\bproduct design/,
};

// Always hidden: not a full-time role at the level anyone sets a profile for.
const ALWAYS_EXCLUDED = /\b(intern|internship|co-?op|apprentice)\b/;

export function normalizeTitle(title: string) {
  let t = title.toLowerCase().replace(/&/g, " and ");
  for (const [pattern, full] of ABBREVIATIONS) t = t.replace(pattern, full);
  return t.replace(/[^a-z0-9]+/g, " ").trim();
}

const contains = (haystack: string, needle: string) =>
  needle !== "" && ` ${haystack} `.includes(` ${needle} `);

// --- Seniority -----------------------------------------------------------------

export const SENIORITY_LEVELS = ["Entry", "Mid", "Senior", "Lead", "Director+"] as const;
export type Seniority = (typeof SENIORITY_LEVELS)[number];

export const SENIORITY_HELP: Record<Seniority, string> = {
  Entry: "Associate, junior",
  Mid: "No level in the title",
  Senior: "Senior",
  Lead: "Lead, staff, principal, group",
  "Director+": "Director, head of, VP, chief",
};

export function seniorityOf(title: string): Seniority {
  const t = normalizeTitle(title);
  if (/\b(chief|vice president|svp|evp|head of|director)\b/.test(t) && !/\bchief of staff\b/.test(t)) {
    return "Director+";
  }
  if (/\b(lead|staff|principal|group)\b/.test(t)) return "Lead";
  if (/\bsenior\b/.test(t)) return "Senior";
  if (/\b(associate|junior|entry|graduate|new grad)\b/.test(t)) return "Entry";
  return "Mid";
}

// --- Matching ------------------------------------------------------------------

export type TitleMatch =
  | { ok: true; title: string; level: Seniority }
  | { ok: false; why: string };

type MatchProfile = Pick<SearchProfile, "jobTitles" | "seniority" | "excludeWords">;

/**
 * Whether a role matches the profile, and why not when it doesn't. A role
 * matches when it contains a profile title (or a synonym) as whole words, is
 * at a seniority the profile allows, and has none of the excluded words.
 */
export function matchTitle(roleTitle: string, profile: MatchProfile): TitleMatch {
  const role = normalizeTitle(roleTitle);
  if (ALWAYS_EXCLUDED.test(role)) return { ok: false, why: "Internship or co-op" };
  const banned = profile.excludeWords.find((w) => contains(role, normalizeTitle(w)));
  if (banned) return { ok: false, why: `Has "${banned}", a word you never want` };

  const level = seniorityOf(roleTitle);
  if (profile.jobTitles.length === 0) {
    return levelAllowed(level, profile) ? { ok: true, title: "Any title", level } : notLevel(level);
  }

  for (const wanted of profile.jobTitles) {
    const base = normalizeTitle(wanted);
    const phrasings = [base, ...(SYNONYMS[base] ?? [])];
    if (!phrasings.some((p) => contains(role, p))) continue;
    if (LOOKALIKES[base]?.test(role)) continue;
    if (!levelAllowed(level, profile)) return notLevel(level);
    return { ok: true, title: wanted, level };
  }
  return { ok: false, why: "Not one of your titles" };
}

function levelAllowed(level: Seniority, profile: MatchProfile) {
  return profile.seniority.length === 0 || profile.seniority.includes(level);
}

const notLevel = (level: Seniority): TitleMatch => ({
  ok: false,
  why: `${level} level, outside the levels you picked`,
});

/** The profile title a role matches, or undefined. */
export function matchingTitle(roleTitle: string, profile: MatchProfile) {
  const m = matchTitle(roleTitle, profile);
  return m.ok ? m.title : undefined;
}

// --- Job functions and who hires for them --------------------------------------

export type ContactRole = { function: string; titles: string[] };

// Detected from a title; the first match wins, so specific functions come first.
const FUNCTION_PATTERNS: [string, RegExp][] = [
  ["Program management", /\b(program manager|program lead|chief of staff|operations program)\b/],
  ["Product management", /\bproduct (manager|lead|owner|management)\b/],
  ["Design", /\b(designer|design|user experience|ux|ui)\b/],
  ["Data", /\b(data|analytics|machine learning|scientist)\b/],
  ["Engineering", /\b(engineer|engineering|developer|architect|devops|sre)\b/],
  ["Marketing", /\b(marketing|growth|brand|content|communications)\b/],
  ["Sales", /\b(sales|account executive|business development|partnerships|revenue)\b/],
  ["Customer success", /\b(customer|support|success|implementation)\b/],
  ["Operations", /\b(operations|ops|finance|people|recruit\w*|talent)\b/],
];

export const DEFAULT_CONTACT_ROLES: ContactRole[] = [
  {
    function: "Product management",
    titles: ["VP of Product", "Head of Product", "Director of Product", "Group Product Manager", "CPO"],
  },
  {
    function: "Program management",
    titles: ["VP of Engineering", "Director of Program Management", "Head of Operations", "COO", "CTO"],
  },
  { function: "Engineering", titles: ["VP of Engineering", "Engineering Manager", "Head of Engineering", "CTO"] },
  { function: "Design", titles: ["Head of Design", "Design Director", "VP of Product"] },
  { function: "Data", titles: ["Head of Data", "Director of Data Science", "VP of Engineering"] },
  { function: "Marketing", titles: ["VP of Marketing", "Head of Growth", "CMO"] },
  { function: "Sales", titles: ["VP of Sales", "Head of Sales", "CRO"] },
  { function: "Customer success", titles: ["VP of Customer Success", "Head of Customer Success"] },
  { function: "Operations", titles: ["COO", "Head of Operations", "Head of People"] },
];

// At a small company the founders usually hire, whatever the role.
export const FOUNDER_TITLES = ["CEO", "Co-founder"];

export function functionOf(title: string): string | null {
  const t = normalizeTitle(title);
  return FUNCTION_PATTERNS.find(([, pattern]) => pattern.test(t))?.[0] ?? null;
}

export const FUNCTION_OPTIONS = FUNCTION_PATTERNS.map(([name]) => name);

/** The contact roles in effect: the profile's own, else the defaults. */
export function contactRolesFor(profile: Pick<SearchProfile, "contactRoles">) {
  return profile.contactRoles.length ? profile.contactRoles : DEFAULT_CONTACT_ROLES;
}

/** The functions the profile is hiring for, from its titles. */
export function profileFunctions(profile: Pick<SearchProfile, "jobTitles">) {
  return [...new Set(profile.jobTitles.map(functionOf).filter((f): f is string => !!f))];
}

/**
 * Who to look for at a company, for a role (or the profile's main function
 * when there is no role), most likely first. Founders close the list.
 */
export function whoToContact(
  roleTitle: string | null,
  profile: Pick<SearchProfile, "jobTitles" | "contactRoles">,
) {
  const roles = contactRolesFor(profile);
  const fn = (roleTitle && functionOf(roleTitle)) ?? profileFunctions(profile)[0] ?? null;
  const titles = roles.find((r) => r.function === fn)?.titles ?? [];
  return { function: fn, titles: [...new Set([...titles, ...FOUNDER_TITLES])] };
}

/**
 * Whether a leadership hire matters for the profile: a new leader in a
 * function the profile works in (a new VP of Product often hires PMs).
 * Founders and CEOs count for everyone.
 */
export function leadershipRelevant(
  headline: string,
  profile: Pick<SearchProfile, "jobTitles" | "contactRoles">,
) {
  const text = normalizeTitle(headline);
  if (/\b(ceo|chief executive|co founder|founder)\b/.test(text)) return true;
  const functions = profileFunctions(profile);
  const roles = contactRolesFor(profile).filter((r) => functions.includes(r.function));
  return roles.some((r) => r.titles.some((t) => contains(text, normalizeTitle(t))));
}

/** A LinkedIn people search for a title at a company. The app never fetches LinkedIn; the user opens it. */
export function linkedinPeopleSearch(company: string, title: string) {
  const q = encodeURIComponent(`"${company}" ${title}`);
  return `https://www.linkedin.com/search/results/people/?keywords=${q}`;
}
