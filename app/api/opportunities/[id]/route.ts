import type { NextRequest } from "next/server";
import type { Prisma } from "@/app/generated/prisma/client";
import { handle, InputError, readBody, text, url } from "@/lib/http";
import { getDb } from "@/lib/session";
import { isStatus, type Status } from "@/lib/types";

// Updates a tracker row: status, role, job link, notes, follow-up date.
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/opportunities/[id]">) {
  return handle(async () => {
    const { db } = await getDb();
    const { id } = await ctx.params;
    const body = await readBody(request);
    if (!body) return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    const existing = await db.opportunity.findUnique({ where: { id } });
    if (!existing) return Response.json({ error: "Opportunity not found" }, { status: 404 });

    const data: Prisma.OpportunityUpdateInput = {};
    let changedTo: Status | null = null;
    if (body.status !== undefined) {
      if (!isStatus(body.status)) throw new InputError("A valid status is required");
      data.status = body.status;
      if (body.status !== existing.status) {
        changedTo = body.status;
        data.statusChangedAt = new Date();
      }
      // Stamp the applied date the first time something moves to "applied".
      if (body.status === "applied" && !existing.dateApplied) data.dateApplied = new Date();
    }
    const roleTitle = text(body, "roleTitle", 200);
    if (roleTitle !== undefined) data.roleTitle = roleTitle;
    const jobUrl = url(body, "jobUrl");
    if (jobUrl !== undefined) data.jobUrl = jobUrl;
    const notes = text(body, "notes", 5000);
    if (notes !== undefined) data.notes = notes;
    // A follow-up without a message: days from now, or null to clear it.
    if (body.followUpDays !== undefined) {
      const days = body.followUpDays === null ? null : Number(body.followUpDays);
      if (days !== null && (!Number.isInteger(days) || days < 1 || days > 60)) {
        throw new InputError("followUpDays must be 1–60");
      }
      data.followUpAt = days === null ? null : new Date(Date.now() + days * 86_400_000);
    }

    await db.opportunity.update({ where: { id }, data });
    // Today's "This week" list shows status changes made by hand.
    if (changedTo) await db.activity.create({ data: { companyId: existing.companyId, status: changedTo } });
    return Response.json({ ok: true });
  });
}
