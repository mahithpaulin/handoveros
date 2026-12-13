import type { ProviderKey } from "@/types/transfers";

export const TASK_PROVIDER_LABELS: Record<ProviderKey | "system", string> = {
  vercel: "Vercel",
  github: "GitHub",
  supabase: "Supabase",
  domain: "Domain / DNS",
  system: "Website",
};

const OPERATION_LABELS: Record<string, string> = {
  verify_site_availability: "Verify website availability",
  prepare_claim: "Prepare Vercel ownership claim",
  verify_permissions: "Validate GitHub transfer permissions",
  request_transfer: "Request GitHub repository transfer",
  validate_destination: "Validate destination organization",
  preview_transfer: "Preview transfer dependencies",
  transfer_project: "Transfer project ownership",
  verify_ownership: "Verify ownership at destination",
  verify_domain: "Verify domain and DNS",
  archive_fallback: "Create source repository archive",
};

export function taskOperationLabel(operation: string) {
  return OPERATION_LABELS[operation] ?? operation.replaceAll("_", " ");
}

export function taskProviderLabel(provider: string) {
  return TASK_PROVIDER_LABELS[provider as ProviderKey | "system"] ?? provider;
}
