"use client";

import { Loader2, Send } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";

import { InviteLinkBox } from "@/components/handover/invite-link";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  createHandoverAction,
  type HandoverActionState,
} from "@/lib/actions/handovers";

export function StartHandoverForm({
  projectId,
  disabledReason,
}: {
  projectId: string;
  disabledReason?: string;
}) {
  const [state, formAction, pending] = useActionState<
    HandoverActionState,
    FormData
  >(createHandoverAction, null);

  if (state?.inviteUrl) {
    return (
      <div className="space-y-3">
        <p className="text-sm font-medium">Invitation ready</p>
        <InviteLinkBox url={state.inviteUrl} />
        {state.sessionId ? (
          <Button asChild size="sm" variant="outline">
            <Link href={`/dashboard/handovers/${state.sessionId}`}>
              Open handover
            </Link>
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="projectId" value={projectId} />
      {state?.error ? (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      ) : null}
      {disabledReason ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {disabledReason}
        </p>
      ) : (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Creates a single-use invitation tied to the client&apos;s email. The
          client verifies their identity before you can approve the transfer.
        </p>
      )}
      <Button type="submit" size="sm" disabled={pending || Boolean(disabledReason)}>
        {pending ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <Send className="size-3.5" />
        )}
        {pending ? "Creating…" : "Create handover invite"}
      </Button>
    </form>
  );
}
