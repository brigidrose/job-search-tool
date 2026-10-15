// One-time copy of the old local SQLite data (dev.db) into Postgres, in the
// company-centered model. Usage: npm run db:import [-- path/to/dev.db]
// Safe to run more than once: existing companies, filings, and contacts are
// reused rather than duplicated.
import "dotenv/config";
import Database from "better-sqlite3";
import type { Prisma } from "../app/generated/prisma/client";
import { linkFormDLead, upsertCompany } from "../lib/companies";
import { ownerDb as db } from "../lib/db";
import { parseLocation } from "../lib/formd/match";

type Row = Record<string, unknown>;

const file = process.argv[2] ?? "dev.db";
const sqlite = new Database(file, { readonly: true, fileMustExist: true });

function rows(table: string): Row[] {
  const exists = sqlite
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(table);
  return exists ? (sqlite.prepare(`SELECT * FROM "${table}"`).all() as Row[]) : [];
}

// SQLite stored dates as ISO text (or epoch milliseconds), booleans as 0/1,
// and JSON as text.
const date = (v: unknown) => (v === null || v === undefined ? null : new Date(v as string | number));
const json = (v: unknown) =>
  (v === null || v === undefined ? null : JSON.parse(String(v))) as Prisma.InputJsonValue;
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

// Template placeholders changed from [Field] to {{field}}.
const tokens = (body: string) =>
  body
    .replace(/\[Company\]/g, "{{company}}")
    .replace(/\[Contact Name\]/g, "{{contact}}")
    .replace(/\[Role\]/g, "{{role}}")
    .replace(/\[Specific Detail\]/g, "{{signal}}");

async function main() {
  let templates = 0;
  for (const t of rows("Template")) {
    const name = String(t.title ?? t.name);
    if (await db.template.findFirst({ where: { name } })) continue;
    await db.template.create({
      data: { name, category: String(t.category), body: tokens(String(t.body)) },
    });
    templates++;
  }

  let filings = 0;
  for (const r of rows("FormDLead")) {
    const existing = await db.formDLead.findUnique({ where: { cik: String(r.cik) } });
    const lead =
      existing ??
      (await db.formDLead.create({
        data: {
          cik: String(r.cik),
          accessionNumber: String(r.accessionNumber),
          companyName: String(r.companyName),
          city: str(r.city),
          state: str(r.state),
          phone: str(r.phone),
          industry: str(r.industry),
          entityType: str(r.entityType),
          totalOfferingAmount: (r.totalOfferingAmount as number | null) ?? null,
          totalAmountSold: (r.totalAmountSold as number | null) ?? null,
          dateOfFirstSale: date(r.dateOfFirstSale),
          dateFiled: date(r.dateFiled)!,
          principals: json(r.principals) ?? [],
          guessedDomain: str(r.guessedDomain),
          suggestedEmails: json(r.suggestedEmails) ?? [],
          createdAt: date(r.createdAt)!,
        },
      }));
    const company = await linkFormDLead(db, lead);
    if (r.remoteFriendly === 1) {
      await db.company.update({ where: { id: company.id }, data: { remote: true } });
    }
    if (!existing) filings++;
  }

  const scanDays = await db.formDScanDay.createMany({
    data: rows("FormDScanDay").map((r) => ({
      date: String(r.date),
      filingsSeen: Number(r.filingsSeen),
      leadsAdded: Number(r.leadsAdded),
      scannedAt: date(r.scannedAt)!,
    })),
    skipDuplicates: true,
  });

  let tracked = 0;
  for (const r of rows("Opportunity")) {
    const location = str(r.location);
    const place = parseLocation(location);
    const company = await upsertCompany(db, {
      name: String(r.companyName),
      city: place.city && !/^remote$/i.test(place.city) ? place.city : null,
      state: place.state,
    });
    if (location && /\bremote\b/i.test(location)) {
      await db.company.update({ where: { id: company.id }, data: { remote: true } });
    }
    if (r.research && !company.research) {
      await db.company.update({
        where: { id: company.id },
        data: {
          research: json(r.research)!,
          researchFetchedAt: date(r.researchFetchedAt),
          newsQuery: str(r.newsQuery),
        },
      });
    }
    if (await db.opportunity.findUnique({ where: { companyId: company.id } })) continue;
    await db.opportunity.create({
      data: {
        companyId: company.id,
        roleTitle: str(r.roleTitle),
        jobUrl: str(r.jobUrl),
        source: str(r.source),
        notes: str(r.notes),
        status: (r.status === "response_received" ? "response" : r.status) as never,
        dateFound: date(r.dateFound)!,
        dateApplied: date(r.dateApplied),
        createdAt: date(r.createdAt)!,
        // Scores and snapshots are filled in the first time the tracker loads.
        savedAt: date(r.createdAt)!,
      },
    });
    const name = str(r.contactName) ?? str(r.contactEmail);
    if (name) {
      await db.contact.upsert({
        where: { companyId_name: { companyId: company.id, name } },
        update: {},
        create: {
          companyId: company.id,
          name,
          email: str(r.contactEmail),
          emailStatus: str(r.contactEmail) ? "verified" : "none",
          reason: "Added by you",
          source: "manual",
        },
      });
    }
    tracked++;
  }

  const profiles = await db.searchProfile.createMany({
    data: rows("SearchProfile").map((r) => ({
      userId: String(r.userId),
      name: String(r.name),
      jobTitles: json(r.jobTitles) ?? [],
      industries: json(r.industries) ?? [],
      geographies: json(r.geographies) ?? [],
      companyStages: json(r.companyStages) ?? [],
      customDorks: json(r.customDorks) ?? [],
      allowRemote: r.allowRemote === 1,
      minSalary: (r.minSalary as number | null) ?? null,
      maxSalary: (r.maxSalary as number | null) ?? null,
    })),
    skipDuplicates: true,
  });

  console.log(`Imported from ${file}:`);
  console.log(`  ${tracked} tracked companies`);
  console.log(`  ${filings} Form D filings`);
  console.log(`  ${scanDays.count} scanned days`);
  console.log(`  ${templates} templates`);
  console.log(`  ${profiles.count} search profile`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
