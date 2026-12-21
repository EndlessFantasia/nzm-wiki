import type { Metadata } from "next";
import { Suspense } from "react";
import { PublicBuilds } from "@/components/build-guides/PublicBuilds";
import { getBuildCatalog } from "@/lib/build-catalog";
import { getBuildGuideSummaries } from "@/lib/build-guides";

export const metadata: Metadata = {
  title: "搭配攻略",
  description: "逆战未来 S4.5 猎场武器、插件、光暗被动与赛季天赋搭配攻略。",
  alternates: { canonical: "/builds" },
};

export default async function BuildsPage() {
  const [legacy, catalog] = await Promise.all([getBuildGuideSummaries(), getBuildCatalog()]);

  return (
    <div className="[--guide-accent:#e6b656] [--guide-muted:#b5b5bb] [--guide-text:#e4e4e7]">
      <Suspense fallback={<p className="py-6 text-foreground-muted">正在加载搭配攻略…</p>}>
        <PublicBuilds catalog={catalog} legacy={legacy} />
      </Suspense>
    </div>
  );
}
