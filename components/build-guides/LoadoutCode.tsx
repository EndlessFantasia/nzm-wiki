"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function LoadoutCode({ code }: { code: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  useEffect(() => {
    if (status === "idle") return;
    const timer = window.setTimeout(() => setStatus("idle"), 2500);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setStatus("copied");
    } catch {
      input.current?.focus();
      input.current?.select();
      setStatus("manual");
    }
  }

  return (
    <div className="flex min-w-0 items-center gap-2 rounded-control border border-line bg-surface-inset pl-3 text-sm sm:w-full sm:max-w-md sm:gap-3">
      <span className="shrink-0 text-xs text-foreground-muted">背包改枪码</span>
      <input ref={input} value={code} readOnly aria-label="背包改枪码"
        onFocus={(e) => e.currentTarget.select()}
        className="min-w-0 flex-1 bg-transparent font-mono text-foreground-secondary outline-none focus-visible:underline" />
      <button type="button" onClick={copy} aria-label="复制背包改枪码"
        className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 px-3 text-accent outline-none hover:underline focus-visible:underline">
        {status === "copied" ? <Check size={15} /> : <Copy size={15} />}
        <span aria-live="polite">{status === "copied" ? "已复制" : status === "manual" ? "请手动复制" : "复制"}</span>
      </button>
    </div>
  );
}
