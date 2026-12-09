import { addToWatchlist, WatchError } from "@/lib/collectors/watchlist";
import { demoFetchAllowed } from "@/lib/demo";
import { handle, InputError, readBody, requiredText } from "@/lib/http";
import { getSearchProfile } from "@/lib/search-profile-server";
import { getDb } from "@/lib/session";

// Adds a company to watch: a careers page, a job board link, or a name.
export async function POST(request: Request) {
  return handle(async () => {
    const { db, isDemo } = await getDb();
    const body = await readBody(request);
    if (!body) throw new InputError("Invalid JSON body");
    const input = requiredText(body, "input", 500);
    if (isDemo && !(await demoFetchAllowed(db))) {
      throw new InputError("The demo has used its lookups for this hour. Try again later.");
    }
    try {
      return Response.json(await addToWatchlist(db, input, await getSearchProfile(db)), { status: 201 });
    } catch (err) {
      if (err instanceof WatchError) throw new InputError(err.message);
      throw err;
    }
  });
}
