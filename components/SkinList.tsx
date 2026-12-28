"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { revealLocatedTarget } from "@/lib/locate-target";

export function SkinList({ children }: { children: ReactNode }) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    function locate() {
      const id = window.location.hash.slice(1);
      const target = id && document.getElementById(id);
      if (target && list.current?.contains(target)) revealLocatedTarget(target);
    }
    const frame = window.requestAnimationFrame(locate);
    window.addEventListener("hashchange", locate);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", locate);
    };
  }, []);

  return <ul ref={list} className="grid grid-cols-2 gap-2 sm:grid-cols-4">{children}</ul>;
}
