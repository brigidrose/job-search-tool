import { runCollectors } from "@/lib/collectors/run";
import { resetDemo } from "@/lib/demo";

export const maxDuration = 300;

// Daily scheduled run (see vercel.json). Vercel Cron sends
// "Authorization: Bearer $CRON_SECRET". The demo is rebuilt afterwards so
// visitors see the new filings.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await runCollectors({ formdDays: 3, budgetMs: 230_000 });
  await resetDemo();
  return Response.json(result);
}
