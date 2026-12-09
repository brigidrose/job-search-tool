import { after } from "next/server";
import { previewApplied, recordApplied } from "@/lib/applied";
import { checkCompanyBoard } from "@/lib/collectors/boards";
import { findDomain } from "@/lib/companies";
import { DEMO_MAX_OPPORTUNITIES, demoFetchAllowed } from "@/lib/demo";
import { handle, InputError, readBody, requiredText, text, url } from "@/lib/http";
import { getSearchProfile } from "@/lib/search-profile-server";
import { getDb } from "@/lib/session";

// "I just applied". Step 1 (preview: true) reads the job link; step 2 records
// the application with whatever the user corrected.
export async function POST(request: Request) {
  return handle(async () => {
    const { db, isDemo } = await getDb();
    const body = await readBody(request);
    if (!body) throw new InputError("Invalid JSON body");
    const jobUrl = url(body, "jobUrl");
    if (!jobUrl) throw new InputError("Paste the link to the job you applied for");

    if (body.preview === true) {
      if (isDemo && !(await demoFetchAllowed(db))) {
        return Response.json({ jobUrl, companyName: "", roleTitle: null, location: null, source: "link" });
      }
      return Response.json(await previewApplied(jobUrl, db));
    }

    if (isDemo && (await db.opportunity.count()) >= DEMO_MAX_OPPORTUNITIES) {
      throw new InputError("The demo is full for this hour. It resets soon.");
    }
    const days = body.followUpDays === undefined ? undefined : Number(body.followUpDays);
    if (days !== undefined && (!Number.isInteger(days) || days < 0 || days > 60)) {
      throw new InputError("followUpDays must be 0–60");
    }
    const profile = await getSearchProfile(db);
    const result = await recordApplied(
      db,
      {
        jobUrl,
        companyName: requiredText(body, "companyName", 120),
        roleTitle: text(body, "roleTitle", 200) ?? null,
        location: text(body, "location", 200) ?? null,
        followUpDays: days,
      },
      profile,
    );
    if (!isDemo || (await demoFetchAllowed(db))) {
      after(async () => {
        await findDomain(db, result.companyId).catch(() => null);
        await checkCompanyBoard(db, result.companyId, profile).catch(() => null);
      });
    }
    return Response.json(result, { status: 201 });
  });
}
