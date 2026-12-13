import "server-only";

import type { TransferState } from "@/types/transfers";

const TRANSITIONS: Record<TransferState, TransferState[]> = {
  not_started: ["prepared", "failed"],
  prepared: ["awaiting_client", "in_progress", "needs_attention", "failed", "expired"],
  awaiting_client: ["in_progress", "needs_attention", "failed", "expired"],
  in_progress: ["verifying", "needs_attention", "failed", "expired"],
  verifying: ["completed", "needs_attention", "failed"],
  completed: [],
  needs_attention: ["prepared", "in_progress", "failed", "expired"],
  failed: ["prepared", "expired"],
  expired: ["prepared"],
};

export function canTransition(from: TransferState, to: TransferState) {
  return TRANSITIONS[from].includes(to);
}

export function isTerminalState(state: TransferState) {
  return state === "completed" || state === "expired";
}

export function nextRetryDelaySeconds(attempt: number) {
  const base = 30;
  return Math.min(base * 2 ** Math.max(attempt - 1, 0), 60 * 30);
}
