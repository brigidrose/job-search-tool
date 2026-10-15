import type { NextRequest } from "next/server";
import { loadFeed, type FeedView } from "@/lib/leads";
import { getSearchProfile } from "@/lib/search-profile-server";
import { getDb } from "@/lib/session";

const VIEWS: FeedView[] = ["new", "snoozed", "skipped"];

// GET /api/signals?view=new|snoozed|skipped — leads ranked by fit, never filtered by score.
export async function GET(request: NextRequest) {
  const { db } = await getDb();
  const view = (request.nextUrl.searchParams.get("view") ?? "new") as FeedView;
  if (!VIEWS.includes(view)) return Response.json({ error: "Unknown view" }, { status: 400 });
  const profile = await getSearchProfile(db);
  return Response.json({ leads: await loadFeed(db, profile, view), profileName: profile.name });
}
