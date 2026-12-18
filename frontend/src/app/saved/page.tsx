import type { Metadata } from "next";
import { SavedClient } from "./saved-client";

export const metadata: Metadata = {
  title: "Saved comps",
  description: "Comps saved in this browser, with export and import for backups.",
};

export default function SavedPage() {
  return <SavedClient />;
}
