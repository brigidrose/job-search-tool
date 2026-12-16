import { handle, InputError, readBody, text } from "@/lib/http";
import { outreachInclude, saveLead, toOutreachItem } from "@/lib/leads";
import { getSearchProfile } from "@/lib/search-profile-server";
import { getDb } from "@/lib/session";
import { CHANNELS, type Channel } from "@/lib/types";

const DEFAULT_FOLLOW_UP_DAYS = 7;

export async function GET() {
  const { db } = await getDb();
  const records = await db.outreachRecord.findMany({
    include: outreachInclude,
    orderBy: { sentAt: "desc" },
  });
  return Response.json(records.map(toOutreachItem));
}

// Logs one sent message. Saves the lead if it wasn't tracked yet, moves it to
// "Outreach sent", and sets a follow-up date, so logging is one click.
export async function POST(request: Request) {
  return handle(async () => {
    const { db } = await getDb();
    const body = await readBody(request);
    if (!body) return Response.json({ error: "Invalid JSON body" }, { status: 400 });

    const companyId = text(body, "companyId", 100);
    if (!companyId) throw new InputError("companyId is required");
    const channel = (body.channel ?? "email") as Channel;
    if (!CHANNELS.includes(channel)) throw new InputError("channel must be email, linkedin, or other");
    const days = Number(body.followUpDays ?? DEFAULT_FOLLOW_UP_DAYS);
    if (!Number.isInteger(days) || days < 0 || days > 90) throw new InputError("followUpDays must be 0–90");

    const company = await db.company.findUnique({ where: { id: companyId }, include: { opportunity: true } });
    if (!company) return Response.json({ error: "Company not found" }, { status: 404 });
    const contactId = text(body, "contactId", 100) ?? null;
    if (contactId && !(await db.contact.findFirst({ where: { id: contactId, companyId } }))) {
      throw new InputError("That contact isn't at this company");
    }
    const templateId = text(body, "templateId", 100) ?? null;
    if (templateId && !(await db.template.findUnique({ where: { id: templateId } }))) {
      throw new InputError("Template not found");
    }

    const opp =
      company.opportunity?.savedAt && !company.opportunity.skippedReason
        ? company.opportunity
        : await saveLead(db, companyId, await getSearchProfile(db));

    const record = await db.outreachRecord.create({
      data: {
        opportunityId: opp.id,
        contactId,
        templateId,
        channel,
        note: text(body, "note", 2000) ?? null,
        nextFollowUpAt: days ? new Date(Date.now() + days * 86_400_000) : null,
      },
      include: outreachInclude,
    });
    // A message replaces any follow-up set after applying.
    await db.opportunity.update({
      where: { id: opp.id },
      data: {
        followUpAt: null,
        ...(opp.status === "found" || opp.status === "applied"
          ? { status: "outreach_sent" as const, statusChangedAt: new Date() }
          : {}),
      },
    });
    return Response.json(toOutreachItem(record), { status: 201 });
  });
}
