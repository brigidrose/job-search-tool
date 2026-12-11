import type { Prisma } from "@/app/generated/prisma/client";
import { PROVIDERS } from "@/lib/collectors/boards";
import type { Db } from "@/lib/db";
import { formatLocation } from "@/lib/formd/match";
import { looksLikeFundName } from "@/lib/formd/filters";
import { badgeFor, nudgesFrom, scoreLead, type LeadFacts, type SkipNudges } from "@/lib/scoring";
import type { SearchProfile } from "@/lib/search-profile";
import { matchingTitle, matchTitle } from "@/lib/titles";
import type {
  CompanySummary,
  FitScore,
  LeadRow,
  LeadSnapshot,
  OutreachItem,
  RoleSummary,
  SignalItem,
  TrackerRow,
  TriageState,
} from "@/lib/types";
import { STATUS_LABELS } from "@/lib/types";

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
    careersUrl: c.careersUrl,
    discoveredVia: c.discoveredVia,
  };
}

const isRoleSignal = (s: { type: string }) => s.type === "board_posting" || s.type === "hn_hiring";
const isOpenRole = (s: SignalRow) => isRoleSignal(s) && !s.closedAt;
type Details = SignalItem["details"];

export function toSignalItem(s: SignalRow, profile: SearchProfile): SignalItem {
  return {
    id: s.id,
    type: s.type,
    title: s.title,
    sourceUrl: s.sourceUrl,
    sourceDate: iso(s.sourceDate),
    foundAt: s.foundAt.toISOString(),
    closedAt: iso(s.closedAt),
    matches: isRoleSignal(s) && matchTitle(s.title, profile).ok,
    details: s.details as Details,
  };
}

export function leadFacts(c: CompanyRow, signals: SignalRow[]): LeadFacts {
  const roles = signals.filter(isOpenRole).map((s) => {
    const d = s.details as Details;
    return { title: s.title, location: d?.location ?? null, remote: !!d?.remote };
  });
  return {
    companyName: c.name,
    roles,
    stage: c.stage,
    stageIsEstimate: c.stageIsEstimate,
    city: c.city,
    state: c.state,
    remote: c.remote,
    industry: c.industry,
  };
}

const DAY = 86_400_000;
const FUNDED_WINDOW_DAYS = 120;
// A lead with nothing new for this long, and no open matching role, is archived.
const STALE_AFTER_DAYS = 45;

const daysAgo = (d: Date, now: Date) => (now.getTime() - d.getTime()) / DAY;
const when = (s: SignalRow) => s.sourceDate ?? s.foundAt;

function money(amount: number) {
  const m = amount / 1_000_000;
  return `$${m >= 10 ? Math.round(m) : m.toFixed(1).replace(/\.0$/, "")}M`;
}

/** The single most useful reason to look at this company now. */
function whyNow(signals: SignalRow[], matching: SignalRow[]): LeadRow["whyNow"] {
  const news: { text: string; date: Date }[] = [];
  for (const s of signals) {
    const d = s.details as Details;
    if (s.type === "formd") {
      const amount = d?.totalOfferingAmount ?? d?.totalAmountSold;
      news.push({ text: amount ? `Raising ${money(amount)} (SEC filing)` : "New SEC funding filing", date: when(s) });
    } else if (s.type === "funding" || s.type === "leadership") {
      news.push({ text: s.title, date: when(s) });
    } else if (s.type === "hn_hiring" && !matching.includes(s)) {
      news.push({ text: "Posted in Hacker News Who's hiring", date: when(s) });
    }
  }
  news.sort((a, b) => b.date.getTime() - a.date.getTime());

  const role = matching[0];
  // A matching role wins unless the news is more than two weeks newer.
  if (role && (!news[0] || daysAgo(when(role), news[0].date) < 14)) {
    const more = matching.length > 1 ? ` (+${matching.length - 1} more)` : "";
    const verb = role.type === "hn_hiring" ? "Hiring on Hacker News for" : "Posted";
    return { text: `${verb} ${role.title}${more}`, date: when(role).toISOString() };
  }
  if (news[0]) return { text: news[0].text, date: news[0].date.toISOString() };
  return { text: "No news or open roles yet", date: null };
}

function toRole(s: SignalRow): RoleSummary {
  const d = s.details as Details;
  return {
    title: s.title,
    url: s.sourceUrl,
    location: d?.location ?? null,
    remote: !!d?.remote,
    salary: d?.salary ?? null,
    postedAt: iso(s.sourceDate),
  };
}

export function triageState(opp: LeadCompany["opportunity"]): LeadRow["triage"] {
  // Snoozing was removed; an old snooze no longer hides a lead.
  const state: TriageState = !opp ? "new" : opp.skippedReason ? "skipped" : opp.savedAt ? "saved" : "new";
  return { state, skippedReason: opp?.skippedReason ?? null };
}

type RowOptions = { since?: Date | null; nudges?: SkipNudges; full?: boolean; now?: Date };

export function toLeadRow(c: LeadCompany, profile: SearchProfile, options: RowOptions = {}): LeadRow {
  const now = options.now ?? new Date();
  const signals = c.signals;
  const open = signals.filter(isOpenRole);
  const matching = open.filter((s) => matchTitle(s.title, profile).ok);
  const fit = scoreLead(leadFacts(c, signals), profile, options.nudges);
  const triage = triageState(c.opportunity);
  const funded = signals.some(
    (s) => (s.type === "formd" || s.type === "funding") && daysAgo(when(s), now) <= FUNDED_WINDOW_DAYS,
  );
  const lastRelevant = [...matching, ...signals.filter((s) => !isRoleSignal(s))]
    .map((s) => s.foundAt)
    .sort((a, b) => b.getTime() - a.getTime())[0];
  // Postings that don't fit the profile don't make a lead "new".
  const latest = lastRelevant && lastRelevant > c.firstSeenAt ? lastRelevant : c.firstSeenAt;

  const labels: string[] = [];
  if (funded) labels.push("Recently funded");
  if (matching.length) labels.push(matching.length === 1 ? "1 matching role" : `${matching.length} matching roles`);
  else if (open.length === 0) labels.push("No roles yet");

  // Feed rows carry what the row shows: open matching roles and recent news.
  const shown = options.full
    ? signals
    : signals.filter((s) => (isRoleSignal(s) ? matching.includes(s) : true)).slice(0, 4);

  return {
    company: summarizeCompany(c),
    signals: shown.map((s) => toSignalItem(s, profile)),
    labels,
    fit,
    triage,
    contactCount: c._count.contacts,
    bestRole: matching[0] ? toRole(matching[0]) : null,
    matchingRoles: matching.length,
    otherRoles: open.length - matching.length,
    whyNow: whyNow(signals, matching),
    tags: {
      remote: c.remote || matching.some((s) => (s.details as Details)?.remote),
      inRegion: fit.reasoning.some((r) => /^(Location match|Remote-friendly|Outside the US)/.test(r)),
      stageFits: fit.reasoning.some((r) => /stage you target|Any stage/.test(r)),
      hasMatchingRole: matching.length > 0,
      recentlyFunded: funded,
      noRolesYet: open.length === 0,
    },
    latestFoundAt: latest.toISOString(),
    isNew: !!options.since && latest > options.since,
    foundThisWeek: daysAgo(c.firstSeenAt, now) <= 7 || (!!lastRelevant && daysAgo(lastRelevant, now) <= 7),
    stale:
      triage.state !== "saved" &&
      matching.length === 0 &&
      daysAgo(lastRelevant ?? c.firstSeenAt, now) > STALE_AFTER_DAYS,
  };
}

const byFit = (a: LeadRow, b: LeadRow) =>
  b.fit.score - a.fit.score || b.latestFoundAt.localeCompare(a.latestFoundAt);

/** Counts skip reasons so ranking leans away from what the user keeps skipping. */
export async function loadNudges(db: Db) {
  const skipped = await db.opportunity.findMany({
    where: { skippedReason: { not: null } },
    select: { skippedReason: true },
  });
  return nudgesFrom(skipped.map((o) => o.skippedReason));
}

/** A Form D company whose name reads as a bank or fund, with nothing else going for it. */
function isFinancialVehicle(c: LeadCompany) {
  return !c.opportunity && c.signals.every((s) => s.type === "formd") && looksLikeFundName(c.name);
}

/**
 * Every lead the leads page can show, ranked by fit. The page splits them
 * into tabs and filters on the client. Nothing is hidden by score.
 */
export async function loadLeads(db: Db, profile: SearchProfile) {
  const [companies, state, nudges] = await Promise.all([
    db.company.findMany({
      where: { OR: [{ signals: { some: {} } }, { opportunity: { isNot: null } }] },
      include: leadInclude,
    }),
    db.appState.findUnique({ where: { id: 1 } }),
    loadNudges(db),
  ]);
  const since = state?.todaySince ?? null;
  return {
    leads: companies
      .filter((c) => !isFinancialVehicle(c))
      .map((c) => toLeadRow(c, profile, { since, nudges }))
      .sort(byFit),
    nudges,
    lastDiscoverAt: iso(state?.lastDiscoverAt),
  };
}

const TODAY_SESSION_MS = 30 * 60_000;
const FIRST_VISIT_LOOKBACK_MS = 7 * DAY;
const TODAY_LEADS = 3;
const TODAY_REMINDERS = 5;
const TODAY_ACTIVITY = 12;
// A saved or applied-to company with no message after this long gets a nudge.
const NUDGE_AFTER_DAYS = 3;
// Older saves and applications don't nudge; they'd bury this week's.
const NUDGE_WINDOW_DAYS = 30;

/** Moves Today's "since" forward when a new visit starts (30+ minutes after the last). */
async function todaySince(db: Db, now: Date) {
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
  return { since, lastDiscoverAt: state?.lastDiscoverAt ?? null };
}

/** Something on Today that asks for a next step. */
export type TodayReminder = {
  company: CompanySummary;
  opportunityId: string;
  roleTitle: string | null;
  // message: a note with no reply. applied / saved: no note sent yet.
  kind: "message" | "applied" | "saved";
  outreachId: string | null;
  contact: { id: string; name: string; email: string | null } | null;
  // When they sent the note, applied, or saved.
  since: string | null;
};

/** One thing that happened in the last week, newest first. */
export type TodayActivity = {
  key: string;
  at: string;
  company: { id: string; name: string };
  kind: "saved" | "applied" | "message" | "reply" | "status" | "roles" | "news";
  text: string;
};

export type WeekSummary = { saved: number; applied: number; messages: number; replies: number };

const contactSelect = { select: { id: true, name: true, email: true } } as const;

/** Reminders: notes with no reply that are due, then saved or applied-to companies nobody has heard from. */
async function loadReminders(db: Db, now: Date) {
  const nudgeBefore = new Date(now.getTime() - NUDGE_AFTER_DAYS * DAY);
  const nudgeAfter = new Date(now.getTime() - NUDGE_WINDOW_DAYS * DAY);
  const [dueOutreach, quiet] = await Promise.all([
    db.outreachRecord.findMany({
      where: { nextFollowUpAt: { lte: now }, responseAt: null, opportunity: { skippedReason: null } },
      include: { opportunity: { include: { company: true } }, contact: contactSelect },
      orderBy: { nextFollowUpAt: "asc" },
    }),
    db.opportunity.findMany({
      where: {
        savedAt: { not: null },
        skippedReason: null,
        status: { in: ["found", "applied"] },
        outreach: { none: {} },
        OR: [
          { followUpAt: { lte: now } },
          { followUpAt: null, dateApplied: { lte: nudgeBefore, gte: nudgeAfter } },
          { followUpAt: null, dateApplied: null, savedAt: { lte: nudgeBefore, gte: nudgeAfter } },
        ],
      },
      include: { company: true },
      orderBy: [{ fitScore: { sort: "desc", nulls: "last" } }, { savedAt: "desc" }],
    }),
  ]);
  const reminders: TodayReminder[] = [
    ...dueOutreach.map((r) => ({
      company: summarizeCompany(r.opportunity.company),
      opportunityId: r.opportunityId,
      roleTitle: r.opportunity.roleTitle,
      kind: "message" as const,
      outreachId: r.id,
      contact: r.contact,
      since: r.sentAt.toISOString(),
    })),
    ...quiet.map((o) => ({
      company: summarizeCompany(o.company),
      opportunityId: o.id,
      roleTitle: o.roleTitle,
      kind: o.dateApplied ? ("applied" as const) : ("saved" as const),
      outreachId: null,
      contact: null,
      since: iso(o.dateApplied ?? o.savedAt),
    })),
  ];
  return { reminders: reminders.slice(0, TODAY_REMINDERS), moreReminders: Math.max(0, reminders.length - TODAY_REMINDERS) };
}

/** What happened in the last week: their own steps, then news and new roles at saved companies. */
async function loadActivity(db: Db, profile: SearchProfile, now: Date) {
  const weekAgo = new Date(now.getTime() - 7 * DAY);
  const [opps, messages, statusChanges, signals] = await Promise.all([
    db.opportunity.findMany({
      where: { skippedReason: null, OR: [{ savedAt: { gte: weekAgo } }, { dateApplied: { gte: weekAgo } }] },
      include: { company: { select: { id: true, name: true } } },
    }),
    db.outreachRecord.findMany({
      where: { OR: [{ sentAt: { gte: weekAgo } }, { responseAt: { gte: weekAgo } }] },
      include: { opportunity: { include: { company: { select: { id: true, name: true } } } }, contact: contactSelect },
    }),
    db.activity.findMany({
      where: { createdAt: { gte: weekAgo } },
      include: { company: { select: { id: true, name: true, opportunity: { select: { dateApplied: true } } } } },
    }),
    db.signal.findMany({
      where: {
        foundAt: { gte: weekAgo },
        closedAt: null,
        type: { in: ["board_posting", "hn_hiring", "funding", "leadership"] },
        company: { opportunity: { savedAt: { not: null }, skippedReason: null } },
      },
      include: { company: { select: { id: true, name: true, opportunity: { select: { savedAt: true } } } } },
    }),
  ]);

  const items: TodayActivity[] = [];
  const summary: WeekSummary = { saved: 0, applied: 0, messages: 0, replies: 0 };
  const at = (d: Date) => d.toISOString();

  for (const o of opps) {
    // "I just applied" saves and applies at once; show only the application.
    const savedWithApply = o.savedAt && o.dateApplied && Math.abs(o.dateApplied.getTime() - o.savedAt.getTime()) < 60_000;
    if (o.savedAt && o.savedAt >= weekAgo && !savedWithApply) {
      summary.saved++;
      items.push({ key: `saved-${o.id}`, at: at(o.savedAt), company: o.company, kind: "saved", text: `You saved ${o.company.name}` });
    }
    if (o.dateApplied && o.dateApplied >= weekAgo) {
      summary.applied++;
      const role = o.roleTitle && !/^tbd\b/i.test(o.roleTitle) ? ` for ${o.roleTitle}` : "";
      items.push({
        key: `applied-${o.id}`,
        at: at(o.dateApplied),
        company: o.company,
        kind: "applied",
        text: `You applied${role} at ${o.company.name}`,
      });
    }
  }
  for (const r of messages) {
    const company = r.opportunity.company;
    const who = r.contact ? `${r.contact.name} at ${company.name}` : company.name;
    if (r.sentAt >= weekAgo) {
      summary.messages++;
      items.push({
        key: `message-${r.id}`,
        at: at(r.sentAt),
        company,
        kind: "message",
        text: r.note === "Follow-up" ? `You followed up with ${who}` : `You wrote to ${who}`,
      });
    }
    if (r.responseAt && r.responseAt >= weekAgo) {
      summary.replies++;
      items.push({ key: `reply-${r.id}`, at: at(r.responseAt), company, kind: "reply", text: `${who} replied` });
    }
  }
  for (const a of statusChanges) {
    // An application already shows as "You applied".
    const applied = a.company.opportunity?.dateApplied;
    if (a.status === "applied" && applied && Math.abs(applied.getTime() - a.createdAt.getTime()) < 60_000) continue;
    const company = { id: a.company.id, name: a.company.name };
    items.push({
      key: `status-${a.id}`,
      at: at(a.createdAt),
      company,
      kind: "status",
      text: `You marked ${company.name} as ${STATUS_LABELS[a.status]}`,
    });
  }

  // News and new roles found after the company was saved. Roles are grouped per company.
  const roles = new Map<string, { company: { id: string; name: string }; titles: string[]; at: Date }>();
  for (const s of signals) {
    const savedAt = s.company.opportunity?.savedAt;
    if (!savedAt || s.foundAt <= savedAt) continue;
    const company = { id: s.company.id, name: s.company.name };
    if (isRoleSignal(s)) {
      if (!matchingTitle(s.title, profile)) continue;
      const entry = roles.get(company.id) ?? { company, titles: [], at: s.foundAt };
      entry.titles.push(s.title);
      if (s.foundAt > entry.at) entry.at = s.foundAt;
      roles.set(company.id, entry);
    } else {
      items.push({ key: `news-${s.id}`, at: at(s.foundAt), company, kind: "news", text: `News about ${company.name}: ${s.title}` });
    }
  }
  for (const r of roles.values()) {
    items.push({
      key: `roles-${r.company.id}`,
      at: at(r.at),
      company: r.company,
      kind: "roles",
      text:
        r.titles.length === 1
          ? `${r.company.name} posted a new role that matches: ${r.titles[0]}`
          : `${r.company.name} posted ${r.titles.length} new roles that match your search`,
    });
  }

  items.sort((a, b) => b.at.localeCompare(a.at));
  return { activity: items.slice(0, TODAY_ACTIVITY), moreActivity: Math.max(0, items.length - TODAY_ACTIVITY), week: summary };
}

/**
 * Today, in order: the best new leads, then "This week": reminders that ask
 * for a next step, and what happened in the last seven days.
 */
export async function loadToday(db: Db, profile: SearchProfile) {
  const now = new Date();
  const { since, lastDiscoverAt } = await todaySince(db, now);
  const nudges = await loadNudges(db);

  // Best new leads: untriaged, found since the last visit (or the last two days).
  const recent = new Date(Math.min(since.getTime(), now.getTime() - 2 * DAY));
  const fresh = await db.company.findMany({
    where: {
      signals: { some: { foundAt: { gt: recent } } },
      OR: [{ opportunity: null }, { opportunity: { savedAt: null, skippedReason: null } }],
    },
    include: leadInclude,
  });
  const newLeads = fresh
    .filter((c) => !isFinancialVehicle(c))
    .map((c) => toLeadRow(c, profile, { since, nudges, now }))
    .filter((r) => !r.stale && new Date(r.latestFoundAt) > recent)
    .sort(byFit);

  const [reminders, activity] = await Promise.all([loadReminders(db, now), loadActivity(db, profile, now)]);

  return {
    since: since.toISOString(),
    lastDiscoverAt: iso(lastDiscoverAt),
    newLeads: newLeads.slice(0, TODAY_LEADS),
    moreNewLeads: Math.max(0, newLeads.length - TODAY_LEADS),
    ...reminders,
    ...activity,
  };
}

function snapshotFor(c: LeadCompany, fit: FitScore, profile: SearchProfile): LeadSnapshot {
  const postings = c.signals.filter(isOpenRole);
  const role = postings.find((s) => matchingTitle(s.title, profile)) ?? postings[0] ?? null;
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
  const role = c.signals.find((s) => isRoleSignal(s) && s.title === snapshot.title);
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
    lastUpdate: lastUpdate(o),
  };
}

/** The most recent thing that happened on a tracked company, for the Outreach page. */
function lastUpdate(o: TrackerOpp): TrackerRow["lastUpdate"] {
  const events: { at: Date | null; text: string }[] = [
    { at: o.savedAt, text: "Saved" },
    { at: o.dateApplied, text: "Applied" },
    { at: o.statusChangedAt, text: STATUS_LABELS[o.status] },
    ...o.outreach.flatMap((r) => [
      { at: r.sentAt, text: r.note === "Follow-up" ? "Followed up" : "Message sent" },
      { at: r.responseAt, text: "Got a reply" },
    ]),
  ];
  const latest = events
    .filter((e): e is { at: Date; text: string } => !!e.at)
    .sort((a, b) => b.at.getTime() - a.at.getTime())[0];
  return latest ? { at: latest.at.toISOString(), text: latest.text } : null;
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
    if (facts.roles.length === 0 && o.roleTitle && !/^tbd\b/i.test(o.roleTitle)) {
      facts.roles = [{ title: o.roleTitle, location: null, remote: false }];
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
