import { geographyMatch, industryMatch, parseLocation, stageCandidates } from "@/lib/formd/match";
import type { SearchProfile } from "@/lib/search-profile";
import { matchTitle } from "@/lib/titles";
import type { FitBadge, FitScore } from "@/lib/types";

// Scores a lead 0-10 against the search profile from title match, stage fit,
// and location (including remote). Pure and client-safe. Every factor adds a
// reason, including misses, so each score explains itself. Scores sort leads;
// they never hide one.

export type RoleFact = { title: string; location: string | null; remote: boolean };

export type LeadFacts = {
  companyName: string;
  // Open roles at the company, or the role being pursued.
  roles: RoleFact[];
  // e.g. "Series A"; estimated stages come from the raise size.
  stage: string | null;
  stageIsEstimate: boolean;
  city: string | null;
  state: string | null;
  remote: boolean;
  industry: string | null;
};

// How often each skip reason has been used. Reasons used often lower the
// score of leads that miss on the same factor, so the feed learns from skips.
export type SkipNudges = { location: number; stage: number; role: number };

export const NO_NUDGES: SkipNudges = { location: 0, stage: 0, role: 0 };
const NUDGE_AFTER = 3;

const POINTS = { title: 4, stage: 2, location: 4 } as const;

export { matchingTitle } from "@/lib/titles";

/** Scores run 0–10: Strong 8–10, Good 6–7, Fair 4–5, Weak 0–3. */
export function badgeFor(score: number): FitBadge {
  if (score >= 8) return "strong";
  if (score >= 6) return "good";
  if (score >= 4) return "fair";
  return "weak";
}

/** The role that best fits the profile: a matching one first, newest order kept. */
export function bestRole<T extends { title: string }>(roles: T[], profile: SearchProfile) {
  return roles.find((r) => matchTitle(r.title, profile).ok) ?? null;
}

function locationReason(facts: LeadFacts, profile: SearchProfile, matching: RoleFact[]) {
  const company = geographyMatch(
    { city: facts.city, state: facts.state, remoteFriendly: facts.remote || matching.some((r) => r.remote) },
    profile,
  );
  if (company) return company;
  // A matching role's own location, e.g. "Atlanta, GA" or "Remote - US".
  for (const role of matching) {
    const where = parseLocation(role.location?.split(/[;|/]/)[0] ?? null);
    const hit = geographyMatch({ ...where, remoteFriendly: false }, profile);
    if (hit) return `${hit} (role)`;
  }
  return null;
}

export function scoreLead(
  facts: LeadFacts,
  profile: SearchProfile,
  nudges: SkipNudges = NO_NUDGES,
): FitScore {
  let score = 0;
  const reasons: string[] = [];
  const add = (points: number, reason: string) => {
    score += points;
    reasons.push(`${reason} (${points < 0 ? "" : "+"}${points})`);
  };
  const nudge = (count: number, what: string) => {
    if (count >= NUDGE_AFTER) add(-1, `You've skipped ${count} leads for ${what}`);
  };

  // Title
  const matching = facts.roles.filter((r) => matchTitle(r.title, profile).ok);
  if (matching.length) {
    const hit = matchTitle(matching[0].title, profile);
    const extra = matching.length > 1 ? ` and ${matching.length - 1} more` : "";
    add(POINTS.title, `Role matches "${hit.ok ? hit.title : ""}": ${matching[0].title}${extra}`);
  } else if (facts.roles.length > 0) {
    add(0, `None of the ${facts.roles.length} open roles fit your titles and levels`);
    nudge(nudges.role, "the role");
  } else add(0, "No open roles found yet");

  // Stage
  const estimate = facts.stageIsEstimate ? " (estimated from raise size)" : "";
  if (profile.companyStages.length === 0) {
    add(POINTS.stage, "Any stage: your profile doesn't limit stage");
  } else if (!facts.stage) {
    add(0, "Stage unknown");
  } else {
    const wanted = stageCandidates(facts.stage).find((s) => profile.companyStages.includes(s));
    if (wanted) add(POINTS.stage, `${wanted}${estimate} is a stage you target`);
    else {
      add(0, `${facts.stage}${estimate} isn't a stage you target`);
      nudge(nudges.stage, "stage");
    }
  }

  // Location, with remote counting as a match when the profile is open to it
  const place = [facts.city, facts.state].filter(Boolean).join(", ");
  const anyRemote = facts.remote || matching.some((r) => r.remote);
  const geography = locationReason(facts, profile, matching);
  if (geography) add(POINTS.location, geography);
  else if (profile.geographies.length === 0 && (!anyRemote || profile.allowRemote)) {
    add(POINTS.location, "Any location: your profile doesn't limit location");
  } else {
    if (anyRemote && !profile.allowRemote) add(0, "Remote, and your profile isn't open to remote");
    else if (place) add(0, `${place} isn't one of your locations`);
    else add(0, "Location unknown");
    nudge(nudges.location, "location");
  }

  // Industry is best-effort, so it explains but doesn't score.
  const industry = industryMatch({ companyName: facts.companyName, industry: facts.industry }, profile);
  if (industry) reasons.push(`${industry} (no effect on score)`);

  score = Math.max(0, score);
  return { score, reasoning: reasons, badge: badgeFor(score) };
}

/** Counts skip reasons into nudges. Free-text reasons count when they say which factor. */
export function nudgesFrom(reasons: (string | null)[]): SkipNudges {
  const n = { ...NO_NUDGES };
  for (const r of reasons) {
    const t = r?.toLowerCase() ?? "";
    if (/location|remote|relocat|commute/.test(t)) n.location++;
    if (/stage|too (early|late|big|small)/.test(t)) n.stage++;
    if (/role|title|level|senior|junior/.test(t)) n.role++;
  }
  return n;
}
