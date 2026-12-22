import { Lightbulb } from "lucide-react";
import type { ReactNode } from "react";

interface TipsProps {
  children: ReactNode;
  title?: string;
}

export function Tips({ children, title }: TipsProps) {
  return (
    <div
      role="note"
      aria-label={title || "Tips"}
      className="not-prose my-4 rounded-panel border border-line bg-surface-2 bg-linear-to-r from-accent/5 to-transparent to-60% px-4 py-3.5 sm:px-5 sm:py-4"
    >
      <div className="mb-2 flex items-center gap-3">
        <span className="flex shrink-0 items-center gap-1.5 text-xs font-bold tracking-widest text-accent uppercase">
          <Lightbulb aria-hidden="true" className="size-4" />
          Tips
        </span>
        {title && (
          <span className="border-l border-line-strong pl-3 text-sm leading-4 font-semibold wrap-anywhere text-foreground">
            {title}
          </span>
        )}
      </div>
      <div className="space-y-2 text-sm leading-6 text-pretty wrap-anywhere text-foreground-secondary marker:text-accent sm:text-[15px] sm:leading-7 [&>p:only-child]:text-balance [&_a]:underline [&_li+li]:mt-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_strong]:inline-block [&_strong]:max-w-full [&_strong]:font-semibold [&_strong]:text-accent! [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </div>
    </div>
  );
}
