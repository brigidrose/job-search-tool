// Client-safe shapes and constants shared by the API routes and the UI.
// Kept separate from the generated Prisma client so client components
// never pull in database code. Dates arrive over JSON as ISO strings.

export const STATUSES = [
  "found",
  "applied",
  "outreach_sent",
  "response",
  "interview",
  "offer",
  "rejected",
  "no_response",
] as const;

export type Status = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<Status, string> = {
  found: "Found",
  applied: "Applied",
  outreach_sent: "Outreach sent",
  response: "Response received",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
  no_response: "No response",
};

export function isStatus(value: unknown): value is Status {
  return typeof value === "string" && (STATUSES as readonly string[]).includes(value);
}

export type SignalType = "formd" | "board_posting" | "funding" | "leadership" | "hn_hiring";

export const SIGNAL_LABELS: Record<SignalType, string> = {
  formd: "Recently funded",
  board_posting: "Role",
  funding: "Funding news",
  leadership: "Leadership hire",
  hn_hiring: "Hiring on HN",
};

export type EmailStatus = "verified" | "guessed" | "none";

export const CHANNELS = ["email", "linkedin", "other"] as const;
export type Channel = (typeof CHANNELS)[number];

export type SignalItem = {
  id: string;
  type: SignalType;
  title: string;
  sourceUrl: string;
  sourceDate: string | null;
  foundAt: string;
  // Postings: when the role left the board, and whether it fits the profile.
  closedAt: string | null;
  matches: boolean;
  details: {
    location?: string | null;
    remote?: boolean;
    salary?: string | null;
    provider?: string;
    totalOfferingAmount?: number | null;
    totalAmountSold?: number | null;
    dateOfFirstSale?: string | null;
    // News items: the outlet that published it.
    source?: string | null;
    // HN posts: the post's first line, as the company wrote it.
    summary?: string | null;
  } | null;
};

export type CompanySummary = {
  id: string;
  name: string;
  city: string | null;
  state: string | null;
  location: string | null;
  remote: boolean;
  stage: string | null;
  stageIsEstimate: boolean;
  domain: string | null;
  mailDomainOk: boolean | null;
  industry: string | null;
  openRoles: number | null;
  boardProvider: string | null;
  boardSlug: string | null;
  boardUrl: string | null;
  boardConfirmed: boolean;
  boardCheckedAt: string | null;
  careersUrl: string | null;
  // How ScoutReach found it: formd, hn, news, watchlist, manual, applied.
  discoveredVia: string | null;
};

export type TriageState = "new" | "saved" | "skipped";

export type RoleSummary = {
  title: string;
  url: string;
  location: string | null;
  remote: boolean;
  salary: string | null;
  postedAt: string | null;
};

// Quick facts the leads page filters on.
export type LeadTags = {
  remote: boolean;
  inRegion: boolean;
  stageFits: boolean;
  hasMatchingRole: boolean;
  recentlyFunded: boolean;
  noRolesYet: boolean;
};

export type LeadRow = {
  company: CompanySummary;
  // Newest first. Feed rows carry only the few they show; the company page has all.
  signals: SignalItem[];
  labels: string[];
  fit: FitScore;
  triage: { state: TriageState; skippedReason: string | null };
  contactCount: number;
  // The open role that fits the profile best, and how many other open roles.
  bestRole: RoleSummary | null;
  matchingRoles: number;
  otherRoles: number;
  // One line on why this company is worth a look now.
  whyNow: { text: string; date: string | null };
  tags: LeadTags;
  // Newest signal's found date; "new" means found since the last Today visit.
  latestFoundAt: string;
  isNew: boolean;
  foundThisWeek: boolean;
  // Nothing new in a while and no open matching role: kept out of the main tabs.
  stale: boolean;
};

export type ContactItem = {
  id: string;
  name: string;
  title: string | null;
  email: string | null;
  emailStatus: EmailStatus;
  reason: string | null;
  source: string;
  linkedinUrl: string | null;
};

// What a saved lead looked like when it was saved; later profile changes
// don't rewrite it.
export type LeadSnapshot = {
  title: string | null;
  locationType: "remote" | "onsite" | "unknown";
  location: string | null;
  stage: string | null;
  companySize: string | null;
  salary: string | null;
  reasons: string[];
};

export type TrackerRow = {
  id: string;
  company: CompanySummary;
  roleTitle: string | null;
  jobUrl: string | null;
  status: Status;
  fitScore: number;
  badge: FitBadge;
  reasons: string[];
  profileName: string | null;
  snapshot: LeadSnapshot | null;
  source: string | null;
  notes: string | null;
  savedAt: string | null;
  dateApplied: string | null;
  outreachCount: number;
  lastOutreachAt: string | null;
  nextFollowUpAt: string | null;
  // The latest save, application, status change, message or reply.
  lastUpdate: { at: string; text: string } | null;
};

export type OutreachItem = {
  id: string;
  opportunityId: string;
  company: { id: string; name: string };
  roleTitle: string | null;
  contact: { id: string; name: string; email: string | null } | null;
  channel: string;
  template: { id: string; name: string } | null;
  sentAt: string;
  responseAt: string | null;
  nextFollowUpAt: string | null;
  note: string | null;
};

export type CompanyDetail = {
  lead: LeadRow;
  contacts: ContactItem[];
  tracker: TrackerRow | null;
  outreach: OutreachItem[];
  principals: { name: string; relationships: string[] }[];
  phone: string | null;
  newsQuery: string | null;
  research: CompanyResearch | null;
  researchFetchedAt: string | null;
};

export type Template = {
  id: string;
  name: string;
  category: string;
  subject: string | null;
  body: string;
};

export type NewCompany = {
  name: string;
  domain?: string;
  roleTitle?: string;
  jobUrl?: string;
  location?: string;
  contactName?: string;
  contactEmail?: string;
  notes?: string;
};

export type CollectorStatus = {
  key: string;
  label: string;
  lastRunAt: string | null;
  lastOkAt: string | null;
  lastError: string | null;
  failingRuns: number;
  flagged: boolean;
};

export type FitBadge = "strong" | "good" | "fair" | "weak";

export type FitScore = { score: number; reasoning: string[]; badge: FitBadge };

export const FIT_LABELS: Record<FitBadge, string> = {
  strong: "Strong",
  good: "Good",
  fair: "Fair",
  weak: "Weak",
};

export type NewsItem = {
  title: string;
  url: string;
  source: string | null;
  date: string | null;
};

export type CompanyResearch = {
  companyName: string;
  funding: {
    summary: string;
    amount: number | null;
    date: string | null;
    round: string | null;
    investors: string[];
    source: "form_d" | "crunchbase" | "news";
    url: string | null;
  } | null;
  stage: { label: string; basis: string } | null;
  hiring_signals: {
    openPositions: number;
    relevantRoles: string[];
    provider: string;
    boardUrl: string;
  } | null;
  recent_news: NewsItem[];
  // Manual lookups, always present so a failed fetch never blocks the workflow.
  links: { linkedinJobs: string; google: string; googleNews: string; crunchbase: string };
  // Human-readable notes on sources that failed or were skipped.
  errors: string[];
  fetchedAt: string;
};

