import { loadTracker } from "@/lib/leads";
import { getSearchProfile } from "@/lib/search-profile-server";
import { getDb } from "@/lib/session";

// The tracker: every saved lead, with the score it had when saved.
export async function GET() {
  const { db } = await getDb();
  return Response.json(await loadTracker(db, await getSearchProfile(db)));
}
