import { redirect } from "next/navigation";

// Form D leads now live in the Signals feed, labeled "Recently funded".
export default function FormDPage() {
  redirect("/signals");
}
