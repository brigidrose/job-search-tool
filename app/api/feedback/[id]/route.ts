import { ownerDb } from "@/lib/db";
import { errorJson, handle, InputError, readBody } from "@/lib/http";
import { canUseFeedback } from "@/lib/session";
import { toFeedbackItem } from "@/lib/feedback";

// Mark a feedback note done (or open again), or delete it. Owner only.

export async function PATCH(request: Request, ctx: RouteContext<"/api/feedback/[id]">) {
  return handle(async () => {
    if (!(await canUseFeedback())) return errorJson("Feedback is only for the site's owner.", 403);
    const { id } = await ctx.params;
    const body = await readBody(request);
    if (!body || typeof body.done !== "boolean") throw new InputError("done must be true or false");
    const existing = await ownerDb.feedback.findUnique({ where: { id } });
    if (!existing) return errorJson("Note not found", 404);
    const row = await ownerDb.feedback.update({
      where: { id },
      data: { doneAt: body.done ? (existing.doneAt ?? new Date()) : null },
    });
    return Response.json(toFeedbackItem(row));
  });
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/feedback/[id]">) {
  if (!(await canUseFeedback())) return errorJson("Feedback is only for the site's owner.", 403);
  const { id } = await ctx.params;
  const { count } = await ownerDb.feedback.deleteMany({ where: { id } });
  if (count === 0) return errorJson("Note not found", 404);
  return Response.json({ ok: true });
}
