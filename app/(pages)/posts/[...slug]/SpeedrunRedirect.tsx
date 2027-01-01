"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { speedrunLegacyHash } from "@/lib/hunting-speedrun";

export function SpeedrunRedirect() {
  const router = useRouter();
  useEffect(() => {
    const { search, hash } = window.location;
    router.replace(`/hunting-speedrun${search}${speedrunLegacyHash(hash)}`);
  }, [router]);
  return <Link href="/hunting-speedrun" className="text-accent hover:underline">猎场竞速图鉴</Link>;
}
