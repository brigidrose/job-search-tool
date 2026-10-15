import type { NextRequest } from "next/server";
import type { Prisma } from "@/app/generated/prisma/client";
import { email, handle, readBody, text, url } from "@/lib/http";
import { getDb } from "@/lib/session";

// Edit a contact. Typing an email marks it verified; clearing it removes it.
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/contacts/[id]">) {
  return handle(async () => {
    const { db } = await getDb();
    const { id } = await ctx.params;
    const body = await readBody(request);
    if (!body) return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    if (!(await db.contact.findUnique({ where: { id } }))) {
      return Response.json({ error: "Contact not found" }, { status: 404 });
    }
    const data: Prisma.ContactUpdateInput = {};
    const name = text(body, "name", 200);
    if (name) data.name = name;
    const title = text(body, "title", 200);
    if (title !== undefined) data.title = title;
    const linkedinUrl = url(body, "linkedinUrl");
    if (linkedinUrl !== undefined) data.linkedinUrl = linkedinUrl;
    const address = email(body, "email");
    if (address !== undefined) {
      data.email = address;
      data.emailStatus = address ? "verified" : "none";
    }
    return Response.json(await db.contact.update({ where: { id }, data }));
  });
}

export async function DELETE(_request: NextRequest, ctx: RouteContext<"/api/contacts/[id]">) {
  const { db } = await getDb();
  const { id } = await ctx.params;
  const deleted = await db.contact.delete({ where: { id } }).catch(() => null);
  if (!deleted) return Response.json({ error: "Contact not found" }, { status: 404 });
  return Response.json({ ok: true });
}
