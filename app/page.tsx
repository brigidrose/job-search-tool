import { redirect } from "next/navigation";

// Today is the home view.
export default function HomePage() {
  redirect("/today");
}
