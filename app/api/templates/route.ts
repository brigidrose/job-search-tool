import { handle, readBody, requiredText, text } from "@/lib/http";
import { getDb } from "@/lib/session";

export async function GET() {
  const { db } = await getDb();
  return Response.json(await db.template.findMany({ orderBy: { name: "asc" } }));
}

export async function POST(request: Request) {
  return handle(async () => {
    const { db } = await getDb();
    const body = await readBody(request);
    if (!body) return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    const template = await db.template.create({
      data: {
        name: requiredText(body, "name", 120),
        category: text(body, "category", 60) ?? "General",
        subject: text(body, "subject", 200) ?? null,
        body: requiredText(body, "body", 10_000),
      },
    });
    return Response.json(template, { status: 201 });
  });
}
