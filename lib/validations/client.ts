import { z } from "zod";

const optionalText = (max: number) =>
  z.preprocess(
    (value) => {
      if (typeof value !== "string") return undefined;
      const trimmed = value.trim();
      return trimmed.length === 0 ? undefined : trimmed;
    },
    z.string().max(max).optional(),
  );

export const clientInputSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the client's full name.").max(120),
  email: z.string().trim().email("Enter a valid email address.").max(254),
  company: optionalText(120),
  notes: optionalText(2000),
});

export type ClientInput = z.infer<typeof clientInputSchema>;
