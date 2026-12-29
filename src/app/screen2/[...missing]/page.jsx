import { notFound } from "next/navigation";

export const metadata = { title: "Page not found" };

/** Without this, a wrong turn under Screen 2 would show the main app’s 404. */
export default function MissingScreen() {
  notFound();
}
