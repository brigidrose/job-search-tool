import { isFeedbackKind, toFeedbackItem } from "@/lib/feedback";
import { ownerDb } from "@/lib/db";
import { errorJson, handle, InputError, readBody, requiredText, text } from "@/lib/http";
import { canUseFeedback } from "@/lib/session";

// The Feedback button. Anyone can leave a note; only the owner (and Vercel
// previews, see canUseFeedback) can read them. Notes go to the owner's
// database and are never shown to visitors.

const NOT_OWNER = "Feedback notes are only for the site's owner.";

// Visitors write into the owner's table, so keep their notes short and cap
// how many arrive in an hour.
const VISITOR_NOTE_MAX = 2000;
const VISITOR_NOTES_PER_HOUR = 30;

export async function GET() {
  if (!(await canUseFeedback())) return errorJson(NOT_OWNER, 403);
  const rows = await ownerDb.feedback.findMany({ orderBy: { createdAt: "desc" }, take: 500 });
  return Response.json(rows.map(toFeedbackItem));
}

export async function POST(request: Request) {
  return handle(async () => {
    const trusted = await canUseFeedback();
    if (!trusted) {
      const since = new Date(Date.now() - 60 * 60 * 1000);
      const recent = await ownerDb.feedback.count({ where: { createdAt: { gte: since } } });
      if (recent >= VISITOR_NOTES_PER_HOUR) {
        return errorJson("Lots of feedback came in just now. Please try again in an hour.", 429);
      }
    }
    const body = await readBody(request);
    if (!body) throw new InputError("Expected a JSON body");
    if (!isFeedbackKind(body.kind)) throw new InputError("Pick bug, feature or design");
    const note = requiredText(body, "note", trusted ? 5000 : VISITOR_NOTE_MAX);
    const page = requiredText(body, "page", 500);
    if (!page.startsWith("/")) throw new InputError("page must be a path on this site");
    const screen = text(body, "screen", 40) ?? null;

    const row = await ownerDb.feedback.create({ data: { kind: body.kind, note, page, screen } });
    return Response.json(toFeedbackItem(row), { status: 201 });
  });
}
