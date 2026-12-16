import { redirect } from "next/navigation";

// Leads now live on the home page (Today), next to your to-dos.
export default function LeadsPage() {
  redirect("/today");
}
