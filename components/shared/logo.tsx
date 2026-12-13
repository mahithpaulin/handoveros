import { ArrowLeftRight } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

export function Logo({
  href = "/",
  className,
  compact = false,
}: {
  href?: string;
  className?: string;
  compact?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
      aria-label="HandoverOS home"
    >
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
        <ArrowLeftRight className="size-4" strokeWidth={2.25} />
      </span>
      {!compact ? (
        <span className="text-[15px] font-semibold tracking-tight">
          Handover<span className="text-muted-foreground">OS</span>
        </span>
      ) : null}
    </Link>
  );
}
