import { z } from "zod";

export const HOSTING_PROVIDERS = [
  { value: "vercel", label: "Vercel" },
  { value: "other", label: "Other hosting" },
  { value: "none", label: "No hosting provider" },
] as const;

export const REPOSITORY_PROVIDERS = [
  { value: "github", label: "GitHub" },
  { value: "other", label: "Other repository host" },
  { value: "none", label: "No repository" },
] as const;

export const DATABASE_PROVIDERS = [
  { value: "supabase", label: "Supabase" },
  { value: "other", label: "Other database provider" },
  { value: "none", label: "No database" },
] as const;

export const DOMAIN_PROVIDERS = [
  { value: "cloudflare", label: "Cloudflare Registrar" },
  { value: "namecheap", label: "Namecheap" },
  { value: "godaddy", label: "GoDaddy" },
  { value: "google_domains", label: "Google Domains / Squarespace" },
  { value: "other", label: "Other registrar" },
  { value: "none", label: "No custom domain" },
] as const;

function values<T extends readonly { value: string }[]>(items: T) {
  return items.map((item) => item.value) as [string, ...string[]];
}

const optionalText = (max: number) =>
  z.preprocess(
    (value) => {
      if (typeof value !== "string") return undefined;
      const trimmed = value.trim();
      return trimmed.length === 0 ? undefined : trimmed;
    },
    z.string().max(max).optional(),
  );

const optionalUuid = z.preprocess(
  (value) => {
    if (typeof value !== "string") return undefined;
    const trimmed = value.trim();
    return trimmed.length === 0 ? undefined : trimmed;
  },
  z.string().uuid("Select a valid client.").optional(),
);

const httpUrl = z
  .string()
  .trim()
  .url("Enter a valid website URL, including https://")
  .max(2048)
  .refine((value) => {
    try {
      const protocol = new URL(value).protocol;
      return protocol === "https:" || protocol === "http:";
    } catch {
      return false;
    }
  }, "Only http and https URLs are supported.");

export const projectInputSchema = z
  .object({
    name: z.string().trim().min(2, "Enter a project name.").max(120),
    websiteUrl: httpUrl,
    description: optionalText(2000),
    clientId: optionalUuid,
    hostingProvider: z.enum(values(HOSTING_PROVIDERS)),
    repositoryProvider: z.enum(values(REPOSITORY_PROVIDERS)),
    databaseProvider: z.enum(values(DATABASE_PROVIDERS)),
    domainProvider: z.enum(values(DOMAIN_PROVIDERS)),
    domainName: z.preprocess(
      (value) => {
        if (typeof value !== "string") return undefined;
        const trimmed = value.trim().toLowerCase();
        return trimmed.length === 0 ? undefined : trimmed;
      },
      z
        .string()
        .max(253)
        .regex(
          /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/,
          "Enter a domain without protocol or path.",
        )
        .optional(),
    ),
    repoFullName: z.preprocess(
      (value) => {
        if (typeof value !== "string") return undefined;
        const trimmed = value.trim();
        return trimmed.length === 0 ? undefined : trimmed;
      },
      z
        .string()
        .max(200)
        .regex(
          /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/,
          "Use the owner/repository format.",
        )
        .optional(),
    ),
    vercelProjectId: optionalText(120),
    supabaseProjectRef: optionalText(64),
  })
  .superRefine((value, ctx) => {
    if (value.domainProvider !== "none" && !value.domainName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["domainName"],
        message: "Enter the domain name to hand over.",
      });
    }
    if (value.repositoryProvider === "github" && !value.repoFullName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["repoFullName"],
        message: "Enter the GitHub repository (owner/repo).",
      });
    }
  });

export type ProjectInput = z.infer<typeof projectInputSchema>;

export const projectStatusSchema = z.enum([
  "draft",
  "in_handover",
  "transferred",
  "archived",
]);
