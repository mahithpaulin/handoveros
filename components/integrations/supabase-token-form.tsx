"use client";

import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  connectSupabaseTokenAction,
  type SupabaseTokenState,
} from "@/lib/actions/integrations";

export function SupabaseTokenForm({ connected }: { connected: boolean }) {
  const [state, formAction, pending] = useActionState<SupabaseTokenState, FormData>(
    connectSupabaseTokenAction,
    null,
  );

  return (
    <form action={formAction} className="space-y-3 rounded-lg border border-border/70 p-3">
      <Field
        label={connected ? "Replace Management API token" : "Management API token"}
        htmlFor="supabase-token"
        hint="Create a personal access token at supabase.com/dashboard/account/tokens. It needs access to both organizations. The token is encrypted at rest and never displayed again."
      >
        <Input
          id="supabase-token"
          name="token"
          type="password"
          autoComplete="off"
          placeholder="sbp_..."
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
