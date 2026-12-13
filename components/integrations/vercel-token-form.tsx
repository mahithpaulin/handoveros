"use client";

import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  connectVercelTokenAction,
  type VercelTokenState,
} from "@/lib/actions/integrations";

export function VercelTokenForm({ connected }: { connected: boolean }) {
  const [state, formAction, pending] = useActionState<VercelTokenState, FormData>(
    connectVercelTokenAction,
    null,
  );

  return (
    <form action={formAction} className="space-y-3 rounded-lg border border-border/70 p-3">
      <Field
        label={connected ? "Replace Vercel access token" : "Vercel access token"}
        htmlFor="vercel-token"
        hint="Vercel OAuth project permissions are still private beta. If OAuth cannot access projects, create a token at vercel.com/account/tokens with access to the project's account or team. It is encrypted at rest and never displayed again."
      >
        <Input
          id="vercel-token"
          name="token"
          type="password"
          autoComplete="off"
          placeholder="Vercel access token"
          required
        />
      </Field>
      {state?.error ? (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      ) : null}
      {state?.notice ? (
        <Alert variant="success">
          <AlertDescription>{state.notice}</AlertDescription>
        </Alert>
      ) : null}
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Validating..." : connected ? "Replace token" : "Save token"}
      </Button>
    </form>
  );
}
