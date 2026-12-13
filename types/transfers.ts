export type ProviderKey = "vercel" | "github" | "supabase" | "domain";

export type TransferState =
  | "not_started"
  | "prepared"
  | "awaiting_client"
  | "in_progress"
  | "verifying"
  | "completed"
  | "needs_attention"
  | "failed"
  | "expired";

export const TRANSFER_STATES: TransferState[] = [
  "not_started",
  "prepared",
  "awaiting_client",
  "in_progress",
  "verifying",
  "completed",
  "needs_attention",
  "failed",
  "expired",
];

export const TRANSFER_STATE_LABELS: Record<TransferState, string> = {
  not_started: "Not started",
  prepared: "Prepared",
  awaiting_client: "Awaiting client",
  in_progress: "In progress",
  verifying: "Verifying",
  completed: "Completed",
  needs_attention: "Needs attention",
  failed: "Failed",
  expired: "Expired",
};

export type HandoverSessionStatus =
  | "draft"
  | "invited"
  | "client_verified"
  | "approved"
  | "in_progress"
  | "verifying"
  | "needs_attention"
  | "completed"
  | "cancelled";

export type TaskStatus = TransferState;

export interface ProviderOperation {
  id: string;
  label: string;
  mode: "automated" | "approval_required" | "manual";
  description: string;
}

export interface ProviderCapabilities {
  provider: ProviderKey;
  name: string;
  authorization: "oauth" | "api_token" | "manual";
  operations: ProviderOperation[];
  notes: string[];
}

export interface TransferTask {
  id: string;
  handover_session_id: string;
  provider: ProviderKey | "system";
  operation: string;
  status: TransferState;
  attempt_count: number;
  max_attempts: number;
  idempotency_key: string;
  payload: Record<string, unknown>;
  result: Record<string, unknown> | null;
  last_error: string | null;
  scheduled_at: string;
  started_at: string | null;
  timeout_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}
