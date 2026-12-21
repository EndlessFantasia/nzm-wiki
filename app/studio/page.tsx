import type { Metadata } from "next";
import { Studio } from "./Studio";
import { getBuildCatalog } from "@/lib/build-catalog";

export const metadata: Metadata = {
  title: "创作者中心",
  description: "逆战未来维基创作者工作区",
  robots: { index: false, follow: false, nocache: true },
  referrer: "strict-origin",
  alternates: { canonical: "/studio" },
};

export default async function StudioPage() {
  return <Studio catalog={await getBuildCatalog()} />;
}
