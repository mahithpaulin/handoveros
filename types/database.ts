export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type ProjectStatus = "draft" | "in_handover" | "transferred" | "archived";
export type IntegrationStatus = "disconnected" | "connected" | "needs_attention" | "error";

type Timestamps = {
  created_at: string;
  updated_at: string;
};

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string | null;
          full_name: string | null;
          company_name: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email?: string | null;
          full_name?: string | null;
          company_name?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          email?: string | null;
          full_name?: string | null;
          company_name?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      clients: {
        Row: {
          id: string;
          developer_id: string;
          full_name: string;
          email: string;
          company: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          developer_id: string;
          full_name: string;
          email: string;
          company?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          full_name?: string;
          email?: string;
          company?: string | null;
          notes?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      projects: {
        Row: {
          id: string;
          developer_id: string;
          client_id: string | null;
          name: string;
          website_url: string;
          description: string | null;
          hosting_provider: string;
          repository_provider: string;
          database_provider: string;
          domain_provider: string;
          domain_name: string | null;
          repo_full_name: string | null;
          vercel_project_id: string | null;
          vercel_team_id: string | null;
          supabase_project_ref: string | null;
          status: ProjectStatus;
        } & Timestamps;
        Insert: {
          id?: string;
          developer_id: string;
          client_id?: string | null;
          name: string;
          website_url: string;
          description?: string | null;
          hosting_provider?: string;
          repository_provider?: string;
          database_provider?: string;
          domain_provider?: string;
          domain_name?: string | null;
          repo_full_name?: string | null;
          vercel_project_id?: string | null;
          vercel_team_id?: string | null;
          supabase_project_ref?: string | null;
          status?: ProjectStatus;
        } & Partial<Timestamps>;
        Update: {
          client_id?: string | null;
          name?: string;
          website_url?: string;
          description?: string | null;
          hosting_provider?: string;
          repository_provider?: string;
          database_provider?: string;
          domain_provider?: string;
          domain_name?: string | null;
          repo_full_name?: string | null;
          vercel_project_id?: string | null;
          vercel_team_id?: string | null;
          supabase_project_ref?: string | null;
          status?: ProjectStatus;
          updated_at?: string;
        };
        Relationships: [];
      };
      integrations: {
        Row: {
          id: string;
          developer_id: string;
          provider: string;
          status: IntegrationStatus;
          account_label: string | null;
          scopes: string[] | null;
          metadata: Json;
          last_checked_at: string | null;
        } & Timestamps;
        Insert: {
          id?: string;
          developer_id: string;
          provider: string;
          status?: IntegrationStatus;
          account_label?: string | null;
          scopes?: string[] | null;
          metadata?: Json;
          last_checked_at?: string | null;
        } & Partial<Timestamps>;
        Update: {
          status?: IntegrationStatus;
          account_label?: string | null;
          scopes?: string[] | null;
          metadata?: Json;
          last_checked_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      integration_secrets: {
        Row: {
          integration_id: string;
          encrypted_credentials: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          integration_id: string;
          encrypted_credentials: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          encrypted_credentials?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      handover_sessions: {
        Row: {
          id: string;
          project_id: string;
          developer_id: string;
          client_id: string;
          status: string;
          token_hash: string;
          token_expires_at: string;
          client_email: string;
          client_identity_id: string | null;
          client_verified_at: string | null;
          approved_at: string | null;
          completed_at: string | null;
          receipt_confirmed_at: string | null;
          cancelled_at: string | null;
        } & Timestamps;
        Insert: {
          id?: string;
          project_id: string;
          developer_id: string;
          client_id: string;
          status?: string;
          token_hash: string;
          token_expires_at: string;
          client_email: string;
          client_identity_id?: string | null;
          client_verified_at?: string | null;
          approved_at?: string | null;
          completed_at?: string | null;
          receipt_confirmed_at?: string | null;
          cancelled_at?: string | null;
        } & Partial<Timestamps>;
        Update: {
          status?: string;
          token_hash?: string;
          token_expires_at?: string;
          client_email?: string;
          client_identity_id?: string | null;
          client_verified_at?: string | null;
          approved_at?: string | null;
          completed_at?: string | null;
          receipt_confirmed_at?: string | null;
          cancelled_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      handover_accounts: {
        Row: {
          id: string;
          handover_session_id: string;
          provider: "vercel" | "github" | "supabase" | "domain";
          account_identifier: string;
          account_label: string | null;
          verification_method: string | null;
          verified_at: string | null;
          metadata: Json;
        } & Timestamps;
        Insert: {
          id?: string;
          handover_session_id: string;
          provider: "vercel" | "github" | "supabase" | "domain";
          account_identifier: string;
          account_label?: string | null;
          verification_method?: string | null;
          verified_at?: string | null;
          metadata?: Json;
        } & Partial<Timestamps>;
        Update: {
          account_identifier?: string;
          account_label?: string | null;
          verification_method?: string | null;
          verified_at?: string | null;
          metadata?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      transfer_tasks: {
        Row: {
          id: string;
          handover_session_id: string;
          provider: string;
          operation: string;
          status: string;
          attempt_count: number;
          max_attempts: number;
          idempotency_key: string;
          payload: Json;
          result: Json | null;
          last_error: string | null;
          scheduled_at: string;
          started_at: string | null;
          timeout_at: string | null;
          completed_at: string | null;
        } & Timestamps;
        Insert: {
          id?: string;
          handover_session_id: string;
          provider: string;
          operation: string;
          status?: string;
          attempt_count?: number;
          max_attempts?: number;
          idempotency_key: string;
          payload?: Json;
          result?: Json | null;
          last_error?: string | null;
          scheduled_at?: string;
          started_at?: string | null;
          timeout_at?: string | null;
          completed_at?: string | null;
        } & Partial<Timestamps>;
        Update: {
          status?: string;
          attempt_count?: number;
          payload?: Json;
          result?: Json | null;
          last_error?: string | null;
          scheduled_at?: string;
          started_at?: string | null;
          timeout_at?: string | null;
          completed_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      transfer_events: {
        Row: {
          id: string;
          handover_session_id: string | null;
          project_id: string | null;
          actor_type: "developer" | "client" | "system";
          actor_id: string | null;
          event_type: string;
          provider: string | null;
          message: string;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          handover_session_id?: string | null;
          project_id?: string | null;
          actor_type?: "developer" | "client" | "system";
          actor_id?: string | null;
          event_type: string;
          provider?: string | null;
          message: string;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          message?: string;
          metadata?: Json;
        };
        Relationships: [];
      };
      handover_documents: {
        Row: {
          id: string;
          handover_session_id: string;
          kind: string;
          file_name: string;
          mime_type: string | null;
          storage_path: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          handover_session_id: string;
          kind: string;
          file_name: string;
          mime_type?: string | null;
          storage_path?: string | null;
        };
        Update: {
          file_name?: string;
          mime_type?: string | null;
          storage_path?: string | null;
        };
        Relationships: [];
      };
      oauth_states: {
        Row: {
          id: string;
          developer_id: string | null;
          provider: string;
          state_hash: string;
          encrypted_code_verifier: string | null;
          redirect_to: string | null;
          expires_at: string;
          used_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          developer_id?: string | null;
          provider: string;
          state_hash: string;
          encrypted_code_verifier?: string | null;
          redirect_to?: string | null;
          expires_at: string;
          used_at?: string | null;
        };
        Update: {
          used_at?: string | null;
        };
        Relationships: [];
      };
      rate_limits: {
        Row: {
          key: string;
          window_started_at: string;
          count: number;
        };
        Insert: {
          key: string;
          window_started_at?: string;
          count?: number;
        };
        Update: {
          window_started_at?: string;
          count?: number;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          actor_id: string | null;
          actor_type: string;
          action: string;
          resource_type: string | null;
          resource_id: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          actor_id?: string | null;
          actor_type?: string;
          action: string;
          resource_type?: string | null;
          resource_id?: string | null;
          metadata?: Json;
        };
        Update: {
          metadata?: Json;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      claim_transfer_tasks: {
        Args: { p_limit?: number };
        Returns: Database["public"]["Tables"]["transfer_tasks"]["Row"][];
      };
      consume_rate_limit: {
        Args: {
          p_key: string;
          p_limit: number;
          p_window_seconds: number;
        };
        Returns: boolean;
      };
      approve_handover: {
        Args: { p_session_id: string };
        Returns: boolean;
      };
      confirm_handover_receipt: {
        Args: { p_session_id: string };
        Returns: boolean;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export type TablesInsert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"];
