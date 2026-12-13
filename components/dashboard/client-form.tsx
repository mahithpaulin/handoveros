"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  createClientAction,
  updateClientAction,
  type ClientFormState,
} from "@/lib/actions/clients";
import type { Tables } from "@/types/database";

export function ClientForm({ client }: { client?: Tables<"clients"> }) {
  const action = client ? updateClientAction : createClientAction;
  const [state, formAction, pending] = useActionState<ClientFormState, FormData>(
    action,
    null,
  );
  const errors = state?.fieldErrors ?? {};

  return (
    <form action={formAction} className="space-y-6">
      {client ? <input type="hidden" name="id" value={client.id} /> : null}

      {state?.error ? (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label="Full name"
          htmlFor="fullName"
          error={errors.fullName}
          className="sm:col-span-1"
        >
          <Input
            id="fullName"
            name="fullName"
            defaultValue={client?.full_name ?? ""}
            placeholder="Jordan Blake"
            autoComplete="name"
            required
          />
        </Field>
        <Field
          label="Email"
          htmlFor="email"
          error={errors.email}
          hint="Used to verify the client when they claim the handover."
        >
          <Input
            id="email"
            name="email"
            type="email"
            defaultValue={client?.email ?? ""}
            placeholder="jordan@company.com"
            autoComplete="email"
            required
          />
        </Field>
        <Field
          label="Company"
          htmlFor="company"
          error={errors.company}
          optional
          className="sm:col-span-2"
        >
          <Input
            id="company"
            name="company"
            defaultValue={client?.company ?? ""}
            placeholder="Blake & Co."
          />
        </Field>
        <Field
          label="Internal notes"
          htmlFor="notes"
          error={errors.notes}
          optional
          hint="Only visible to you. Never shown in the client portal."
          className="sm:col-span-2"
        >
          <Textarea
            id="notes"
            name="notes"
            defaultValue={client?.notes ?? ""}
            placeholder="Preferred contact times, billing context, anything useful before handover."
            rows={4}
          />
        </Field>
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button asChild type="button" variant="outline">
          <Link
            href={client ? `/dashboard/clients/${client.id}` : "/dashboard/clients"}
          >
            Cancel
          </Link>
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : null}
          {pending
            ? "Saving…"
            : client
              ? "Save changes"
              : "Create client"}
        </Button>
      </div>
    </form>
  );
}
