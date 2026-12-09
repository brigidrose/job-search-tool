import { checkWatchedBoards, runDiscovery } from "@/lib/collectors/run";
import { ownerDb } from "@/lib/db";
import { isOwner } from "@/lib/session";

// "Find more": runs discovery now (Hacker News, news, board lookups), then
// reads as many watched boards as time allows. Owner only, since it makes
// outside requests; the demo is refreshed by the daily run.
export const maxDuration = 300;

let running = false;

export async function POST() {
  if (!(await isOwner())) {
    return Response.json(
      { error: "Finding more is turned off in the demo. The demo gets new companies from the daily run." },
      { status: 403 },
    );
  }
  if (running) return Response.json({ error: "Already looking. Give it a minute." }, { status: 409 });
  running = true;
  try {
    const start = Date.now();
    const discovery = await runDiscovery(ownerDb, start + 150_000);
    const boards = await checkWatchedBoards(ownerDb, start + 240_000);
    return Response.json({ discovery, boards });
  } finally {
    running = false;
  }
}
