import type { NextRequest } from "next/server";
import type { Prisma } from "@/app/generated/prisma/client";
import { handle, InputError, readBody, text } from "@/lib/http";
import { getDb } from "@/lib/session";

// Mark a response, change or clear the follow-up date, or edit the note.
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/outreach/[id]">) {
  return handle(async () => {
    const { db } = await getDb();
    const { id } = await ctx.params;
    const body = await readBody(request);
    if (!body) return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    const record = await db.outreachRecord.findUnique({ where: { id }, include: { opportunity: true } });
    if (!record) return Response.json({ error: "Outreach not found" }, { status: 404 });

    const data: Prisma.OutreachRecordUpdateInput = {};
    if (body.responded !== undefined) {
      if (typeof body.responded !== "boolean") throw new InputError("responded must be true or false");
      data.responseAt = body.responded ? new Date() : null;
      // A reply ends the follow-up for this message.
      if (body.responded) data.nextFollowUpAt = null;
    }
    if (body.nextFollowUpAt !== undefined) {
      if (body.nextFollowUpAt === null) data.nextFollowUpAt = null;
      else {
        const date = new Date(String(body.nextFollowUpAt));
        if (Number.isNaN(date.getTime())) throw new InputError("nextFollowUpAt must be a date");
        data.nextFollowUpAt = date;
      }
    }
    const note = text(body, "note", 2000);
    if (note !== undefined) data.note = note;

    await db.outreachRecord.update({ where: { id }, data });
    const status = record.opportunity.status;
    if (body.responded === true && ["found", "applied", "outreach_sent", "no_response"].includes(status)) {
      await db.opportunity.update({
        where: { id: record.opportunityId },
        data: { status: "response", statusChangedAt: new Date() },
      });
    }
    return Response.json({ ok: true });
  });
}

export async function DELETE(_request: NextRequest, ctx: RouteContext<"/api/outreach/[id]">) {
  const { db } = await getDb();
  const { id } = await ctx.params;
  const deleted = await db.outreachRecord.delete({ where: { id } }).catch(() => null);
  if (!deleted) return Response.json({ error: "Outreach not found" }, { status: 404 });
  return Response.json({ ok: true });
}
