"use client";

import { Loader2 } from "lucide-react";
import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  updateProfileAction,
  type ProfileFormState,
} from "@/lib/actions/profile";
import type { Tables } from "@/types/database";

export function SettingsForm({ profile }: { profile: Tables<"profiles"> | null }) {
  const [state, formAction, pending] = useActionState<
    ProfileFormState,
    FormData
  >(updateProfileAction, null);

  return (
    <form action={formAction} className="space-y-5">
      {state?.error ? (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      ) : null}
      {state?.success ? (
        <Alert variant="success">
          <AlertDescription>{state.success}</AlertDescription>
        </Alert>
      ) : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Full name" htmlFor="fullName">
          <Input
            id="fullName"
            name="fullName"
            defaultValue={profile?.full_name ?? ""}
            autoComplete="name"
            required
          />
        </Field>
        <Field label="Company" htmlFor="companyName" optional>
          <Input
            id="companyName"
            name="companyName"
            defaultValue={profile?.company_name ?? ""}
            autoComplete="organization"
          />
        </Field>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : null}
        {pending ? "Saving…" : "Save profile"}
      </Button>
    </form>
  );
}
