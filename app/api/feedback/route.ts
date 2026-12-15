import { createFeedbackIssue, FEEDBACK_KINDS, feedbackConfig, type FeedbackKind } from "@/lib/feedback";
import { errorJson, handle, InputError, readBody, requiredText, text } from "@/lib/http";
import { isOwner } from "@/lib/session";

// The feedback button: turns the owner's note into a GitHub issue. Owner only,
// since the issue goes to a real repository and the site has a public demo.
export async function POST(request: Request) {
  return handle(async () => {
    if (!(await isOwner())) return errorJson("Feedback is only for the site's owner.", 403);

    const config = feedbackConfig();
    if (!config) {
      return errorJson(
        "Feedback isn't connected to GitHub yet: GITHUB_FEEDBACK_TOKEN isn't set on the server.",
        503,
      );
    }

    const body = await readBody(request);
    if (!body) throw new InputError("Expected a JSON body");
    const kind = body.kind;
    if (typeof kind !== "string" || !(kind in FEEDBACK_KINDS)) {
      throw new InputError("Pick bug, feature or design");
    }
    const note = requiredText(body, "note", 5000);
    const page = requiredText(body, "page", 500);
    if (!page.startsWith("/")) throw new InputError("page must be a path on this site");
    const screen = text(body, "screen", 40) ?? null;

    try {
      const issue = await createFeedbackIssue(
        { kind: kind as FeedbackKind, note, page, screen },
        config,
      );
      return Response.json(issue, { status: 201 });
    } catch (err) {
      const reason = err instanceof Error ? err.message : "unknown error";
      return errorJson(`Couldn't send it to GitHub (${reason}). Your note is still in the box.`, 502);
    }
  });
}
