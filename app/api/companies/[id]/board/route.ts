import type { NextRequest } from "next/server";
import { BoardError, checkCompanyBoard } from "@/lib/collectors/boards";
import { demoFetchAllowed } from "@/lib/demo";
import { getSearchProfile } from "@/lib/search-profile-server";
import { getDb } from "@/lib/session";

// Checks the company's job board now (finding one first if needed).
export async function POST(_request: NextRequest, ctx: RouteContext<"/api/companies/[id]/board">) {
  const { db, isDemo } = await getDb();
  const { id } = await ctx.params;
  if (!(await db.company.findUnique({ where: { id } }))) {
    return Response.json({ error: "Company not found" }, { status: 404 });
  }
  if (isDemo && !(await demoFetchAllowed(db))) {
    return Response.json(
      { error: "The demo has reached its lookup limit for this hour. Try again later." },
      { status: 429 },
    );
  }
  try {
    const result = await checkCompanyBoard(db, id, await getSearchProfile(db));
    return Response.json({ found: !!result, ...result });
  } catch (err) {
    const message = err instanceof BoardError || err instanceof Error ? err.message : "Board check failed";
    return Response.json({ error: `The job board didn't respond (${message})` }, { status: 502 });
  }
}
