import type { Metadata } from "next";
import { BuilderClient } from "./builder-client";

export const metadata: Metadata = {
  title: "Builder",
  description: "Pick a map and five agents; the comp sheet scores the lineup as you draft.",
};

export default function BuilderPage() {
  return <BuilderClient />;
}
