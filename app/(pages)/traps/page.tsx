import type { Metadata } from "next";
import { getAllTraps } from "@/lib/traps";
import TrapsClient from "./client";

export const metadata: Metadata = {
  title: "陷阱图鉴",
  description: "按位置、用途和价格查找塔防陷阱，查看等级属性、攻击周期与挑战科技效果。",
  alternates: { canonical: "/traps" },
};

export default async function TrapsPage() {
  const traps = await getAllTraps();
  return <TrapsClient traps={traps} />;
}
