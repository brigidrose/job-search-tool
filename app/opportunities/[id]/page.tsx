import { notFound, redirect } from "next/navigation";
import { getDb } from "@/lib/session";

// Old opportunity links now open the company page.
export default async function OpportunityPage({ params }: PageProps<"/opportunities/[id]">) {
  const { id } = await params;
  const { db } = await getDb();
  const opp = await db.opportunity.findUnique({ where: { id }, select: { companyId: true } });
  if (!opp) notFound();
  redirect(`/companies/${opp.companyId}`);
}
