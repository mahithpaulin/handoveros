import type {
  ProviderCapabilities,
  ProviderKey,
  ProviderOperation,
} from "@/types/transfers";

export const PROVIDERS: Record<ProviderKey, ProviderCapabilities> = {
  vercel: {
    provider: "vercel",
    name: "Vercel",
    authorization: "oauth",
    operations: [
      {
        id: "discover_projects",
        label: "List eligible Vercel projects",
        mode: "automated",
        description:
          "Reads projects from the developer's connected Vercel account after OAuth authorization.",
      },
      {
        id: "prepare_claim",
        label: "Create project transfer claim",
        mode: "approval_required",
        description:
          "Creates a time-limited claim request. The developer must confirm; the client accepts the claim in Vercel.",
      },
      {
        id: "client_claim",
        label: "Client accepts Vercel claim",
        mode: "manual",
        description:
          "The client signs in to Vercel and accepts ownership. HandoverOS cannot accept on the client's behalf.",
      },
      {
        id: "verify_ownership",
        label: "Verify Vercel project ownership",
        mode: "automated",
        description:
          "Reads project ownership after the claim and records verified evidence.",
      },
    ],
    notes: [
      "Requires a Vercel connection owned by the developer. OAuth project permissions are in private beta, so an encrypted access-token connection is the reliable fallback.",
      "Claim links expire; expired claims must be regenerated.",
      "A Vercel claim being accepted is not proof of transfer until ownership verification passes.",
    ],
  },
  github: {
    provider: "github",
    name: "GitHub",
    authorization: "oauth",
    operations: [
      {
        id: "discover_repositories",
        label: "Identify repositories",
        mode: "automated",
        description:
          "Lists repositories available to the connected GitHub identity with admin permission.",
      },
      {
        id: "validate_permissions",
        label: "Validate transfer permissions",
        mode: "automated",
        description:
          "Confirms the source account has admin access and the transfer preconditions are met.",
      },
      {
        id: "request_transfer",
        label: "Initiate repository transfer",
        mode: "approval_required",
        description:
          "Sends a documented GitHub repository transfer request after explicit developer and client approval.",
      },
      {
        id: "recipient_acceptance",
        label: "Recipient accepts transfer",
        mode: "manual",
        description:
          "The client accepts the GitHub transfer invitation. GitHub requires recipient confirmation.",
      },
      {
        id: "verify_destination",
        label: "Verify destination ownership",
        mode: "automated",
        description:
          "Checks the repository owner against the client's verified destination account.",
      },
      {
        id: "archive_fallback",
        label: "Source archive fallback",
        mode: "automated",
        description:
          "Downloads a repository archive as a delivery fallback when a live transfer is not possible.",
      },
    ],
    notes: [
      "Repository transfer always requires recipient acceptance; it is never fully hands-off.",
      "The source repository is never deleted by HandoverOS.",
    ],
  },
  supabase: {
    provider: "supabase",
    name: "Supabase",
    authorization: "api_token",
    operations: [
      {
        id: "inspect_projects",
        label: "Inspect source projects",
        mode: "automated",
        description:
          "Reads project, organization and billing metadata with an authorized Management API token.",
      },
      {
        id: "validate_destination",
        label: "Validate destination organization",
        mode: "automated",
        description:
          "Checks that the client's destination organization exists and has the required plan and members.",
      },
      {
        id: "preview_transfer",
        label: "Preview transfer dependencies",
        mode: "automated",
        description:
          "Lists integrations, billing dependencies and warnings that can block a project transfer.",
      },
      {
        id: "transfer_project",
        label: "Transfer project ownership",
        mode: "automated",
        description:
          "Moves the project to the client's organization with the documented Management API transfer endpoint after handover approval.",
      },
      {
        id: "verify_organization",
        label: "Verify destination ownership",
        mode: "automated",
        description:
          "Confirms the project is owned by the client's verified organization after transfer.",
      },
    ],
    notes: [
      "The Management API token must access both the source and destination organization.",
      "Transfers run only after handover approval and a clean transfer preview.",
      "Billing ownership and paid add-ons may need separate action by the client.",
      "Database dumps and storage objects are never deleted during handover.",
    ],
  },
  domain: {
    provider: "domain",
    name: "Domain registrar",
    authorization: "manual",
    operations: [
      {
        id: "record_registrar",
        label: "Record registrar details",
        mode: "automated",
        description:
          "Stores the registrar, domain name and handover instructions for the project.",
      },
      {
        id: "registrar_transfer",
        label: "Registrar-level ownership transfer",
        mode: "manual",
        description:
          "Completed by the developer and client at the registrar. HandoverOS provides provider-specific instructions and records evidence.",
      },
      {
        id: "verify_dns",
        label: "Verify domain and DNS",
        mode: "automated",
        description:
          "Checks authoritative DNS and HTTP availability after configuration.",
      },
    ],
    notes: [
      "Registrar transfers and auth/EPP codes are always handled by the registrar.",
      "HandoverOS never stores registrar passwords or auth codes.",
    ],
  },
};

export const AUTOMATION_LABELS: Record<ProviderOperation["mode"], string> = {
  automated: "Automated",
  approval_required: "Approval required",
  manual: "Manual",
};

export function providerDisplayName(provider: string) {
  if (provider in PROVIDERS) {
    return PROVIDERS[provider as ProviderKey].name;
  }
  return provider === "none" ? "None" : provider;
}
