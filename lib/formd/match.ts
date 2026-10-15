import { GEOGRAPHY_PRESETS, type SearchProfile } from "@/lib/search-profile";

// Location, stage, and industry matching against the search profile, shared by
// every lead source. Form D has no round name and only a coarse industry
// group, so stage and industry are estimates and are labeled that way.

export type MatchableLead = {
  companyName: string;
  city: string | null;
  state: string | null;
  industry: string | null;
  remoteFriendly: boolean;
};

const STATE_NAMES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado",
  CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia",
  HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas",
  KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts",
  MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana",
  NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico",
  NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma",
  OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina",
  SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia",
  WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming", PR: "Puerto Rico",
};

// Form D uses two-letter codes for US states and letter+digit codes abroad.
function isUsState(state: string | null) {
  return !!state && state in STATE_NAMES;
}

// EDGAR's codes for Canadian provinces (A0-A9, B0) and federal Canada (Z4).
function isCanada(state: string | null) {
  return !!state && /^(A\d|B0|Z4)$/.test(state);
}

/** "AUSTIN, TX", "CALGARY, Canada", or "Non-US" for other EDGAR country codes. */
export function formatLocation(city: string | null, state: string | null) {
  const region = isUsState(state) ? state : isCanada(state) ? "Canada" : state ? "Non-US" : null;
  return [city, region].filter(Boolean).join(", ") || null;
}

/**
 * Splits free text like "Charlotte, NC", "Georgia", or "TX" into the city and
 * state code the geography matcher works with.
 */
export function parseLocation(text: string | null): { city: string | null; state: string | null } {
  const location = text?.trim();
  if (!location) return { city: null, state: null };

  const cityState = location.match(/^(.*?),\s*([A-Z]{2})\b/);
  if (cityState && cityState[2] in STATE_NAMES) {
    return { city: cityState[1].trim() || null, state: cityState[2] };
  }
  if (location in STATE_NAMES) return { city: null, state: location };

  const byName = Object.entries(STATE_NAMES).find(
    ([, name]) => name.toLowerCase() === location.toLowerCase(),
  );
  if (byName) return { city: null, state: byName[0] };
  return { city: location, state: null };
}

/**
 * Form D filings don't name the round, so stage is estimated from the raise.
 * Keep in sync with stage_for_amount in the scoutreach_phase1 migration.
 */
export function stageLabelForAmount(amount: number | null): string | null {
  if (amount === null) return null;
  if (amount < 5_000_000) return "Seed";
  if (amount < 20_000_000) return "Series A";
  return "Series B+";
}

/** Profile stage options a stage label could mean ("Series B+" spans several). */
export function stageCandidates(label: string | null): string[] {
  if (!label) return [];
  const series = label.match(/\bseries[\s-]?([a-h])\b/i)?.[1]?.toUpperCase();
  if (label.trim().toLowerCase() === "series b+") return ["Series B", "Series C", "Growth"];
  if (series) return series <= "C" ? [`Series ${series}`] : ["Late Stage", "Growth"];
  if (/\b(pre-)?seed\b/i.test(label)) return ["Seed"];
  if (/\bgrowth\b/i.test(label)) return ["Growth"];
  if (/\blate\b/i.test(label)) return ["Late Stage"];
  if (/\b(public|ipo)\b/i.test(label)) return ["Public"];
  return [];
}

function wholeWords(haystack: string, needle: string) {
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`).test(haystack);
}

export function geographyMatch(
  lead: Pick<MatchableLead, "city" | "state" | "remoteFriendly">,
  profile: SearchProfile,
): string | null {
  if (profile.allowRemote && lead.remoteFriendly) return "Remote-friendly";

  const city = lead.city?.toLowerCase() ?? "";
  const stateName = lead.state ? STATE_NAMES[lead.state]?.toLowerCase() : undefined;

  for (const geography of profile.geographies) {
    const preset = GEOGRAPHY_PRESETS[geography];
    if (preset?.international) {
      // The filing only tells us the company is outside the US, not where.
      if (lead.state && !isUsState(lead.state) && !isCanada(lead.state)) {
        return `Outside the US (${geography} unconfirmed)`;
      }
    } else if (preset) {
      const inState = !!lead.state && !!preset.states?.includes(lead.state);
      const inCity = !preset.cities || preset.cities.includes(city);
      if (inState && inCity) return `Location match: ${geography}`;
    } else {
      // Custom text: a city, a state name, or a state code.
      const text = geography.toLowerCase();
      if (
        (text === "canada" && isCanada(lead.state)) ||
        // Either contains the other as whole words ("Boulder" / "Boulder area").
        (city && (wholeWords(city, text) || wholeWords(text, city))) ||
        (stateName && text.includes(stateName)) ||
        lead.state?.toLowerCase() === text
      ) {
        return `Location match: ${geography}`;
      }
    }
  }
  return null;
}

const TECH_GROUPS = ["Other Technology", "Computers", "Telecommunications"];

const INDUSTRY_SIGNALS: Record<string, { groups?: string[]; name?: RegExp }> = {
  "AI/ML": { name: /\b(ai|intelligence|robot\w*|machine learning|neural)\b|\.ai\b|agentic/i },
  EdTech: { name: /\b(learn\w*|educat\w*|school\w*|academy|tutor\w*)\b/i },
  FinTech: {
    groups: ["Other Banking and Financial Services", "Insurance"],
    name: /\b(pay\w*|fintech|financ\w*|lend\w*|credit|wallet)\b/i,
  },
  Healthcare: {
    groups: [
      "Biotechnology", "Health Insurance", "Hospitals and Physicians", "Pharmaceuticals",
      "Other Health Care",
    ],
    name: /\b(health\w*|medic\w*|bio\w*|therapeutic\w*|pharma\w*|clinic\w*)\b/i,
  },
  SaaS: { groups: TECH_GROUPS },
  B2B: { groups: [...TECH_GROUPS, "Business Services"] },
  B2C: { groups: ["Retailing", "Restaurants"] },
  Climate: {
    groups: ["Energy Conservation", "Environmental Services", "Other Energy", "Electric Utilities"],
    name: /\b(solar|climate|carbon|clean\w*|fusion|battery|renewable\w*)\b/i,
  },
  "Developer Tools": { groups: TECH_GROUPS },
  Security: { name: /\b(secur\w*|cyber\w*|defense)\b/i },
};

export function industryMatch(
  lead: Pick<MatchableLead, "companyName" | "industry">,
  profile: SearchProfile,
): string | null {
  for (const industry of profile.industries) {
    const signal = INDUSTRY_SIGNALS[industry];
    if (signal) {
      if (signal.name?.test(lead.companyName)) return `Likely ${industry} (from company name)`;
      if (lead.industry && signal.groups?.includes(lead.industry)) {
        return `Possibly ${industry} (filed as "${lead.industry}")`;
      }
    } else {
      // Custom industry: look for the text in the name or the filing's industry group.
      const text = industry.toLowerCase();
      if (`${lead.companyName} ${lead.industry ?? ""}`.toLowerCase().includes(text)) {
        return `Mentions "${industry}"`;
      }
    }
  }
  return null;
}
