import { loadLeads } from "@/lib/leads";
import { getSearchProfile } from "@/lib/search-profile-server";
import { getDb } from "@/lib/session";

// GET /api/leads — every lead, ranked by fit. The page splits them into tabs
// and filters on the client; nothing is hidden by score.
export async function GET() {
  const { db } = await getDb();
  const profile = await getSearchProfile(db);
  return Response.json({ ...(await loadLeads(db, profile)), profileName: profile.name });
}
