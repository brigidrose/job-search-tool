import { redirect } from "next/navigation";

// Form D leads now live on the Leads page, labeled "Recently funded".
export default function FormDPage() {
  redirect("/leads");
}
