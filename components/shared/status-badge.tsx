import { cn } from "@/lib/utils";
import type { ProjectStatus } from "@/types/database";
import type { HandoverSessionStatus } from "@/types/transfers";

const LABELS: Record<string, { label: string; className: string }> = {
  draft: { label: "Draft", className: "bg-muted text-muted-foreground" },
  in_handover: {
    label: "In handover",
    className: "bg-warning/15 text-warning-foreground dark:text-warning",
  },
  transferred: {
    label: "Transferred",
    className: "bg-success/10 text-success dark:bg-success/15",
  },
  archived: { label: "Archived", className: "bg-muted text-muted-foreground" },
  invited: { label: "Invited", className: "bg-primary/10 text-primary" },
  client_verified: {
    label: "Client verified",
    className: "bg-primary/10 text-primary",
  },
  approved: {
    label: "Approved",
    className: "bg-warning/15 text-warning-foreground dark:text-warning",
  },
  in_progress: {
    label: "In progress",
    className: "bg-warning/15 text-warning-foreground dark:text-warning",
  },
  completed: {
    label: "Completed",
    className: "bg-success/10 text-success dark:bg-success/15",
  },
  cancelled: { label: "Cancelled", className: "bg-muted text-muted-foreground" },
  needs_attention: {
    label: "Needs attention",
    className: "bg-destructive/10 text-destructive",
  },
  failed: { label: "Failed", className: "bg-destructive/10 text-destructive" },
  expired: { label: "Expired", className: "bg-muted text-muted-foreground" },
  not_started: { label: "Not started", className: "bg-muted text-muted-foreground" },
  prepared: { label: "Prepared", className: "bg-primary/10 text-primary" },
  awaiting_client: {
    label: "Awaiting client",
    className: "bg-primary/10 text-primary",
  },
  verifying: {
    label: "Verifying",
    className: "bg-warning/15 text-warning-foreground dark:text-warning",
  },
};

export function StatusBadge({
  status,
  className,
}: {
  status: ProjectStatus | HandoverSessionStatus | string;
  className?: string;
}) {
  const entry = LABELS[status] ?? {
    label: status.replaceAll("_", " "),
    className: "bg-muted text-muted-foreground",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize",
        entry.className,
        className,
      )}
    >
      {entry.label}
    </span>
  );
}
