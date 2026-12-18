import type { Metadata } from "next";
import { MetaClient } from "./meta-client";

export const metadata: Metadata = {
  title: "Meta tiers",
  description: "Per-map agent tiers from ranked win and pick rates, as a tier list or a sortable table.",
};

export default function MetaPage() {
  return <MetaClient />;
}
