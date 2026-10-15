import type { Prisma } from "@/app/generated/prisma/client";
import type { Db } from "@/lib/db";
import { filingUrl, type Principal } from "@/lib/formd/edgar";
import { guessDomain, hasMailServer } from "@/lib/formd/contacts";
import { stageLabelForAmount } from "@/lib/formd/match";

/**
 * The key every source merges companies on: lower case, legal suffixes and
 * punctuation removed. Keep in sync with normalize_company in the
 * 20261015120000_scoutreach_phase1 migration.
 */
export function normalizeCompanyName(name: string) {
  const lower = name.toLowerCase();
  const stripped = lower
    .replace(/&/g, " and ")
    .replace(
      /\b(inc|incorporated|llc|corp|corporation|co|company|ltd|limited|pbc|plc|lp|holding|holdings)\b/g,
      " ",
    )
    .replace(/[^a-z0-9]/g, "");
  return stripped || lower.replace(/[^a-z0-9]/g, "");
}

/** "careers.acme.com" or "https://www.acme.com/jobs" -> "acme.com". */
export function cleanDomain(input: string | null | undefined) {
  if (!input) return null;
  const host = input
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .split(/[/?#]/)[0]
    .replace(/^www\./, "");
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : null;
}

type CompanyFields = {
  name: string;
  domain?: string | null;
  city?: string | null;
  state?: string | null;
  industry?: string | null;
  stage?: string | null;
};

/**
 * Finds the company by normalized name (or domain), or creates it. Existing
 * values are only filled in, never overwritten, so a later source can't
 * clobber what the user or an earlier source set.
 */
export async function upsertCompany(db: Db, fields: CompanyFields) {
  const normalizedName = normalizeCompanyName(fields.name);
  const domain = cleanDomain(fields.domain);
  const existing =
    (await db.company.findUnique({ where: { normalizedName } })) ??
    (domain ? await db.company.findFirst({ where: { domain } }) : null);

  if (!existing) {
    return db.company.create({
      data: {
        name: fields.name.trim(),
        normalizedName,
        domain,
        city: fields.city ?? null,
        state: fields.state ?? null,
        industry: fields.industry ?? null,
        stage: fields.stage ?? null,
      },
    });
  }

  const fill: Prisma.CompanyUpdateInput = {};
  if (!existing.domain && domain) fill.domain = domain;
  if (!existing.city && fields.city) fill.city = fields.city;
  if (!existing.state && fields.state) fill.state = fields.state;
  if (!existing.industry && fields.industry) fill.industry = fields.industry;
  if (!existing.stage && fields.stage) fill.stage = fields.stage;
  return Object.keys(fill).length
    ? db.company.update({ where: { id: existing.id }, data: fill })
    : existing;
}

/** First-name pattern guess, e.g. "Michael Rooney" at acme.com -> michael@acme.com. */
export function guessPersonEmail(name: string, domain: string) {
  const first = name.trim().split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, "");
  return first ? `${first}@${domain}` : null;
}

/**
 * Domain check: records whether the company's domain accepts mail, and only
 * then fills in guessed emails for contacts that have none. With no mail
 * domain, contacts show "no contact found" instead of a guess.
 */
export async function checkMailDomain(db: Db, companyId: string) {
  const company = await db.company.findUniqueOrThrow({ where: { id: companyId } });
  const ok = company.domain ? await hasMailServer(company.domain) : null;
  await db.company.update({ where: { id: companyId }, data: { mailDomainOk: ok } });

  const contacts = await db.contact.findMany({ where: { companyId } });
  for (const contact of contacts) {
    if (contact.emailStatus === "verified") continue;
    const email = ok && company.domain ? guessPersonEmail(contact.name, company.domain) : null;
    await db.contact.update({
      where: { id: contact.id },
      data: { email, emailStatus: email ? "guessed" : "none" },
    });
  }
  return ok;
}

type LinkableLead = {
  id: string;
  cik: string;
  accessionNumber: string;
  companyName: string;
  city: string | null;
  state: string | null;
  industry: string | null;
  totalOfferingAmount: number | null;
  totalAmountSold: number | null;
  dateOfFirstSale: Date | null;
  dateFiled: Date;
  principals: unknown;
  guessedDomain: string | null;
};

function formatMillions(amount: number) {
  return `$${(amount / 1_000_000).toFixed(1)}M`;
}

/**
 * Turns a stored Form D filing into the company model: the company, one
 * "Recently funded" signal keyed by the filing URL, and the executive
 * officers as likely contacts. Safe to run again for the same filing.
 */
export async function linkFormDLead(db: Db, lead: LinkableLead) {
  const amount = lead.totalOfferingAmount ?? lead.totalAmountSold;
  const company = await upsertCompany(db, {
    name: lead.companyName,
    domain: lead.guessedDomain,
    city: lead.city,
    state: lead.state,
    industry: lead.industry,
    stage: stageLabelForAmount(amount),
  });
  if (lead.guessedDomain && company.mailDomainOk === null) {
    // guessDomain only keeps domains that have mail records.
    await db.company.update({ where: { id: company.id }, data: { mailDomainOk: true } });
  }
  await db.formDLead.update({ where: { id: lead.id }, data: { companyId: company.id } });

  await db.signal.upsert({
    where: { sourceUrl: filingUrl(lead.cik, lead.accessionNumber) },
    update: {},
    create: {
      companyId: company.id,
      type: "formd",
      title: amount === null ? "Form D filed" : `Raising ${formatMillions(amount)} (Form D)`,
      sourceUrl: filingUrl(lead.cik, lead.accessionNumber),
      sourceDate: lead.dateFiled,
      details: {
        totalOfferingAmount: lead.totalOfferingAmount,
        totalAmountSold: lead.totalAmountSold,
        dateOfFirstSale: lead.dateOfFirstSale?.toISOString() ?? null,
      },
    },
  });

  const domain = company.domain ?? lead.guessedDomain;
  const executives = (lead.principals as Principal[]).filter(
    (p) => p.name && p.relationships.includes("Executive Officer"),
  );
  for (const person of executives) {
    const email = domain && company.mailDomainOk !== false ? guessPersonEmail(person.name, domain) : null;
    await db.contact.upsert({
      where: { companyId_name: { companyId: company.id, name: person.name } },
      update: {},
      create: {
        companyId: company.id,
        name: person.name,
        title: person.relationships.join(", "),
        email,
        emailStatus: email ? "guessed" : "none",
        reason: "Executive officer named on the Form D filing",
        source: "form_d",
      },
    });
  }
  return company;
}

/** Guesses a domain for a company that has none (name.com / .ai / .io with mail). */
export async function findDomain(db: Db, companyId: string) {
  const company = await db.company.findUniqueOrThrow({ where: { id: companyId } });
  if (company.domain) return company.domain;
  const domain = await guessDomain(company.name);
  if (domain) {
    await db.company.update({ where: { id: companyId }, data: { domain } });
    await checkMailDomain(db, companyId);
  }
  return domain;
}
