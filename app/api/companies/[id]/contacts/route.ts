import type { NextRequest } from "next/server";
import { email, handle, readBody, requiredText, text, url } from "@/lib/http";
import { getDb } from "@/lib/session";

// Adds a contact by hand. An email the user enters counts as verified.
export async function POST(request: NextRequest, ctx: RouteContext<"/api/companies/[id]/contacts">) {
  return handle(async () => {
    const { db } = await getDb();
    const { id } = await ctx.params;
    const body = await readBody(request);
    if (!body) return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    if (!(await db.company.findUnique({ where: { id } }))) {
      return Response.json({ error: "Company not found" }, { status: 404 });
    }
    const name = requiredText(body, "name", 200);
    if (await db.contact.findUnique({ where: { companyId_name: { companyId: id, name } } })) {
      return Response.json({ error: `${name} is already a contact here` }, { status: 409 });
    }
    const address = email(body, "email");
    const contact = await db.contact.create({
      data: {
        companyId: id,
        name,
        title: text(body, "title", 200) ?? null,
        email: address,
        emailStatus: address ? "verified" : "none",
        linkedinUrl: url(body, "linkedinUrl"),
        reason: "Added by you",
        source: "manual",
      },
    });
    return Response.json(contact, { status: 201 });
  });
}
