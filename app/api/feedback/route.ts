import { isFeedbackKind, toFeedbackItem } from "@/lib/feedback";
import { ownerDb } from "@/lib/db";
import { errorJson, handle, InputError, readBody, requiredText, text } from "@/lib/http";
import { canUseFeedback } from "@/lib/session";

// The Feedback button. Owner only (and Vercel previews, see canUseFeedback):
// notes go to the owner's database and are never shown to demo visitors.

const NOT_OWNER = "Feedback is only for the site's owner.";

export async function GET() {
  if (!(await canUseFeedback())) return errorJson(NOT_OWNER, 403);
  const rows = await ownerDb.feedback.findMany({ orderBy: { createdAt: "desc" }, take: 500 });
  return Response.json(rows.map(toFeedbackItem));
}

export async function POST(request: Request) {
  return handle(async () => {
    if (!(await canUseFeedback())) return errorJson(NOT_OWNER, 403);
    const body = await readBody(request);
    if (!body) throw new InputError("Expected a JSON body");
    if (!isFeedbackKind(body.kind)) throw new InputError("Pick bug, feature or design");
    const note = requiredText(body, "note", 5000);
    const page = requiredText(body, "page", 500);
    if (!page.startsWith("/")) throw new InputError("page must be a path on this site");
    const screen = text(body, "screen", 40) ?? null;

    const row = await ownerDb.feedback.create({ data: { kind: body.kind, note, page, screen } });
    return Response.json(toFeedbackItem(row), { status: 201 });
  });
}
