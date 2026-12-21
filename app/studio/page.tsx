import type { Metadata } from "next";
import { Studio } from "./Studio";

export const metadata: Metadata = {
  title: "创作者中心",
  description: "逆战未来维基创作者工作区",
  robots: { index: false, follow: false, nocache: true },
  referrer: "strict-origin",
  alternates: { canonical: "/studio" },
};

export default function StudioPage() {
  return <Studio />;
}
