import type { Metadata } from "next";
import ReleasePage from "../s4-5/page";

// Keep previously shared S4.5 links and section anchors working on static hosts.
export const metadata: Metadata = {
  title: "S4.5 更新内容",
  alternates: { canonical: "/s4-5" },
  robots: { index: false },
};

export default ReleasePage;
