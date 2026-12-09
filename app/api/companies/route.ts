import { DEMO_MAX_OPPORTUNITIES } from "@/lib/demo";
import { parseLocation } from "@/lib/formd/match";
import { email, handle, readBody, requiredText, text, url } from "@/lib/http";
import { cleanDomain, upsertCompany } from "@/lib/companies";
import { saveLead } from "@/lib/leads";
import { getSearchProfile } from "@/lib/search-profile-server";
import { getDb } from "@/lib/session";

// Adds a company by hand and saves it to the tracker. A company that already
// exists (same normalized name or domain) is reused, never duplicated.
export async function POST(request: Request) {
  return handle(async () => {
    const { db, isDemo } = await getDb();
    const body = await readBody(request);
    if (!body) return Response.json({ error: "Invalid JSON body" }, { status: 400 });

    if (isDemo && (await db.opportunity.count()) >= DEMO_MAX_OPPORTUNITIES) {
      return Response.json(
        { error: "The demo is full for now. It resets within the hour." },
        { status: 429 },
      );
    }

    const name = requiredText(body, "name", 200);
    const location = parseLocation(text(body, "location", 200) ?? null);
    const company = await upsertCompany(db, {
      name,
      domain: cleanDomain(text(body, "domain", 200)),
      city: location.city,
      state: location.state,
    });
    if (!company.discoveredVia) {
      await db.company.update({ where: { id: company.id }, data: { discoveredVia: "manual" } });
    }
    if (/\bremote\b/i.test(text(body, "location", 200) ?? "")) {
      await db.company.update({ where: { id: company.id }, data: { remote: true } });
    }

    const roleTitle = text(body, "roleTitle", 200);
    const jobUrl = url(body, "jobUrl");
    const notes = text(body, "notes", 5000);
    await db.opportunity.upsert({
      where: { companyId: company.id },
      update: {},
      create: { companyId: company.id, roleTitle, jobUrl, notes, source: "manual" },
    });
    if (roleTitle || jobUrl || notes) {
      await db.opportunity.update({
        where: { companyId: company.id },
        data: {
          ...(roleTitle && { roleTitle }),
          ...(jobUrl && { jobUrl }),
          ...(notes && { notes }),
        },
      });
    }
    await saveLead(db, company.id, await getSearchProfile(db));

    const contactName = text(body, "contactName", 200);
    const contactEmail = email(body, "contactEmail");
    if (contactName || contactEmail) {
      await db.contact.upsert({
        where: { companyId_name: { companyId: company.id, name: (contactName ?? contactEmail)! } },
        update: contactEmail ? { email: contactEmail, emailStatus: "verified" } : {},
        create: {
          companyId: company.id,
          name: (contactName ?? contactEmail)!,
          email: contactEmail,
          emailStatus: contactEmail ? "verified" : "none",
          reason: "Added by you",
          source: "manual",
        },
      });
    }
    return Response.json({ id: company.id }, { status: 201 });
  });
}
