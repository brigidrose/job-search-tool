import { getDb } from "@/lib/session";
import type { LeadSnapshot } from "@/lib/types";

// One row per outreach record, plus one row for each tracked lead with no
// outreach yet, so the file holds every tracked lead and every outreach row.
const COLUMNS = [
  "company", "role", "status", "fitScore", "profile", "location", "stage", "contact",
  "contactEmail", "emailStatus", "channel", "template", "sentAt", "responseAt",
  "nextFollowUpAt", "jobUrl", "savedAt", "notes",
] as const;

function csvCell(value: unknown) {
  if (value === null || value === undefined) return "";
  let text = value instanceof Date ? value.toISOString() : String(value);
  // Neutralize spreadsheet formula injection.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export async function GET() {
  const { db } = await getDb();
  const opps = await db.opportunity.findMany({
    where: { savedAt: { not: null }, skippedReason: null },
    include: {
      company: true,
      outreach: { include: { contact: true, template: true }, orderBy: { sentAt: "asc" } },
    },
    orderBy: { savedAt: "desc" },
  });

  const rows: Record<(typeof COLUMNS)[number], unknown>[] = [];
  for (const o of opps) {
    const snapshot = o.snapshot as LeadSnapshot | null;
    const base = {
      company: o.company.name,
      role: o.roleTitle,
      status: o.status,
      fitScore: o.fitScore,
      profile: o.profileName,
      location: snapshot?.location ?? [o.company.city, o.company.state].filter(Boolean).join(", "),
      stage: snapshot?.stage ?? o.company.stage,
      jobUrl: o.jobUrl,
      savedAt: o.savedAt,
      notes: o.notes,
    };
    const empty = { contact: null, contactEmail: null, emailStatus: null, channel: null, template: null, sentAt: null, responseAt: null, nextFollowUpAt: null };
    if (o.outreach.length === 0) rows.push({ ...base, ...empty });
    for (const r of o.outreach) {
      rows.push({
        ...base,
        contact: r.contact?.name,
        contactEmail: r.contact?.email,
        emailStatus: r.contact?.emailStatus,
        channel: r.channel,
        template: r.template?.name,
        sentAt: r.sentAt,
        responseAt: r.responseAt,
        nextFollowUpAt: r.nextFollowUpAt,
      });
    }
  }

  const csv = [COLUMNS.join(","), ...rows.map((r) => COLUMNS.map((c) => csvCell(r[c])).join(","))];
  return new Response(csv.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="scoutreach-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
