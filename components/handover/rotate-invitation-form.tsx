"use client";

import { Loader2, RefreshCw } from "lucide-react";
import { useActionState } from "react";

import { InviteLinkBox } from "@/components/handover/invite-link";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  rotateInvitationAction,
  type HandoverActionState,
} from "@/lib/actions/handovers";

export function RotateInvitationForm({
  sessionId,
  canRotate,
}: {
  sessionId: string;
  canRotate: boolean;
}) {
  const [state, formAction, pending] = useActionState<
    HandoverActionState,
    FormData
  >(rotateInvitationAction, null);

  return (
    <div className="space-y-3">
      <form action={formAction} className="space-y-2">
        <input type="hidden" name="sessionId" value={sessionId} />
        {state?.error ? (
          <Alert variant="destructive">
            <AlertDescription>{state.error}</AlertDescription>
          </Alert>
        ) : null}
        {canRotate ? (
          <Button type="submit" size="sm" variant="outline" disabled={pending}>
            {pending ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <RefreshCw className="size-3.5" />
            )}
            {pending ? "Rotating…" : "Rotate invitation link"}
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground">
            The client has verified their identity. They can sign in from the
            client portal; rotating the invite is no longer necessary.
          </p>
        )}
      </form>
      {state?.inviteUrl ? <InviteLinkBox url={state.inviteUrl} /> : null}
    </div>
  );
}
