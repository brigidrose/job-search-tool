import { geographyMatch, industryMatch, stageCandidates } from "@/lib/formd/match";
import type { SearchProfile } from "@/lib/search-profile";
import type { FitBadge, FitScore } from "@/lib/types";

// Scores a lead 0-10 against the search profile from title match, stage fit,
// and location (including remote). Pure and client-safe. Every factor adds a
// reason, including misses, so each score explains itself. Scores sort leads;
// they never hide one.

export type LeadFacts = {
  companyName: string;
  // Open roles at the company, or the role being pursued.
  roleTitles: string[];
  // e.g. "Series A"; estimated stages come from the raise size.
  stage: string | null;
  stageIsEstimate: boolean;
  city: string | null;
  state: string | null;
  remote: boolean;
  industry: string | null;
};

const POINTS = { title: 4, stage: 2, location: 4 } as const;

/** Lower-cases and spells out abbreviations so "Sr. PM" matches "Senior Product Manager". */
function normalizeTitle(title: string) {
  return title
    .toLowerCase()
    .replace(/\btpm\b/g, "technical program manager")
    .replace(/\bpm\b/g, "product manager")
    .replace(/\bsr\b\.?/g, "senior")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** The first profile title that appears, as whole words, in the role title. */
export function matchingTitle(roleTitle: string, profileTitles: string[]) {
  const role = ` ${normalizeTitle(roleTitle)} `;
  return profileTitles.find((title) => {
    const wanted = normalizeTitle(title);
    return wanted !== "" && role.includes(` ${wanted} `);
  });
}

/** Scores run 0–10: Strong 8–10, Good 6–7, Fair 4–5, Weak 0–3. */
export function badgeFor(score: number): FitBadge {
  if (score >= 8) return "strong";
  if (score >= 6) return "good";
  if (score >= 4) return "fair";
  return "weak";
}

export function scoreLead(facts: LeadFacts, profile: SearchProfile): FitScore {
  let score = 0;
  const reasons: string[] = [];
  const add = (points: number, reason: string) => {
    score += points;
    reasons.push(`${reason} (+${points})`);
  };

  // Title
  if (profile.jobTitles.length === 0) {
    add(POINTS.title, "Any title: your profile doesn't limit titles");
  } else {
    const hit = facts.roleTitles
      .map((role) => ({ role, title: matchingTitle(role, profile.jobTitles) }))
      .find((m) => m.title);
    if (hit) add(POINTS.title, `Role matches "${hit.title}": ${hit.role.trim()}`);
    else if (facts.roleTitles.length > 0) {
      add(0, `None of the ${facts.roleTitles.length} known roles match your titles`);
    } else add(0, "No open roles found yet");
  }

  // Stage
  const estimate = facts.stageIsEstimate ? " (estimated from raise size)" : "";
  if (profile.companyStages.length === 0) {
    add(POINTS.stage, "Any stage: your profile doesn't limit stage");
  } else if (!facts.stage) {
    add(0, "Stage unknown");
  } else {
    const wanted = stageCandidates(facts.stage).find((s) => profile.companyStages.includes(s));
    if (wanted) add(POINTS.stage, `${wanted}${estimate} is a stage you target`);
    else add(0, `${facts.stage}${estimate} isn't a stage you target`);
  }

  // Location, with remote counting as a match when the profile is open to it
  const place = [facts.city, facts.state].filter(Boolean).join(", ");
  const geography = geographyMatch(
    {
      city: facts.city,
      state: facts.state,
      remoteFriendly: facts.remote,
    },
    profile,
  );
  if (geography) add(POINTS.location, geography);
  else if (profile.geographies.length === 0 && (!facts.remote || profile.allowRemote)) {
    add(POINTS.location, "Any location: your profile doesn't limit location");
  } else if (facts.remote && !profile.allowRemote) {
    add(0, "Remote, and your profile isn't open to remote");
  } else if (place) add(0, `${place} isn't one of your locations`);
  else add(0, "Location unknown");

  // Industry is best-effort, so it explains but doesn't score.
  const industry = industryMatch({ companyName: facts.companyName, industry: facts.industry }, profile);
  if (industry) reasons.push(`${industry} (no effect on score)`);

  return { score, reasoning: reasons, badge: badgeFor(score) };
}
