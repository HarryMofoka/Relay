export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      agent_registrations: {
        Row: {
          agent_registration_id: string
          agent_version: string
          allowed_tools: Json
          created_at: string
          executor_id: string
          max_cost_microusd_per_attempt: number
          max_iterations: number
          max_tokens_per_attempt: number
          prompt_policy_hash: string | null
          provider_profile: string
          requires_independent_verifier: boolean
          updated_at: string
          workspace_id: string
        }
        Insert: {
          agent_registration_id?: string
          agent_version?: string
          allowed_tools?: Json
          created_at?: string
          executor_id: string
          max_cost_microusd_per_attempt?: number
          max_iterations?: number
          max_tokens_per_attempt?: number
          prompt_policy_hash?: string | null
          provider_profile?: string
          requires_independent_verifier?: boolean
          updated_at?: string
          workspace_id: string
        }
        Update: {
          agent_registration_id?: string
          agent_version?: string
          allowed_tools?: Json
          created_at?: string
          executor_id?: string
          max_cost_microusd_per_attempt?: number
          max_iterations?: number
          max_tokens_per_attempt?: number
          prompt_policy_hash?: string | null
          provider_profile?: string
          requires_independent_verifier?: boolean
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_reg_ws_exec_fk"
            columns: ["workspace_id", "executor_id"]
            isOneToOne: false
            referencedRelation: "executors"
            referencedColumns: ["workspace_id", "executor_id"]
          },
          {
            foreignKeyName: "agent_registrations_executor_id_fkey"
            columns: ["executor_id"]
            isOneToOne: true
            referencedRelation: "executors"
            referencedColumns: ["executor_id"]
          },
          {
            foreignKeyName: "agent_registrations_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
        ]
      }
      approvals: {
        Row: {
          approval_id: string
          created_at: string
          decided_at: string | null
          decided_by_user_id: string | null
          decision_rationale: string | null
          expires_at: string
          required_approver_policy: Json
          result_id: string | null
          status: string
          task_id: string
          timeout_policy: string
          updated_at: string
          version: number
          workflow_id: string
          workspace_id: string
        }
        Insert: {
          approval_id?: string
          created_at?: string
          decided_at?: string | null
          decided_by_user_id?: string | null
          decision_rationale?: string | null
          expires_at?: string
          required_approver_policy?: Json
          result_id?: string | null
          status?: string
          task_id: string
          timeout_policy?: string
          updated_at?: string
          version?: number
          workflow_id: string
          workspace_id: string
        }
        Update: {
          approval_id?: string
          created_at?: string
          decided_at?: string | null
          decided_by_user_id?: string | null
          decision_rationale?: string | null
          expires_at?: string
          required_approver_policy?: Json
          result_id?: string | null
          status?: string
          task_id?: string
          timeout_policy?: string
          updated_at?: string
          version?: number
          workflow_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "approvals_result_id_fkey"
            columns: ["result_id"]
            isOneToOne: false
            referencedRelation: "execution_results"
            referencedColumns: ["result_id"]
          },
          {
            foreignKeyName: "approvals_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["task_id"]
          },
          {
            foreignKeyName: "approvals_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["workflow_id"]
          },
          {
            foreignKeyName: "approvals_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
          {
            foreignKeyName: "approvals_ws_task_fk"
            columns: ["workspace_id", "task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["workspace_id", "task_id"]
          },
          {
            foreignKeyName: "approvals_ws_wf_fk"
            columns: ["workspace_id", "workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["workspace_id", "workflow_id"]
          },
        ]
      }
      assignments: {
        Row: {
          accepted_at: string | null
          assigned_at: string
          assignment_id: string
          executor_id: string
          fencing_token: number
          lease_expires_at: string
          revocation_reason: string | null
          revoked_at: string | null
          status: string
          task_id: string
          version: number
          workspace_id: string
        }
        Insert: {
          accepted_at?: string | null
          assigned_at?: string
          assignment_id?: string
          executor_id: string
          fencing_token: number
          lease_expires_at: string
          revocation_reason?: string | null
          revoked_at?: string | null
          status?: string
          task_id: string
          version?: number
          workspace_id: string
        }
        Update: {
          accepted_at?: string | null
          assigned_at?: string
          assignment_id?: string
          executor_id?: string
          fencing_token?: number
          lease_expires_at?: string
          revocation_reason?: string | null
          revoked_at?: string | null
          status?: string
          task_id?: string
          version?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignments_executor_id_fkey"
            columns: ["executor_id"]
            isOneToOne: false
            referencedRelation: "executors"
            referencedColumns: ["executor_id"]
          },
          {
            foreignKeyName: "assignments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["task_id"]
          },
          {
            foreignKeyName: "assignments_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
          {
            foreignKeyName: "assignments_ws_exec_fk"
            columns: ["workspace_id", "executor_id"]
            isOneToOne: false
            referencedRelation: "executors"
            referencedColumns: ["workspace_id", "executor_id"]
          },
          {
            foreignKeyName: "assignments_ws_task_fk"
            columns: ["workspace_id", "task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["workspace_id", "task_id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          actor_type: string
          audit_id: string
          correlation_id: string
          created_at: string
          entry_hash: string | null
          new_state: Json | null
          previous_state: Json | null
          resource_id: string
          resource_type: string
          workspace_id: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          actor_type?: string
          audit_id?: string
          correlation_id?: string
          created_at?: string
          entry_hash?: string | null
          new_state?: Json | null
          previous_state?: Json | null
          resource_id: string
          resource_type: string
          workspace_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_type?: string
          audit_id?: string
          correlation_id?: string
          created_at?: string
          entry_hash?: string | null
          new_state?: Json | null
          previous_state?: Json | null
          resource_id?: string
          resource_type?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
        ]
      }
      capabilities: {
        Row: {
          capability_id: string
          compensating_capability_slug: string | null
          created_at: string
          description: string | null
          execution_constraints: Json
          input_schema: Json
          name: string
          output_schema: Json
          required_permission_scopes: Json
          side_effect_class: string
          slug: string
          status: string
          updated_at: string
          version: string
          workspace_id: string | null
        }
        Insert: {
          capability_id?: string
          compensating_capability_slug?: string | null
          created_at?: string
          description?: string | null
          execution_constraints?: Json
          input_schema?: Json
          name: string
          output_schema?: Json
          required_permission_scopes?: Json
          side_effect_class?: string
          slug: string
          status?: string
          updated_at?: string
          version?: string
          workspace_id?: string | null
        }
        Update: {
          capability_id?: string
          compensating_capability_slug?: string | null
          created_at?: string
          description?: string | null
          execution_constraints?: Json
          input_schema?: Json
          name?: string
          output_schema?: Json
          required_permission_scopes?: Json
          side_effect_class?: string
          slug?: string
          status?: string
          updated_at?: string
          version?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "capabilities_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
        ]
      }
      chain_indexer_cursors: {
        Row: {
          cluster: string
          last_finalized_slot: number
          last_signature: string | null
          program_id: string
          updated_at: string
        }
        Insert: {
          cluster?: string
          last_finalized_slot?: number
          last_signature?: string | null
          program_id: string
          updated_at?: string
        }
        Update: {
          cluster?: string
          last_finalized_slot?: number
          last_signature?: string | null
          program_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      chain_transactions: {
        Row: {
          cluster: string
          created_at: string
          error_code: string | null
          instruction_name: string
          last_valid_block_height: number | null
          recent_blockhash: string | null
          status: string
          target_pda: string
          tx_id: string
          tx_signature: string | null
          updated_at: string
          workflow_id: string | null
          workspace_id: string
        }
        Insert: {
          cluster?: string
          created_at?: string
          error_code?: string | null
          instruction_name: string
          last_valid_block_height?: number | null
          recent_blockhash?: string | null
          status?: string
          target_pda: string
          tx_id?: string
          tx_signature?: string | null
          updated_at?: string
          workflow_id?: string | null
          workspace_id: string
        }
        Update: {
          cluster?: string
          created_at?: string
          error_code?: string | null
          instruction_name?: string
          last_valid_block_height?: number | null
          recent_blockhash?: string | null
          status?: string
          target_pda?: string
          tx_id?: string
          tx_signature?: string | null
          updated_at?: string
          workflow_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chain_transactions_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["workflow_id"]
          },
          {
            foreignKeyName: "chain_transactions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
        ]
      }
      credentials_metadata: {
        Row: {
          created_at: string
          credential_id: string
          encrypted_payload: string
          expires_at: string | null
          granted_scopes: Json
          integration_id: string
          key_version: number
          kms_key_id: string
          masked_hint: string
          rotated_at: string | null
          status: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          credential_id?: string
          encrypted_payload: string
          expires_at?: string | null
          granted_scopes?: Json
          integration_id: string
          key_version?: number
          kms_key_id?: string
          masked_hint?: string
          rotated_at?: string | null
          status?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          credential_id?: string
          encrypted_payload?: string
          expires_at?: string | null
          granted_scopes?: Json
          integration_id?: string
          key_version?: number
          kms_key_id?: string
          masked_hint?: string
          rotated_at?: string | null
          status?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credentials_metadata_integration_id_fkey"
            columns: ["integration_id"]
            isOneToOne: false
            referencedRelation: "integrations"
            referencedColumns: ["integration_id"]
          },
          {
            foreignKeyName: "credentials_metadata_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
        ]
      }
      dependencies: {
        Row: {
          condition_expr: Json | null
          created_at: string
          dependency_id: string
          dependency_type: string
          downstream_task_id: string
          upstream_task_id: string
          workflow_id: string
          workspace_id: string
        }
        Insert: {
          condition_expr?: Json | null
          created_at?: string
          dependency_id?: string
          dependency_type?: string
          downstream_task_id: string
          upstream_task_id: string
          workflow_id: string
          workspace_id: string
        }
        Update: {
          condition_expr?: Json | null
          created_at?: string
          dependency_id?: string
          dependency_type?: string
          downstream_task_id?: string
          upstream_task_id?: string
          workflow_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dependencies_downstream_task_id_fkey"
            columns: ["downstream_task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["task_id"]
          },
          {
            foreignKeyName: "dependencies_upstream_task_id_fkey"
            columns: ["upstream_task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["task_id"]
          },
          {
            foreignKeyName: "dependencies_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["workflow_id"]
          },
          {
            foreignKeyName: "dependencies_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
          {
            foreignKeyName: "deps_ws_down_fk"
            columns: ["workspace_id", "downstream_task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["workspace_id", "task_id"]
          },
          {
            foreignKeyName: "deps_ws_up_fk"
            columns: ["workspace_id", "upstream_task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["workspace_id", "task_id"]
          },
          {
            foreignKeyName: "deps_ws_wf_fk"
            columns: ["workspace_id", "workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["workspace_id", "workflow_id"]
          },
        ]
      }
      execution_attempts: {
        Row: {
          assignment_id: string | null
          attempt_id: string
          attempt_number: number
          error_code: string | null
          error_message_redacted: string | null
          executor_id: string | null
          fencing_token: number
          finished_at: string | null
          last_heartbeat_at: string | null
          outbound_idempotency_key: string
          started_at: string
          status: string
          task_id: string
          usage_metrics: Json
          workflow_id: string
          workspace_id: string
        }
        Insert: {
          assignment_id?: string | null
          attempt_id?: string
          attempt_number: number
          error_code?: string | null
          error_message_redacted?: string | null
          executor_id?: string | null
          fencing_token: number
          finished_at?: string | null
          last_heartbeat_at?: string | null
          outbound_idempotency_key: string
          started_at?: string
          status?: string
          task_id: string
          usage_metrics?: Json
          workflow_id: string
          workspace_id: string
        }
        Update: {
          assignment_id?: string | null
          attempt_id?: string
          attempt_number?: number
          error_code?: string | null
          error_message_redacted?: string | null
          executor_id?: string | null
          fencing_token?: number
          finished_at?: string | null
          last_heartbeat_at?: string | null
          outbound_idempotency_key?: string
          started_at?: string
          status?: string
          task_id?: string
          usage_metrics?: Json
          workflow_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attempts_ws_task_fk"
            columns: ["workspace_id", "task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["workspace_id", "task_id"]
          },
          {
            foreignKeyName: "attempts_ws_wf_fk"
            columns: ["workspace_id", "workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["workspace_id", "workflow_id"]
          },
          {
            foreignKeyName: "execution_attempts_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["assignment_id"]
          },
          {
            foreignKeyName: "execution_attempts_executor_id_fkey"
            columns: ["executor_id"]
            isOneToOne: false
            referencedRelation: "executors"
            referencedColumns: ["executor_id"]
          },
          {
            foreignKeyName: "execution_attempts_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["task_id"]
          },
          {
            foreignKeyName: "execution_attempts_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["workflow_id"]
          },
          {
            foreignKeyName: "execution_attempts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
        ]
      }
      execution_attestations: {
        Row: {
          attempt_id: string | null
          attempt_number: number
          attestation_id: string
          attestation_pda: string
          commitment_status: string
          definition_version: number
          evidence_hash: string
          executor_pubkey: string
          outcome: string
          recorded_at: string
          result_hash: string
          task_id: string
          task_id_hash: string
          tx_signature: string | null
          workflow_id: string
          workspace_id: string
        }
        Insert: {
          attempt_id?: string | null
          attempt_number: number
          attestation_id?: string
          attestation_pda: string
          commitment_status?: string
          definition_version: number
          evidence_hash: string
          executor_pubkey: string
          outcome: string
          recorded_at?: string
          result_hash: string
          task_id: string
          task_id_hash: string
          tx_signature?: string | null
          workflow_id: string
          workspace_id: string
        }
        Update: {
          attempt_id?: string | null
          attempt_number?: number
          attestation_id?: string
          attestation_pda?: string
          commitment_status?: string
          definition_version?: number
          evidence_hash?: string
          executor_pubkey?: string
          outcome?: string
          recorded_at?: string
          result_hash?: string
          task_id?: string
          task_id_hash?: string
          tx_signature?: string | null
          workflow_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exec_attest_ws_task_fk"
            columns: ["workspace_id", "task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["workspace_id", "task_id"]
          },
          {
            foreignKeyName: "exec_attest_ws_wf_fk"
            columns: ["workspace_id", "workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["workspace_id", "workflow_id"]
          },
          {
            foreignKeyName: "execution_attestations_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "execution_attempts"
            referencedColumns: ["attempt_id"]
          },
          {
            foreignKeyName: "execution_attestations_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["task_id"]
          },
          {
            foreignKeyName: "execution_attestations_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["workflow_id"]
          },
          {
            foreignKeyName: "execution_attestations_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
        ]
      }
      execution_results: {
        Row: {
          artifact_refs: Json
          attempt_id: string
          payload_json: Json
          payload_sha256: string
          result_id: string
          submitted_at: string
          task_id: string
          workspace_id: string
        }
        Insert: {
          artifact_refs?: Json
          attempt_id: string
          payload_json?: Json
          payload_sha256: string
          result_id?: string
          submitted_at?: string
          task_id: string
          workspace_id: string
        }
        Update: {
          artifact_refs?: Json
          attempt_id?: string
          payload_json?: Json
          payload_sha256?: string
          result_id?: string
          submitted_at?: string
          task_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "execution_results_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: true
            referencedRelation: "execution_attempts"
            referencedColumns: ["attempt_id"]
          },
          {
            foreignKeyName: "execution_results_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["task_id"]
          },
          {
            foreignKeyName: "execution_results_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
          {
            foreignKeyName: "results_ws_task_fk"
            columns: ["workspace_id", "task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["workspace_id", "task_id"]
          },
        ]
      }
      executor_signer_secrets: {
        Row: {
          authority_id: string
          created_at: string
          key_version: number
          kms_key_ref: string
          secret_id: string
          workspace_id: string
        }
        Insert: {
          authority_id: string
          created_at?: string
          key_version?: number
          kms_key_ref: string
          secret_id?: string
          workspace_id: string
        }
        Update: {
          authority_id?: string
          created_at?: string
          key_version?: number
          kms_key_ref?: string
          secret_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "executor_signer_secrets_authority_id_fkey"
            columns: ["authority_id"]
            isOneToOne: true
            referencedRelation: "executor_signing_authorities"
            referencedColumns: ["authority_id"]
          },
          {
            foreignKeyName: "executor_signer_secrets_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
        ]
      }
      executor_signing_authorities: {
        Row: {
          authority_id: string
          created_at: string
          custody_mode: string
          executor_id: string
          solana_pubkey: string
          status: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          authority_id?: string
          created_at?: string
          custody_mode?: string
          executor_id: string
          solana_pubkey: string
          status?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          authority_id?: string
          created_at?: string
          custody_mode?: string
          executor_id?: string
          solana_pubkey?: string
          status?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exec_sign_auth_ws_exec_fk"
            columns: ["workspace_id", "executor_id"]
            isOneToOne: false
            referencedRelation: "executors"
            referencedColumns: ["workspace_id", "executor_id"]
          },
          {
            foreignKeyName: "executor_signing_authorities_executor_id_fkey"
            columns: ["executor_id"]
            isOneToOne: true
            referencedRelation: "executors"
            referencedColumns: ["executor_id"]
          },
          {
            foreignKeyName: "executor_signing_authorities_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
        ]
      }
      executors: {
        Row: {
          bound_capability_slugs: Json
          created_at: string
          credential_hash: string | null
          endpoint_url: string | null
          executor_id: string
          executor_type: string
          health_status: string
          last_heartbeat_at: string | null
          max_concurrency: number
          name: string
          transport_mode: string
          trust_status: string
          updated_at: string
          user_id: string | null
          workspace_id: string
        }
        Insert: {
          bound_capability_slugs?: Json
          created_at?: string
          credential_hash?: string | null
          endpoint_url?: string | null
          executor_id?: string
          executor_type: string
          health_status?: string
          last_heartbeat_at?: string | null
          max_concurrency?: number
          name: string
          transport_mode?: string
          trust_status?: string
          updated_at?: string
          user_id?: string | null
          workspace_id: string
        }
        Update: {
          bound_capability_slugs?: Json
          created_at?: string
          credential_hash?: string | null
          endpoint_url?: string | null
          executor_id?: string
          executor_type?: string
          health_status?: string
          last_heartbeat_at?: string | null
          max_concurrency?: number
          name?: string
          transport_mode?: string
          trust_status?: string
          updated_at?: string
          user_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "executors_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
        ]
      }
      idempotency_keys: {
        Row: {
          actor_id: string
          created_at: string
          expires_at: string
          idempotency_key: string
          request_hash: string
          response_body: Json
          response_status: number
          route_key: string
          workspace_id: string
        }
        Insert: {
          actor_id: string
          created_at?: string
          expires_at?: string
          idempotency_key: string
          request_hash: string
          response_body: Json
          response_status: number
          route_key: string
          workspace_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          expires_at?: string
          idempotency_key?: string
          request_hash?: string
          response_body?: Json
          response_status?: number
          route_key?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "idempotency_keys_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
        ]
      }
      integrations: {
        Row: {
          auth_type: string
          base_url: string | null
          circuit_breaker_state: string
          created_at: string
          created_by_user_id: string | null
          display_name: string
          integration_id: string
          last_health_check_at: string | null
          masked_hint: string
          provider_key: string
          status: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          auth_type?: string
          base_url?: string | null
          circuit_breaker_state?: string
          created_at?: string
          created_by_user_id?: string | null
          display_name: string
          integration_id?: string
          last_health_check_at?: string | null
          masked_hint?: string
          provider_key: string
          status?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          auth_type?: string
          base_url?: string | null
          circuit_breaker_state?: string
          created_at?: string
          created_by_user_id?: string | null
          display_name?: string
          integration_id?: string
          last_health_check_at?: string | null
          masked_hint?: string
          provider_key?: string
          status?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "integrations_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
        ]
      }
      memberships: {
        Row: {
          created_at: string
          custom_scopes: Json
          invited_by_user_id: string | null
          membership_id: string
          revoked_at: string | null
          role: string
          status: string
          updated_at: string
          user_id: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          custom_scopes?: Json
          invited_by_user_id?: string | null
          membership_id?: string
          revoked_at?: string | null
          role: string
          status?: string
          updated_at?: string
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          custom_scopes?: Json
          invited_by_user_id?: string | null
          membership_id?: string
          revoked_at?: string | null
          role?: string
          status?: string
          updated_at?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
        ]
      }
      notifications: {
        Row: {
          category: string
          channel_delivery_status: Json
          created_at: string
          deep_link_path: string
          event_id: string | null
          notification_id: string
          read_at: string | null
          recipient_user_id: string
          severity: string
          summary_safe: string
          title: string
          workspace_id: string
        }
        Insert: {
          category: string
          channel_delivery_status?: Json
          created_at?: string
          deep_link_path?: string
          event_id?: string | null
          notification_id?: string
          read_at?: string | null
          recipient_user_id: string
          severity?: string
          summary_safe: string
          title: string
          workspace_id: string
        }
        Update: {
          category?: string
          channel_delivery_status?: Json
          created_at?: string
          deep_link_path?: string
          event_id?: string | null
          notification_id?: string
          read_at?: string | null
          recipient_user_id?: string
          severity?: string
          summary_safe?: string
          title?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "workflow_events"
            referencedColumns: ["event_id"]
          },
          {
            foreignKeyName: "notifications_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
        ]
      }
      organisations: {
        Row: {
          created_at: string
          name: string
          organisation_id: string
          plan_tier: string
          security_policy: Json
          slug: string
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          name: string
          organisation_id?: string
          plan_tier?: string
          security_policy?: Json
          slug: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          name?: string
          organisation_id?: string
          plan_tier?: string
          security_policy?: Json
          slug?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      outbox_events: {
        Row: {
          aggregate_id: string
          aggregate_type: string
          attempts: number
          available_at: string
          created_at: string
          locked_until: string | null
          outbox_id: string
          payload: Json
          status: string
          topic: string
          workspace_id: string
        }
        Insert: {
          aggregate_id: string
          aggregate_type: string
          attempts?: number
          available_at?: string
          created_at?: string
          locked_until?: string | null
          outbox_id?: string
          payload?: Json
          status?: string
          topic: string
          workspace_id: string
        }
        Update: {
          aggregate_id?: string
          aggregate_type?: string
          attempts?: number
          available_at?: string
          created_at?: string
          locked_until?: string | null
          outbox_id?: string
          payload?: Json
          status?: string
          topic?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "outbox_events_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
        ]
      }
      recovery_operations: {
        Row: {
          completed_at: string | null
          created_at: string
          initiated_by_id: string | null
          initiated_by_type: string
          previous_executor_id: string | null
          reason: string
          recovery_id: string
          replacement_executor_id: string | null
          status: string
          strategy: string
          task_id: string
          trigger_attempt_id: string | null
          workflow_id: string
          workspace_id: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          initiated_by_id?: string | null
          initiated_by_type: string
          previous_executor_id?: string | null
          reason: string
          recovery_id?: string
          replacement_executor_id?: string | null
          status?: string
          strategy: string
          task_id: string
          trigger_attempt_id?: string | null
          workflow_id: string
          workspace_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          initiated_by_id?: string | null
          initiated_by_type?: string
          previous_executor_id?: string | null
          reason?: string
          recovery_id?: string
          replacement_executor_id?: string | null
          status?: string
          strategy?: string
          task_id?: string
          trigger_attempt_id?: string | null
          workflow_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recovery_operations_previous_executor_id_fkey"
            columns: ["previous_executor_id"]
            isOneToOne: false
            referencedRelation: "executors"
            referencedColumns: ["executor_id"]
          },
          {
            foreignKeyName: "recovery_operations_replacement_executor_id_fkey"
            columns: ["replacement_executor_id"]
            isOneToOne: false
            referencedRelation: "executors"
            referencedColumns: ["executor_id"]
          },
          {
            foreignKeyName: "recovery_operations_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["task_id"]
          },
          {
            foreignKeyName: "recovery_operations_trigger_attempt_id_fkey"
            columns: ["trigger_attempt_id"]
            isOneToOne: false
            referencedRelation: "execution_attempts"
            referencedColumns: ["attempt_id"]
          },
          {
            foreignKeyName: "recovery_operations_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["workflow_id"]
          },
          {
            foreignKeyName: "recovery_operations_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
        ]
      }
      tasks: {
        Row: {
          assigned_executor_id: string | null
          attempt_count: number
          capability_id: string | null
          capability_slug: string
          created_at: string
          deadline_at: string | null
          description: string | null
          executor_requirements: Json
          executor_type: string
          fencing_token: number
          input_mapping: Json
          input_schema: Json
          last_error_code: string | null
          last_error_message: string | null
          last_output: Json | null
          lease_duration_sec: number
          max_attempts: number
          next_retry_at: string | null
          output_schema: Json
          permission_scopes: Json
          priority: number
          retry_policy: Json
          side_effect_class: string
          status: string
          task_id: string
          task_key: string
          title: string
          updated_at: string
          verification_requirements: Json
          version: number
          workflow_id: string
          workspace_id: string
        }
        Insert: {
          assigned_executor_id?: string | null
          attempt_count?: number
          capability_id?: string | null
          capability_slug: string
          created_at?: string
          deadline_at?: string | null
          description?: string | null
          executor_requirements?: Json
          executor_type?: string
          fencing_token?: number
          input_mapping?: Json
          input_schema?: Json
          last_error_code?: string | null
          last_error_message?: string | null
          last_output?: Json | null
          lease_duration_sec?: number
          max_attempts?: number
          next_retry_at?: string | null
          output_schema?: Json
          permission_scopes?: Json
          priority?: number
          retry_policy?: Json
          side_effect_class?: string
          status?: string
          task_id?: string
          task_key: string
          title: string
          updated_at?: string
          verification_requirements?: Json
          version?: number
          workflow_id: string
          workspace_id: string
        }
        Update: {
          assigned_executor_id?: string | null
          attempt_count?: number
          capability_id?: string | null
          capability_slug?: string
          created_at?: string
          deadline_at?: string | null
          description?: string | null
          executor_requirements?: Json
          executor_type?: string
          fencing_token?: number
          input_mapping?: Json
          input_schema?: Json
          last_error_code?: string | null
          last_error_message?: string | null
          last_output?: Json | null
          lease_duration_sec?: number
          max_attempts?: number
          next_retry_at?: string | null
          output_schema?: Json
          permission_scopes?: Json
          priority?: number
          retry_policy?: Json
          side_effect_class?: string
          status?: string
          task_id?: string
          task_key?: string
          title?: string
          updated_at?: string
          verification_requirements?: Json
          version?: number
          workflow_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_assigned_executor_id_fkey"
            columns: ["assigned_executor_id"]
            isOneToOne: false
            referencedRelation: "executors"
            referencedColumns: ["executor_id"]
          },
          {
            foreignKeyName: "tasks_capability_id_fkey"
            columns: ["capability_id"]
            isOneToOne: false
            referencedRelation: "capabilities"
            referencedColumns: ["capability_id"]
          },
          {
            foreignKeyName: "tasks_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["workflow_id"]
          },
          {
            foreignKeyName: "tasks_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
          {
            foreignKeyName: "tasks_ws_wf_fk"
            columns: ["workspace_id", "workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["workspace_id", "workflow_id"]
          },
        ]
      }
      user_profiles: {
        Row: {
          created_at: string
          deleted_at: string | null
          display_name: string | null
          email_normalized: string | null
          mfa_enabled: boolean
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          display_name?: string | null
          email_normalized?: string | null
          mfa_enabled?: boolean
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          display_name?: string | null
          email_normalized?: string | null
          mfa_enabled?: boolean
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_wallets: {
        Row: {
          cluster: string
          created_at: string
          solana_pubkey: string
          user_id: string
          verified_at: string
          wallet_id: string
          wallet_label: string
        }
        Insert: {
          cluster?: string
          created_at?: string
          solana_pubkey: string
          user_id: string
          verified_at?: string
          wallet_id?: string
          wallet_label?: string
        }
        Update: {
          cluster?: string
          created_at?: string
          solana_pubkey?: string
          user_id?: string
          verified_at?: string
          wallet_id?: string
          wallet_label?: string
        }
        Relationships: []
      }
      verification_records: {
        Row: {
          diagnostics: Json
          gate_name: string
          outcome: string
          result_id: string | null
          task_id: string
          verification_id: string
          verification_sha256: string
          verified_at: string
          verifier_actor_id: string | null
          verifier_type: string
          workspace_id: string
        }
        Insert: {
          diagnostics?: Json
          gate_name: string
          outcome: string
          result_id?: string | null
          task_id: string
          verification_id?: string
          verification_sha256: string
          verified_at?: string
          verifier_actor_id?: string | null
          verifier_type: string
          workspace_id: string
        }
        Update: {
          diagnostics?: Json
          gate_name?: string
          outcome?: string
          result_id?: string | null
          task_id?: string
          verification_id?: string
          verification_sha256?: string
          verified_at?: string
          verifier_actor_id?: string | null
          verifier_type?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "verification_records_result_id_fkey"
            columns: ["result_id"]
            isOneToOne: false
            referencedRelation: "execution_results"
            referencedColumns: ["result_id"]
          },
          {
            foreignKeyName: "verification_records_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["task_id"]
          },
          {
            foreignKeyName: "verification_records_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
          {
            foreignKeyName: "verifications_ws_task_fk"
            columns: ["workspace_id", "task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["workspace_id", "task_id"]
          },
        ]
      }
      wallet_auth_challenges: {
        Row: {
          challenge_id: string
          consumed_at: string | null
          created_at: string
          expires_at: string
          message: string
          nonce: string
          solana_pubkey: string
          user_id: string
        }
        Insert: {
          challenge_id?: string
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          message: string
          nonce: string
          solana_pubkey: string
          user_id: string
        }
        Update: {
          challenge_id?: string
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          message?: string
          nonce?: string
          solana_pubkey?: string
          user_id?: string
        }
        Relationships: []
      }
      workflow_events: {
        Row: {
          actor_id: string | null
          actor_type: string
          attempt_id: string | null
          correlation_id: string
          event_id: string
          event_type: string
          occurred_at: string
          payload: Json
          sequence_num: number
          task_id: string | null
          workflow_id: string
          workspace_id: string
        }
        Insert: {
          actor_id?: string | null
          actor_type?: string
          attempt_id?: string | null
          correlation_id?: string
          event_id?: string
          event_type: string
          occurred_at?: string
          payload?: Json
          sequence_num?: never
          task_id?: string | null
          workflow_id: string
          workspace_id: string
        }
        Update: {
          actor_id?: string | null
          actor_type?: string
          attempt_id?: string | null
          correlation_id?: string
          event_id?: string
          event_type?: string
          occurred_at?: string
          payload?: Json
          sequence_num?: never
          task_id?: string | null
          workflow_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_ws_wf_fk"
            columns: ["workspace_id", "workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["workspace_id", "workflow_id"]
          },
          {
            foreignKeyName: "workflow_events_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "execution_attempts"
            referencedColumns: ["attempt_id"]
          },
          {
            foreignKeyName: "workflow_events_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["task_id"]
          },
          {
            foreignKeyName: "workflow_events_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["workflow_id"]
          },
          {
            foreignKeyName: "workflow_events_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
        ]
      }
      workflow_executor_permissions: {
        Row: {
          authorized_at: string
          executor_id: string
          executor_pubkey: string
          is_active: boolean
          last_tx_signature: string | null
          permission_id: string
          permission_pda: string
          revoked_at: string | null
          sync_status: string
          updated_at: string
          workflow_id: string
          workspace_id: string
        }
        Insert: {
          authorized_at?: string
          executor_id: string
          executor_pubkey: string
          is_active?: boolean
          last_tx_signature?: string | null
          permission_id?: string
          permission_pda: string
          revoked_at?: string | null
          sync_status?: string
          updated_at?: string
          workflow_id: string
          workspace_id: string
        }
        Update: {
          authorized_at?: string
          executor_id?: string
          executor_pubkey?: string
          is_active?: boolean
          last_tx_signature?: string | null
          permission_id?: string
          permission_pda?: string
          revoked_at?: string | null
          sync_status?: string
          updated_at?: string
          workflow_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wf_exec_perms_ws_exec_fk"
            columns: ["workspace_id", "executor_id"]
            isOneToOne: false
            referencedRelation: "executors"
            referencedColumns: ["workspace_id", "executor_id"]
          },
          {
            foreignKeyName: "wf_exec_perms_ws_wf_fk"
            columns: ["workspace_id", "workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["workspace_id", "workflow_id"]
          },
          {
            foreignKeyName: "workflow_executor_permissions_executor_id_fkey"
            columns: ["executor_id"]
            isOneToOne: false
            referencedRelation: "executors"
            referencedColumns: ["executor_id"]
          },
          {
            foreignKeyName: "workflow_executor_permissions_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["workflow_id"]
          },
          {
            foreignKeyName: "workflow_executor_permissions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
        ]
      }
      workflow_onchain_records: {
        Row: {
          cluster: string
          created_at: string
          definition_hash: string
          definition_version: number
          last_finalized_slot: number | null
          last_tx_signature: string | null
          onchain_pda: string
          onchain_status: string
          owner_pubkey: string
          program_id: string
          sync_status: string
          updated_at: string
          workflow_id: string
          workspace_id: string
        }
        Insert: {
          cluster?: string
          created_at?: string
          definition_hash: string
          definition_version?: number
          last_finalized_slot?: number | null
          last_tx_signature?: string | null
          onchain_pda: string
          onchain_status?: string
          owner_pubkey: string
          program_id?: string
          sync_status?: string
          updated_at?: string
          workflow_id: string
          workspace_id: string
        }
        Update: {
          cluster?: string
          created_at?: string
          definition_hash?: string
          definition_version?: number
          last_finalized_slot?: number | null
          last_tx_signature?: string | null
          onchain_pda?: string
          onchain_status?: string
          owner_pubkey?: string
          program_id?: string
          sync_status?: string
          updated_at?: string
          workflow_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wf_onchain_ws_wf_fk"
            columns: ["workspace_id", "workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["workspace_id", "workflow_id"]
          },
          {
            foreignKeyName: "workflow_onchain_records_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: true
            referencedRelation: "workflows"
            referencedColumns: ["workflow_id"]
          },
          {
            foreignKeyName: "workflow_onchain_records_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
        ]
      }
      workflows: {
        Row: {
          activated_at: string | null
          authoring_mode: string
          blockchain_config: Json
          cancellation_policy: Json
          cancelled_at: string | null
          completed_at: string | null
          created_at: string
          deadline_at: string | null
          definition_version: number
          description: string | null
          execution_config: Json
          manifest_sha256: string | null
          name: string
          objective: string
          owner_user_id: string
          permission_policy: Json
          plan_approved_at: string | null
          plan_approved_by_user_id: string | null
          recovery_policy: Json
          status: string
          updated_at: string
          verification_policy: Json
          version: number
          workflow_id: string
          workspace_id: string
        }
        Insert: {
          activated_at?: string | null
          authoring_mode?: string
          blockchain_config?: Json
          cancellation_policy?: Json
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string
          deadline_at?: string | null
          definition_version?: number
          description?: string | null
          execution_config?: Json
          manifest_sha256?: string | null
          name: string
          objective: string
          owner_user_id: string
          permission_policy?: Json
          plan_approved_at?: string | null
          plan_approved_by_user_id?: string | null
          recovery_policy?: Json
          status?: string
          updated_at?: string
          verification_policy?: Json
          version?: number
          workflow_id?: string
          workspace_id: string
        }
        Update: {
          activated_at?: string | null
          authoring_mode?: string
          blockchain_config?: Json
          cancellation_policy?: Json
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string
          deadline_at?: string | null
          definition_version?: number
          description?: string | null
          execution_config?: Json
          manifest_sha256?: string | null
          name?: string
          objective?: string
          owner_user_id?: string
          permission_policy?: Json
          plan_approved_at?: string | null
          plan_approved_by_user_id?: string | null
          recovery_policy?: Json
          status?: string
          updated_at?: string
          verification_policy?: Json
          version?: number
          workflow_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflows_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["workspace_id"]
          },
        ]
      }
      workspaces: {
        Row: {
          created_at: string
          name: string
          organisation_id: string | null
          quota_config: Json
          slug: string
          status: string
          type: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          name: string
          organisation_id?: string | null
          quota_config?: Json
          slug: string
          status?: string
          type?: string
          updated_at?: string
          workspace_id?: string
        }
        Update: {
          created_at?: string
          name?: string
          organisation_id?: string | null
          quota_config?: Json
          slug?: string
          status?: string
          type?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspaces_organisation_id_fkey"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["organisation_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      bootstrap_user_workspace: {
        Args: {
          p_display_name?: string
          p_workspace_name: string
          p_workspace_type?: string
        }
        Returns: Json
      }
      revoke_integration_credentials: {
        Args: { p_integration_id: string; p_workspace_id: string }
        Returns: number
      }
      store_integration_credential: {
        Args: {
          p_encrypted_payload: string
          p_integration_id: string
          p_key_version: number
          p_kms_key_id: string
          p_masked_hint: string
          p_workspace_id: string
        }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
