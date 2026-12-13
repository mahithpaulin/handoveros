import { Bot, Hand, ShieldCheck } from "lucide-react";

import { AUTOMATION_LABELS } from "@/lib/integrations/registry";
import { cn } from "@/lib/utils";
import type { ProviderCapabilities } from "@/types/transfers";

const MODE_STYLES = {
  automated:
    "bg-success/10 text-success dark:bg-success/15",
  approval_required:
    "bg-warning/15 text-warning-foreground dark:text-warning",
  manual: "bg-muted text-muted-foreground",
} as const;

const MODE_ICONS = {
  automated: Bot,
  approval_required: ShieldCheck,
  manual: Hand,
} as const;

export function ProviderCapabilityCard({
  capabilities,
}: {
  capabilities: ProviderCapabilities;
}) {
  return (
    <div className="rounded-xl border border-border/80 bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">{capabilities.name}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Authorization:{" "}
            {capabilities.authorization === "oauth"
              ? "OAuth"
              : capabilities.authorization === "api_token"
                ? "API token"
                : "Manual / guided"}
          </p>
        </div>
        <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground uppercase">
          {capabilities.provider}
        </span>
      </div>

      <ul className="mt-4 space-y-2.5">
        {capabilities.operations.map((operation) => {
          const Icon = MODE_ICONS[operation.mode];
          return (
            <li key={operation.id} className="flex items-start gap-2.5">
              <Icon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium">{operation.label}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                      MODE_STYLES[operation.mode],
                    )}
                  >
                    {AUTOMATION_LABELS[operation.mode]}
                  </span>
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {operation.description}
                </p>
              </div>
            </li>
          );
        })}
      </ul>

      {capabilities.notes.length > 0 ? (
        <div className="mt-4 rounded-lg bg-muted/40 p-3">
          <p className="mb-1 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
            Important
          </p>
          <ul className="space-y-1 text-xs leading-relaxed text-muted-foreground">
            {capabilities.notes.map((note) => (
              <li key={note}>• {note}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
