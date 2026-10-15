import type { Prisma } from "@/app/generated/prisma/client";
import { demoDb, ownerDb, type Db } from "@/lib/db";
import { DEFAULT_TEMPLATES } from "@/lib/default-templates";
import { saveLead } from "@/lib/leads";
import { getSearchProfile } from "@/lib/search-profile-server";
import type { CompanyResearch, Status } from "@/lib/types";

// The visitor demo: a separate copy of the tables holding fictional sample
// companies plus the real, public Form D companies. Visitors can edit it
// freely; it is rebuilt from scratch every hour so nothing they do lasts.
// Nothing the owner has done is copied: no saved leads, notes, contacts the
// owner added, research, or job boards.

export const DEMO_RESET_MINUTES = 60;
// Limits that keep a shared public sandbox from being filled up or used to
// make this server send unlimited outside requests.
export const DEMO_MAX_OPPORTUNITIES = 60;
export const DEMO_MAX_RESEARCH_PER_HOUR = 30;

const DAY = 86_400_000;

type Sample = {
  name: string;
  domain: string;
  city: string | null;
  state: string | null;
  remote: boolean;
  stage: string;
  role: { title: string; location: string; remote: boolean; daysAgo: number; salary?: string };
  contact: { name: string; title: string; verified: boolean };
  // How far the sample lead has gone; null = still in the feed.
  progress:
    | null
    | { skipped: string }
    | {
        status: Status;
        outreach: { daysAgo: number; replied?: boolean; followUpInDays?: number }[];
      };
  headline?: string;
};

// Fictional companies. Their domains use .example, which can't receive mail.
const SAMPLES: Sample[] = [
  {
    name: "Northlight Health",
    domain: "northlight-health.example",
    city: "Atlanta",
    state: "GA",
    remote: false,
    stage: "Series B",
    role: {
      title: "Senior Product Manager, Remote Monitoring",
      location: "Atlanta, GA",
      remote: false,
      daysAgo: 12,
      salary: "USD 165,000–190,000 per year",
    },
    contact: { name: "Dana Whitfield", title: "VP of Product", verified: true },
    progress: { status: "interview", outreach: [{ daysAgo: 10, replied: true }] },
    headline: "Northlight Health raises $28M Series B to expand remote monitoring",
  },
  {
    name: "Tidewater Robotics",
    domain: "tidewater-robotics.example",
    city: null,
    state: null,
    remote: true,
    stage: "Series A",
    role: { title: "Technical Program Manager", location: "Remote, US", remote: true, daysAgo: 6 },
    contact: { name: "Marcus Oyelaran", title: "VP of Engineering", verified: false },
    progress: { status: "outreach_sent", outreach: [{ daysAgo: 5, followUpInDays: 2 }] },
  },
  {
    name: "Cobalt Ledger",
    domain: "cobalt-ledger.example",
    city: "New York",
    state: "NY",
    remote: false,
    stage: "Series C",
    role: { title: "Product Manager, Payments", location: "New York, NY", remote: false, daysAgo: 8 },
    contact: { name: "Priya Raman", title: "Head of Product", verified: false },
    progress: { status: "applied", outreach: [] },
  },
  {
    name: "Brightloop Learning",
    domain: "brightloop.example",
    city: "Raleigh",
    state: "NC",
    remote: false,
    stage: "Seed",
    role: { title: "Senior TPM", location: "Raleigh, NC", remote: false, daysAgo: 4 },
    contact: { name: "Elena Kovacs", title: "Chief Operating Officer", verified: true },
    progress: { status: "response", outreach: [{ daysAgo: 3, replied: true }] },
  },
  {
    name: "Harborview Analytics",
    domain: "harborview.example",
    city: "Charlotte",
    state: "NC",
    remote: false,
    stage: "Series A",
    role: { title: "Product Manager", location: "Charlotte, NC", remote: false, daysAgo: 30 },
    contact: { name: "Jordan Ames", title: "Director of Product", verified: false },
    progress: { status: "rejected", outreach: [{ daysAgo: 27, replied: true }] },
  },
  {
    name: "Fernway Logistics",
    domain: "fernway.example",
    city: "Chicago",
    state: "IL",
    remote: false,
    stage: "Series A",
    role: { title: "Program Manager, Operations", location: "Chicago, IL", remote: false, daysAgo: 1 },
    contact: { name: "Tom Bellamy", title: "COO", verified: false },
    progress: null,
  },
  {
    name: "Quillstack",
    domain: "quillstack.example",
    city: null,
    state: null,
    remote: true,
    stage: "Series A",
    role: { title: "Product Marketing Manager", location: "Remote", remote: true, daysAgo: 9 },
    contact: { name: "Sasha Lindqvist", title: "CMO", verified: false },
    progress: { skipped: "Marketing role, not product" },
  },
];

function sampleResearch(s: Sample, now: Date): CompanyResearch {
  const q = encodeURIComponent(s.name);
  return {
    companyName: s.name,
    funding: null,
    stage: { label: s.stage, basis: "Sample data" },
    hiring_signals: null,
    recent_news: s.headline
      ? [
          {
            title: s.headline,
            url: "https://example.com/",
            source: "Sample data",
            date: new Date(now.getTime() - 10 * DAY).toISOString(),
          },
        ]
      : [],
    links: {
      linkedinJobs: `https://www.linkedin.com/jobs/search/?keywords=${q}`,
      google: `https://www.google.com/search?q=${q}+company+funding+careers`,
      googleNews: `https://news.google.com/search?q=%22${q}%22`,
      crunchbase: `https://www.crunchbase.com/textsearch?q=${q}`,
    },
    errors: [],
    fetchedAt: now.toISOString(),
  };
}

/** Rebuilds the demo from scratch. */
export async function resetDemo() {
  const now = new Date();

  // Public Form D data from the owner's copy: filings, their companies, and
  // the executives named on them.
  const [leads, scanDays, formdSignals] = await Promise.all([
    ownerDb.formDLead.findMany({ where: { companyId: { not: null } } }),
    ownerDb.formDScanDay.findMany(),
    ownerDb.signal.findMany({ where: { type: "formd" } }),
  ]);
  const companyIds = [...new Set(formdSignals.map((s) => s.companyId))];
  const [companies, formdContacts] = await Promise.all([
    ownerDb.company.findMany({ where: { id: { in: companyIds } } }),
    ownerDb.contact.findMany({ where: { companyId: { in: companyIds }, source: "form_d" } }),
  ]);
  // The filing's own guessed domain, not anything the owner typed in.
  const filingDomain = new Map(leads.map((l) => [l.companyId, l.guessedDomain]));

  await demoDb.$transaction([
    demoDb.outreachRecord.deleteMany(),
    demoDb.opportunity.deleteMany(),
    demoDb.contact.deleteMany(),
    demoDb.signal.deleteMany(),
    demoDb.formDLead.deleteMany(),
    demoDb.company.deleteMany(),
    demoDb.template.deleteMany(),
    demoDb.searchProfile.deleteMany(),
    demoDb.formDScanDay.deleteMany(),
    demoDb.appState.deleteMany(),
    demoDb.company.createMany({
      data: companies.map((c) => {
        const domain = filingDomain.get(c.id) ?? null;
        return {
          id: c.id,
          name: c.name,
          normalizedName: c.normalizedName,
          domain,
          mailDomainOk: domain ? true : null,
          stage: c.stage,
          stageIsEstimate: true,
          city: c.city,
          state: c.state,
          industry: c.industry,
          firstSeenAt: c.firstSeenAt,
        };
      }),
    }),
    demoDb.signal.createMany({
      data: formdSignals.map((s) => ({
        ...s,
        firstViewedAt: null,
        details: s.details as Prisma.InputJsonValue,
      })),
    }),
    demoDb.contact.createMany({
      data: formdContacts.map((c) => {
        const hasDomain = !!filingDomain.get(c.companyId);
        return {
          ...c,
          email: hasDomain ? c.email : null,
          emailStatus: hasDomain && c.email ? c.emailStatus : "none",
          linkedinUrl: null,
        };
      }),
    }),
    demoDb.formDLead.createMany({
      data: leads.map((l) => ({
        ...l,
        principals: l.principals as Prisma.InputJsonValue,
        suggestedEmails: l.suggestedEmails as Prisma.InputJsonValue,
      })),
    }),
    demoDb.formDScanDay.createMany({ data: scanDays }),
    demoDb.template.createMany({ data: DEFAULT_TEMPLATES }),
    demoDb.demoState.upsert({
      where: { id: 1 },
      update: { lastResetAt: now },
      create: { id: 1, lastResetAt: now },
    }),
  ]);

  await seedSamples(demoDb, now);
}

async function seedSamples(db: Db, now: Date) {
  const profile = await getSearchProfile(db);
  const coldTemplate = (await db.template.findFirst({ where: { name: { startsWith: "Cold" } } }))?.id ?? null;

  for (const s of SAMPLES) {
    const posted = new Date(now.getTime() - s.role.daysAgo * DAY);
    const company = await db.company.create({
      data: {
        name: s.name,
        normalizedName: s.name.toLowerCase().replace(/[^a-z0-9]/g, ""),
        domain: s.domain,
        mailDomainOk: true,
        stage: s.stage,
        stageIsEstimate: false,
        city: s.city,
        state: s.state,
        remote: s.remote,
        openRoles: 3,
        firstSeenAt: posted,
        research: sampleResearch(s, now) as unknown as Prisma.InputJsonValue,
        // Backdated so samples don't count toward the hourly research limit.
        researchFetchedAt: posted,
      },
    });
    await db.signal.create({
      data: {
        companyId: company.id,
        type: "board_posting",
        title: s.role.title,
        sourceUrl: `https://example.com/jobs/${company.normalizedName}`,
        sourceDate: posted,
        foundAt: posted,
        details: {
          location: s.role.location,
          remote: s.role.remote,
          salary: s.role.salary ?? null,
          provider: "greenhouse",
        },
      },
    });
    const contact = await db.contact.create({
      data: {
        companyId: company.id,
        name: s.contact.name,
        title: s.contact.title,
        email: `${s.contact.name.split(" ")[0].toLowerCase()}@${s.domain}`,
        emailStatus: s.contact.verified ? "verified" : "guessed",
        reason: s.contact.verified ? "Added by you" : "Likely hiring manager for this role",
        source: s.contact.verified ? "manual" : "sample",
      },
    });

    if (!s.progress) continue;
    if ("skipped" in s.progress) {
      await db.opportunity.create({ data: { companyId: company.id, skippedReason: s.progress.skipped } });
      continue;
    }
    const opp = await saveLead(db, company.id, profile);
    await db.opportunity.update({
      where: { id: opp.id },
      data: {
        status: s.progress.status,
        savedAt: posted,
        dateFound: posted,
        dateApplied: ["applied", "interview", "rejected"].includes(s.progress.status) ? posted : null,
      },
    });
    for (const o of s.progress.outreach) {
      const sentAt = new Date(now.getTime() - o.daysAgo * DAY);
      await db.outreachRecord.create({
        data: {
          opportunityId: opp.id,
          contactId: contact.id,
          templateId: coldTemplate,
          channel: "email",
          sentAt,
          responseAt: o.replied ? new Date(sentAt.getTime() + 2 * DAY) : null,
          nextFollowUpAt: o.followUpInDays ? new Date(now.getTime() + o.followUpInDays * DAY) : null,
        },
      });
    }
  }
}

// Avoid a database round trip on every visitor request.
let checkedAt = 0;
const CHECK_INTERVAL_MS = 60_000;

/** Rebuilds the demo if it has never been built or the last reset is stale. */
export async function ensureDemoFresh() {
  if (Date.now() - checkedAt < CHECK_INTERVAL_MS) return;

  const threshold = new Date(Date.now() - DEMO_RESET_MINUTES * 60_000);
  const state = await demoDb.demoState.findUnique({ where: { id: 1 } });
  if (!state) {
    await resetDemo();
  } else if (state.lastResetAt < threshold) {
    // Claim the reset so simultaneous visitors don't all rebuild at once.
    const claimed = await demoDb.demoState.updateMany({
      where: { id: 1, lastResetAt: { lt: threshold } },
      data: { lastResetAt: new Date() },
    });
    if (claimed.count === 1) await resetDemo();
  }
  checkedAt = Date.now();
}

/**
 * Board checks and research make this server call outside services, so the
 * shared demo gets a small hourly allowance for both combined.
 */
export async function demoFetchAllowed(db: Db) {
  const hourAgo = new Date(Date.now() - 3_600_000);
  const [research, boards] = await Promise.all([
    db.company.count({ where: { researchFetchedAt: { gt: hourAgo } } }),
    db.company.count({ where: { boardCheckedAt: { gt: hourAgo } } }),
  ]);
  return research + boards < DEMO_MAX_RESEARCH_PER_HOUR;
}
