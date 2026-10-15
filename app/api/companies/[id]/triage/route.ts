import { after, type NextRequest } from "next/server";
import { checkCompanyBoard } from "@/lib/collectors/boards";
import { findDomain } from "@/lib/companies";
import { demoFetchAllowed } from "@/lib/demo";
import { handle, InputError, readBody, text } from "@/lib/http";
import { saveLead } from "@/lib/leads";
import { getSearchProfile } from "@/lib/search-profile-server";
import { getDb } from "@/lib/session";

const MAX_SNOOZE_DAYS = 90;

// Save, skip (with a reason), snooze, or restore a lead.
export async function POST(request: NextRequest, ctx: RouteContext<"/api/companies/[id]/triage">) {
  return handle(async () => {
    const { db, isDemo } = await getDb();
    const { id } = await ctx.params;
    const body = await readBody(request);
    const company = await db.company.findUnique({
      where: { id },
      include: { opportunity: { include: { _count: { select: { outreach: true } } } } },
    });
    if (!company) return Response.json({ error: "Company not found" }, { status: 404 });

    switch (body?.action) {
      case "save": {
        const profile = await getSearchProfile(db);
        await saveLead(db, id, profile);
        // Look for a domain and a job board without making the user wait.
        if (!isDemo || (await demoFetchAllowed(db))) {
          after(async () => {
            await findDomain(db, id).catch(() => null);
            if (!company.boardCheckedAt) await checkCompanyBoard(db, id, profile).catch(() => null);
          });
        }
        break;
      }
      case "skip": {
        const reason = text(body, "reason", 300) ?? "No reason given";
        await db.opportunity.upsert({
          where: { companyId: id },
          update: { skippedReason: reason, snoozedUntil: null },
          create: { companyId: id, skippedReason: reason },
        });
        break;
      }
      case "snooze": {
        const days = Number(body.days ?? 7);
        if (!Number.isInteger(days) || days < 1 || days > MAX_SNOOZE_DAYS) {
          throw new InputError(`days must be 1–${MAX_SNOOZE_DAYS}`);
        }
        const snoozedUntil = new Date(Date.now() + days * 86_400_000);
        await db.opportunity.upsert({
          where: { companyId: id },
          update: { snoozedUntil, skippedReason: null },
          create: { companyId: id, snoozedUntil },
        });
        break;
      }
      case "restore": {
        const opp = company.opportunity;
        if (!opp) break;
        // A lead that was only skipped or snoozed goes back to the feed.
        if (!opp.savedAt && opp._count.outreach === 0) {
          await db.opportunity.delete({ where: { id: opp.id } });
        } else {
          await db.opportunity.update({
            where: { id: opp.id },
            data: { skippedReason: null, snoozedUntil: null },
          });
        }
        break;
      }
      default:
        throw new InputError("action must be save, skip, snooze, or restore");
    }
    return Response.json({ ok: true });
  });
}
