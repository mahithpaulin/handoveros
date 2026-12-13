"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant="destructive"
      size="sm"
      disabled={pending}
      onClick={(event) => {
        if (
          !window.confirm(
            `${label} This action cannot be undone. Existing handover records may prevent deletion.`,
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      {pending ? (
        <Loader2 className="size-3.5 animate-spin" />
      ) : (
        <Trash2 className="size-3.5" />
      )}
      {pending ? "Deleting…" : label}
    </Button>
  );
}

export function DeleteClientForm({
  action,
  clientId,
  label = "Delete client",
}: {
  action: (formData: FormData) => void | Promise<void>;
  clientId: string;
  label?: string;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="id" value={clientId} />
      <SubmitButton label={label} />
    </form>
  );
}
