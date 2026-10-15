import type { Prisma } from "@/app/generated/prisma/client";
import { PROVIDERS } from "@/lib/collectors/boards";
import type { Db } from "@/lib/db";
import { formatLocation } from "@/lib/formd/match";
import { badgeFor, matchingTitle, scoreLead, type LeadFacts } from "@/lib/scoring";
import type { SearchProfile } from "@/lib/search-profile";
import type {
  CompanySummary,
  FitScore,
  LeadRow,
  LeadSnapshot,
  OutreachItem,
  SignalItem,
  TrackerRow,
  TriageState,
} from "@/lib/types";

// Builds what the feed, Today, tracker, and company page show from the
// company model. Unsaved leads are scored live against the profile; saved
// leads keep the score and snapshot written when they were saved.

export const leadInclude = {
  signals: { orderBy: { foundAt: "desc" } },
  opportunity: true,
  _count: { select: { contacts: true } },
} satisfies Prisma.CompanyInclude;

type LeadCompany = Prisma.CompanyGetPayload<{ include: typeof leadInclude }>;
type CompanyRow = Prisma.CompanyGetPayload<object>;
type SignalRow = LeadCompany["signals"][number];

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

export function summarizeCompany(c: CompanyRow): CompanySummary {
  return {
    id: c.id,
    name: c.name,
    city: c.city,
    state: c.state,
    location: formatLocation(c.city, c.state),
    remote: c.remote,
    stage: c.stage,
    stageIsEstimate: c.stageIsEstimate,
    domain: c.domain,
    mailDomainOk: c.mailDomainOk,
    industry: c.industry,
    openRoles: c.openRoles,
    boardProvider: c.boardProvider,
    boardSlug: c.boardSlug,
    boardUrl: c.boardProvider && c.boardSlug ? PROVIDERS[c.boardProvider].boardUrl(c.boardSlug) : null,
    boardConfirmed: c.boardConfirmed,
    boardCheckedAt: iso(c.boardCheckedAt),
  };
}

export function toSignalItem(s: SignalRow): SignalItem {
  return {
    id: s.id,
    type: s.type,
    title: s.title,
    sourceUrl: s.sourceUrl,
    sourceDate: iso(s.sourceDate),
    foundAt: s.foundAt.toISOString(),
    details: s.details as SignalItem["details"],
  };
}

export function leadFacts(c: CompanyRow, signals: SignalRow[]): LeadFacts {
  const postings = signals.filter((s) => s.type === "board_posting");
  return {
    companyName: c.name,
    roleTitles: postings.map((s) => s.title),
    stage: c.stage,
    stageIsEstimate: c.stageIsEstimate,
    city: c.city,
    state: c.state,
    remote: c.remote || postings.some((s) => (s.details as SignalItem["details"])?.remote),
    industry: c.industry,
  };
}

function labelsFor(signals: SignalRow[]) {
  const labels: string[] = [];
  const postings = signals.filter((s) => s.type === "board_posting").length;
  if (signals.some((s) => s.type === "formd")) labels.push("Recently funded");
  if (postings) labels.push(postings === 1 ? "1 matching role" : `${postings} matching roles`);
  // "Companies to watch": funded, no roles yet. Users can still reach out early.
  else labels.push("No roles yet");
  return labels;
}

export function triageState(
  opp: LeadCompany["opportunity"],
  now = new Date(),
): LeadRow["triage"] {
  const snoozed = opp?.snoozedUntil && opp.snoozedUntil > now ? opp.snoozedUntil : null;
  const state: TriageState = !opp
    ? "new"
    : opp.skippedReason
      ? "skipped"
      : snoozed
        ? "snoozed"
        : opp.savedAt
          ? "saved"
          : "new"; // a snooze that has run out
  return {
    state,
    skippedReason: opp?.skippedReason ?? null,
    snoozedUntil: iso(snoozed),
  };
}

export function toLeadRow(c: LeadCompany, profile: SearchProfile, since: Date | null): LeadRow {
  const latest = c.signals[0]?.foundAt ?? c.firstSeenAt;
  return {
    company: summarizeCompany(c),
    signals: c.signals.map(toSignalItem),
    labels: labelsFor(c.signals),
    fit: scoreLead(leadFacts(c, c.signals), profile),
    triage: triageState(c.opportunity),
    contactCount: c._count.contacts,
    latestFoundAt: latest.toISOString(),
    isNew: !!since && latest > since,
  };
}

const byFit = (a: LeadRow, b: LeadRow) =>
  b.fit.score - a.fit.score || b.latestFoundAt.localeCompare(a.latestFoundAt);

export type FeedView = "new" | "snoozed" | "skipped";

/** The signals feed: leads to triage, ranked by fit. Nothing is filtered by score. */
export async function loadFeed(db: Db, profile: SearchProfile, view: FeedView) {
  const now = new Date();
  const where: Prisma.CompanyWhereInput =
    view === "skipped"
      ? { opportunity: { skippedReason: { not: null } } }
      : view === "snoozed"
        ? { opportunity: { snoozedUntil: { gt: now }, skippedReason: null } }
        : {
            signals: { some: {} },
            OR: [
              { opportunity: null },
              // Snoozes that ran out come back.
              { opportunity: { savedAt: null, skippedReason: null, snoozedUntil: { lte: now } } },
            ],
          };
  const companies = await db.company.findMany({ where, include: leadInclude });
  const state = await db.appState.findUnique({ where: { id: 1 } });
  return companies.map((c) => toLeadRow(c, profile, state?.todaySince ?? null)).sort(byFit);
}

const TODAY_SESSION_MS = 30 * 60_000;
const FIRST_VISIT_LOOKBACK_MS = 3 * 86_400_000;

/**
 * Today: leads found since the last visit, plus new signals at companies
 * already being tracked. A visit more than 30 minutes after the previous one
 * starts a new "since", so reloading during a session shows the same list.
 */
export async function loadToday(db: Db, profile: SearchProfile) {
  const now = new Date();
  const state = await db.appState.findUnique({ where: { id: 1 } });
  let since = state?.todaySince ?? new Date(now.getTime() - FIRST_VISIT_LOOKBACK_MS);
  if (!state?.lastTodayVisitAt || now.getTime() - state.lastTodayVisitAt.getTime() > TODAY_SESSION_MS) {
    since = state?.lastTodayVisitAt ?? since;
  }
  await db.appState.upsert({
    where: { id: 1 },
    update: { lastTodayVisitAt: now, todaySince: since },
    create: { id: 1, lastTodayVisitAt: now, todaySince: since },
  });

  const companies = await db.company.findMany({
    where: { signals: { some: { foundAt: { gt: since } } } },
    include: leadInclude,
  });
  const rows = companies.map((c) => toLeadRow(c, profile, since));
  return {
    since: since.toISOString(),
    newLeads: rows.filter((r) => r.triage.state === "new").sort(byFit),
    trackedUpdates: rows.filter((r) => r.triage.state === "saved").sort(byFit),
  };
}

function snapshotFor(c: LeadCompany, fit: FitScore, profile: SearchProfile): LeadSnapshot {
  const postings = c.signals.filter((s) => s.type === "board_posting");
  const role =
    postings.find((s) => matchingTitle(s.title, profile.jobTitles)) ?? postings[0] ?? null;
  const details = role?.details as SignalItem["details"];
  const remote = details?.remote ?? c.remote;
  return {
    title: role?.title ?? null,
    locationType: remote ? "remote" : details?.location || c.city ? "onsite" : "unknown",
    location: details?.location ?? formatLocation(c.city, c.state),
    stage: c.stage ? `${c.stage}${c.stageIsEstimate ? " (est.)" : ""}` : null,
    // No current source reports headcount.
    companySize: null,
    salary: details?.salary ?? null,
    reasons: fit.reasoning,
  };
}

/** Saves a lead into the tracker, freezing its score and details as of now. */
export async function saveLead(db: Db, companyId: string, profile: SearchProfile) {
  const c = await db.company.findUniqueOrThrow({ where: { id: companyId }, include: leadInclude });
  const fit = scoreLead(leadFacts(c, c.signals), profile);
  const snapshot = snapshotFor(c, fit, profile);
  const role = c.signals.find((s) => s.type === "board_posting" && s.title === snapshot.title);
  const data = {
    savedAt: c.opportunity?.savedAt ?? new Date(),
    skippedReason: null,
    snoozedUntil: null,
    fitScore: fit.score,
    reasons: fit.reasoning,
    profileName: profile.name,
    snapshot: snapshot as unknown as Prisma.InputJsonValue,
    roleTitle: c.opportunity?.roleTitle ?? snapshot.title,
    jobUrl: c.opportunity?.jobUrl ?? role?.sourceUrl ?? null,
    source: c.opportunity?.source ?? c.signals[0]?.type ?? "manual",
  };
  return db.opportunity.upsert({
    where: { companyId },
    update: data,
    create: { companyId, ...data },
  });
}

export const trackerInclude = {
  company: { include: { signals: { orderBy: { foundAt: "desc" } } } },
  outreach: { orderBy: { sentAt: "desc" } },
} satisfies Prisma.OpportunityInclude;

type TrackerOpp = Prisma.OpportunityGetPayload<{ include: typeof trackerInclude }>;

export function toTrackerRow(o: TrackerOpp): TrackerRow {
  const pending = o.outreach
    .filter((r) => r.nextFollowUpAt && !r.responseAt)
    .map((r) => r.nextFollowUpAt!)
    .sort((a, b) => a.getTime() - b.getTime());
  const score = o.fitScore ?? 0;
  return {
    id: o.id,
    company: summarizeCompany(o.company),
    roleTitle: o.roleTitle,
    jobUrl: o.jobUrl,
    status: o.status,
    fitScore: score,
    badge: badgeFor(score),
    reasons: (o.reasons as string[] | null) ?? [],
    profileName: o.profileName,
    snapshot: o.snapshot as LeadSnapshot | null,
    source: o.source,
    notes: o.notes,
    savedAt: iso(o.savedAt),
    dateApplied: iso(o.dateApplied),
    outreachCount: o.outreach.length,
    lastOutreachAt: iso(o.outreach[0]?.sentAt),
    nextFollowUpAt: iso(pending[0]),
  };
}

/**
 * Rows saved before scores were stored (e.g. migrated data) get their score
 * and snapshot written the first time they're read.
 */
async function backfillScores(db: Db, opps: TrackerOpp[], profile: SearchProfile) {
  for (const o of opps.filter((o) => o.fitScore === null)) {
    const c = await db.company.findUniqueOrThrow({ where: { id: o.companyId }, include: leadInclude });
    const facts = leadFacts(c, c.signals);
    // The tracked role counts as a known role when no postings are on file,
    // unless it's a placeholder like "TBD (Form D lead)".
    if (facts.roleTitles.length === 0 && o.roleTitle && !/^tbd\b/i.test(o.roleTitle)) {
      facts.roleTitles = [o.roleTitle];
    }
    const fit = scoreLead(facts, profile);
    const snapshot = { ...snapshotFor(c, fit, profile), title: o.roleTitle };
    await db.opportunity.update({
      where: { id: o.id },
      data: {
        fitScore: fit.score,
        reasons: fit.reasoning,
        profileName: profile.name,
        snapshot: snapshot as unknown as Prisma.InputJsonValue,
      },
    });
    o.fitScore = fit.score;
    o.reasons = fit.reasoning;
    o.profileName = profile.name;
    o.snapshot = snapshot as unknown as Prisma.JsonValue;
  }
}

/** Saved leads, best fit first. */
export async function loadTracker(db: Db, profile: SearchProfile) {
  const opps = await db.opportunity.findMany({
    where: { savedAt: { not: null }, skippedReason: null },
    include: trackerInclude,
  });
  await backfillScores(db, opps, profile);
  return opps.map(toTrackerRow).sort((a, b) => b.fitScore - a.fitScore);
}

export async function loadTrackerRow(db: Db, companyId: string, profile: SearchProfile) {
  const opp = await db.opportunity.findUnique({ where: { companyId }, include: trackerInclude });
  if (!opp || !opp.savedAt || opp.skippedReason) return null;
  await backfillScores(db, [opp], profile);
  return toTrackerRow(opp);
}

export const outreachInclude = {
  opportunity: { include: { company: { select: { id: true, name: true } } } },
  contact: { select: { id: true, name: true, email: true } },
  template: { select: { id: true, name: true } },
} satisfies Prisma.OutreachRecordInclude;

export function toOutreachItem(
  r: Prisma.OutreachRecordGetPayload<{ include: typeof outreachInclude }>,
): OutreachItem {
  return {
    id: r.id,
    opportunityId: r.opportunityId,
    company: r.opportunity.company,
    roleTitle: r.opportunity.roleTitle,
    contact: r.contact,
    channel: r.channel,
    template: r.template,
    sentAt: r.sentAt.toISOString(),
    responseAt: iso(r.responseAt),
    nextFollowUpAt: iso(r.nextFollowUpAt),
    note: r.note,
  };
}
