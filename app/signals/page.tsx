import { redirect } from "next/navigation";

// The Signals feed became the Leads page.
export default function SignalsPage() {
  redirect("/leads");
}
