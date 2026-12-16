import { redirect } from "next/navigation";

// The case study now lives on the landing page.
export default function AboutPage() {
  redirect("/");
}
