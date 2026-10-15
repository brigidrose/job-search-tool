import type { NextRequest } from "next/server";
import type { Prisma } from "@/app/generated/prisma/client";
import { handle, InputError, readBody, text } from "@/lib/http";
import { getDb } from "@/lib/session";

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/templates/[id]">) {
  return handle(async () => {
    const { db } = await getDb();
    const { id } = await ctx.params;
    const body = await readBody(request);
    if (!body) return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    if (!(await db.template.findUnique({ where: { id } }))) {
      return Response.json({ error: "Template not found" }, { status: 404 });
    }
    const data: Prisma.TemplateUpdateInput = {};
    for (const [field, max] of [["name", 120], ["category", 60], ["body", 10_000]] as const) {
      const value = text(body, field, max);
      if (value === null) throw new InputError(`${field} can't be empty`);
      if (value !== undefined) data[field] = value;
    }
    const subject = text(body, "subject", 200);
    if (subject !== undefined) data.subject = subject;
    return Response.json(await db.template.update({ where: { id }, data }));
  });
}

// Past outreach keeps its record; only the link to the template is cleared.
export async function DELETE(_request: NextRequest, ctx: RouteContext<"/api/templates/[id]">) {
  const { db } = await getDb();
  const { id } = await ctx.params;
  const deleted = await db.template.delete({ where: { id } }).catch(() => null);
  if (!deleted) return Response.json({ error: "Template not found" }, { status: 404 });
  return Response.json({ ok: true });
}
