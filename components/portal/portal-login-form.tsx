"use client";

import { Loader2, Mail } from "lucide-react";
import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  sendPortalLoginAction,
  type PortalActionState,
} from "@/lib/actions/portal";

export function PortalLoginForm() {
  const [state, formAction, pending] = useActionState<
    PortalActionState,
    FormData
  >(sendPortalLoginAction, null);

  return (
    <form action={formAction} className="space-y-4">
      {state?.error ? (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      ) : state?.notice ? (
        <Alert variant="success">
          <AlertDescription>{state.notice}</AlertDescription>
        </Alert>
      ) : null}

      <Field
        label="Email address"
        htmlFor="email"
        hint="Use the address the handover was invited to."
      >
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          required
        />
      </Field>

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Mail className="size-4" />
        )}
        {pending ? "Sending…" : "Email me a sign-in link"}
      </Button>

      <p className="text-center text-xs text-muted-foreground">
        Passwordless sign-in. New clients must use their invitation link first.
      </p>
    </form>
  );
}
