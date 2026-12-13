"use client";

import { Loader2, MailCheck, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  claimHandoverAction,
  sendClaimSignInAction,
  type PortalActionState,
} from "@/lib/actions/portal";

export function ClaimActions({
  token,
  signedIn,
  emailMatches,
  alreadyVerified,
  portalSessionId,
}: {
  token: string;
  signedIn: boolean;
  emailMatches: boolean;
  alreadyVerified: boolean;
  portalSessionId: string;
}) {
  const [claimState, claimAction, claimPending] = useActionState<
    PortalActionState,
    FormData
  >(claimHandoverAction, null);
  const [sendState, sendAction, sendPending] = useActionState<
    PortalActionState,
    FormData
  >(sendClaimSignInAction, null);

  if (signedIn && alreadyVerified) {
    return (
      <Button asChild className="w-full">
        <Link href={`/portal/${portalSessionId}`}>Open client portal</Link>
      </Button>
    );
  }

  if (signedIn && !emailMatches) {
    return null;
  }

  if (signedIn && emailMatches) {
    return (
      <form action={claimAction} className="space-y-3">
        <input type="hidden" name="token" value={token} />
        {claimState?.error ? (
          <Alert variant="destructive">
            <AlertDescription>{claimState.error}</AlertDescription>
          </Alert>
        ) : null}
        <Button type="submit" className="w-full" disabled={claimPending}>
          {claimPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <ShieldCheck className="size-4" />
          )}
          {claimPending ? "Verifying…" : "Confirm my identity"}
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          This binds the handover to your signed-in account and email address.
        </p>
      </form>
    );
  }

  return (
    <form action={sendAction} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      {sendState?.error ? (
        <Alert variant="destructive">
          <AlertDescription>{sendState.error}</AlertDescription>
        </Alert>
      ) : sendState?.notice ? (
        <Alert variant="success">
          <AlertDescription>{sendState.notice}</AlertDescription>
        </Alert>
      ) : null}
      <Button type="submit" className="w-full" disabled={sendPending}>
        {sendPending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <MailCheck className="size-4" />
        )}
        {sendPending ? "Sending…" : "Email me a secure sign-in link"}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        No password needed. The link is sent only to the invited address.
      </p>
    </form>
  );
}
