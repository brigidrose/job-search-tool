import type { NextRequest } from "next/server";
import type { Prisma } from "@/app/generated/prisma/client";
import { handle, InputError, readBody, text, url } from "@/lib/http";
import { getDb } from "@/lib/session";
import { isStatus } from "@/lib/types";

// Updates a tracker row: status, role, job link, notes.
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/opportunities/[id]">) {
  return handle(async () => {
    const { db } = await getDb();
    const { id } = await ctx.params;
    const body = await readBody(request);
    if (!body) return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    const existing = await db.opportunity.findUnique({ where: { id } });
    if (!existing) return Response.json({ error: "Opportunity not found" }, { status: 404 });

    const data: Prisma.OpportunityUpdateInput = {};
    if (body.status !== undefined) {
      if (!isStatus(body.status)) throw new InputError("A valid status is required");
      data.status = body.status;
      // Stamp the applied date the first time something moves to "applied".
      if (body.status === "applied" && !existing.dateApplied) data.dateApplied = new Date();
    }
    const roleTitle = text(body, "roleTitle", 200);
    if (roleTitle !== undefined) data.roleTitle = roleTitle;
    const jobUrl = url(body, "jobUrl");
    if (jobUrl !== undefined) data.jobUrl = jobUrl;
    const notes = text(body, "notes", 5000);
    if (notes !== undefined) data.notes = notes;

    await db.opportunity.update({ where: { id }, data });
    return Response.json({ ok: true });
  });
}
