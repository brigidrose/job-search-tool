import { runCollectors, sourceStatus } from "@/lib/collectors/run";
import { isOwner } from "@/lib/session";

// A full run fetches hundreds of filings and several job boards.
export const maxDuration = 300;

let running = false;

// Health of each source (shown on the Signals page).
export async function GET() {
  return Response.json(await sourceStatus());
}

// Run every collector now. Owner only: collectors contact the SEC under the
// owner's name, so demo visitors can't start them.
export async function POST() {
  if (!(await isOwner())) {
    return Response.json(
      { error: "Collectors are turned off in the demo. New signals arrive automatically each day." },
      { status: 403 },
    );
  }
  if (running) return Response.json({ error: "A run is already in progress" }, { status: 409 });
  running = true;
  try {
    return Response.json(await runCollectors({ formdDays: 7 }));
  } finally {
    running = false;
  }
}
