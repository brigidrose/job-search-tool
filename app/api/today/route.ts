import { loadToday } from "@/lib/leads";
import { getSearchProfile } from "@/lib/search-profile-server";
import { getDb } from "@/lib/session";

// New leads since the last visit, plus new signals at tracked companies.
export async function GET() {
  const { db } = await getDb();
  return Response.json(await loadToday(db, await getSearchProfile(db)));
}
