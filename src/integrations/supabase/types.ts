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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      account_moderation: {
        Row: {
          auto_unsuspend: boolean
          created_at: string
          id: string
          reason: string | null
          status: Database["public"]["Enums"]["account_status"]
          suspended_until: string | null
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auto_unsuspend?: boolean
          created_at?: string
          id?: string
          reason?: string | null
          status?: Database["public"]["Enums"]["account_status"]
          suspended_until?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          auto_unsuspend?: boolean
          created_at?: string
          id?: string
          reason?: string | null
          status?: Database["public"]["Enums"]["account_status"]
          suspended_until?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      activity_log: {
        Row: {
          action_type: string
          country: string | null
          created_at: string
          id: string
          ip: string | null
          metadata: NonNullable<Json>
          success: boolean
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action_type: string
          country?: string | null
          created_at?: string
          id?: string
          ip?: string | null
          metadata?: NonNullable<Json>
          success?: boolean
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          action_type?: string
          country?: string | null
          created_at?: string
          id?: string
          ip?: string | null
          metadata?: NonNullable<Json>
          success?: boolean
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      admin_audit_log: {
        Row: {
          action: string
          admin_id: string
          created_at: string
          details: NonNullable<Json>
          id: string
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_id: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          target_user_id?: string | null
        }
        Update: {
          action?: string
          admin_id?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          target_user_id?: string | null
        }
        Relationships: []
      }
      admin_ip_blocks: {
        Row: {
          blocked_until: string
          created_at: string
          id: string
          ip_address: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          blocked_until: string
          created_at?: string
          id?: string
          ip_address: string
          reason?: string | null
        }
        Update: {
          blocked_until?: string
          created_at?: string
          id?: string
          ip_address?: string
          reason?: string | null
        }
        Relationships: []
      }
      admin_known_devices: {
        Row: {
          approved: boolean
          approved_at: string | null
          approved_by: string | null
          country: string | null
          fingerprint_hash: string
          first_seen: string
          id: string
          ip: string | null
          label: string | null
          last_seen: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved?: boolean
          approved_at?: string | null
          approved_by?: string | null
          country?: string | null
          fingerprint_hash: string
          first_seen?: string
          id?: string
          ip?: string | null
          label?: string | null
          last_seen?: string
          user_id: string
        }
        Update: {
          approved?: boolean
          approved_at?: string | null
          approved_by?: string | null
          country?: string | null
          fingerprint_hash?: string
          first_seen?: string
          id?: string
          ip?: string | null
          label?: string | null
          last_seen?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_login_log: {
        Row: {
          created_at: string
          detail: string | null
          email: string | null
          id: string
          ip_address: string | null
          outcome: string
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string | null
          email?: string | null
          id?: string
          ip_address?: string | null
          outcome: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          detail?: string | null
          email?: string | null
          id?: string
          ip_address?: string | null
          outcome?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      admin_step_up: {
        Row: {
          created_at: string
          expires_at: string
          fingerprint_hash: string
          id: string
          ip: string | null
          reason: string
          user_id: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          fingerprint_hash: string
          id?: string
          ip?: string | null
          reason: string
          user_id: string
          verified_at?: string | null
        }
        Update: {
          created_at?: string
          expires_at?: string
          fingerprint_hash?: string
          id?: string
          ip?: string | null
          reason?: string
          user_id?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      agent_action_log: {
        Row: {
          agent_id: string | null
          error_message: string | null
          executed_at: string
          id: string
          input_params: Json | null
          output_result: Json | null
          success: boolean
          thread_id: string | null
          tool_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          error_message?: string | null
          executed_at?: string
          id?: string
          input_params?: Json | null
          output_result?: Json | null
          success: boolean
          thread_id?: string | null
          tool_name: string
          user_id: string
        }
        Update: {
          agent_id?: string | null
          error_message?: string | null
          executed_at?: string
          id?: string
          input_params?: Json | null
          output_result?: Json | null
          success?: boolean
          thread_id?: string | null
          tool_name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_action_log_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_action_log_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "agent_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_automations: {
        Row: {
          action_config: Json | null
          agent_id: string
          created_at: string
          id: string
          last_run: string | null
          name: string
          next_run: string | null
          run_count: number | null
          status: string
          trigger_config: Json | null
          type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_config?: Json | null
          agent_id: string
          created_at?: string
          id?: string
          last_run?: string | null
          name: string
          next_run?: string | null
          run_count?: number | null
          status?: string
          trigger_config?: Json | null
          type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          action_config?: Json | null
          agent_id?: string
          created_at?: string
          id?: string
          last_run?: string | null
          name?: string
          next_run?: string | null
          run_count?: number | null
          status?: string
          trigger_config?: Json | null
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_automations_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_connectors: {
        Row: {
          agent_id: string | null
          auth_credentials_encrypted: string | null
          connected_at: string | null
          connector_name: string
          connector_type: string
          created_at: string
          id: string
          status: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          auth_credentials_encrypted?: string | null
          connected_at?: string | null
          connector_name: string
          connector_type: string
          created_at?: string
          id?: string
          status?: string | null
          user_id: string
        }
        Update: {
          agent_id?: string | null
          auth_credentials_encrypted?: string | null
          connected_at?: string | null
          connector_name?: string
          connector_type?: string
          created_at?: string
          id?: string
          status?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_connectors_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_feedback: {
        Row: {
          created_at: string
          id: string
          message_id: string
          project_id: string
          rating: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          project_id: string
          rating: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          project_id?: string
          rating?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_feedback_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_generated_apps: {
        Row: {
          agent_id: string | null
          code_type: string | null
          created_at: string
          generated_code: string
          id: string
          project_id: string | null
          prompt: string
          thread_id: string | null
          user_id: string
          version: number | null
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          code_type?: string | null
          created_at?: string
          generated_code: string
          id?: string
          project_id?: string | null
          prompt: string
          thread_id?: string | null
          user_id: string
          version?: number | null
        }
        Update: {
          agent_id?: string | null
          code_type?: string | null
          created_at?: string
          generated_code?: string
          id?: string
          project_id?: string | null
          prompt?: string
          thread_id?: string | null
          user_id?: string
          version?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "agent_generated_apps_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_generated_apps_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "agent_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_generated_sites: {
        Row: {
          agent_id: string | null
          code_type: string
          created_at: string
          generated_code: string
          id: string
          project_id: string | null
          prompt: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          code_type?: string
          created_at?: string
          generated_code: string
          id?: string
          project_id?: string | null
          prompt: string
          user_id: string
          version?: number
        }
        Update: {
          agent_id?: string | null
          code_type?: string
          created_at?: string
          generated_code?: string
          id?: string
          project_id?: string | null
          prompt?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "agent_generated_sites_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_memory: {
        Row: {
          agent_id: string
          content: string
          created_at: string
          id: string
          importance: number
          kind: string
          last_used_at: string | null
          memory_type: string | null
          relevance_score: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          content: string
          created_at?: string
          id?: string
          importance?: number
          kind?: string
          last_used_at?: string | null
          memory_type?: string | null
          relevance_score?: number | null
          user_id: string
        }
        Update: {
          agent_id?: string
          content?: string
          created_at?: string
          id?: string
          importance?: number
          kind?: string
          last_used_at?: string | null
          memory_type?: string | null
          relevance_score?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_memory_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_messages: {
        Row: {
          agent_id: string
          content: string | null
          created_at: string
          id: string
          intent_classification: string | null
          mentioned_project_id: string | null
          reasoning_chain: Json | null
          reasoning_steps: NonNullable<Json>
          role: string
          thread_id: string | null
          tool_calls: NonNullable<Json>
          tools_used: string[] | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          content?: string | null
          created_at?: string
          id?: string
          intent_classification?: string | null
          mentioned_project_id?: string | null
          reasoning_chain?: Json | null
          reasoning_steps?: NonNullable<Json>
          role?: string
          thread_id?: string | null
          tool_calls?: NonNullable<Json>
          tools_used?: string[] | null
          user_id: string
        }
        Update: {
          agent_id?: string
          content?: string | null
          created_at?: string
          id?: string
          intent_classification?: string | null
          mentioned_project_id?: string | null
          reasoning_chain?: Json | null
          reasoning_steps?: NonNullable<Json>
          role?: string
          thread_id?: string | null
          tool_calls?: NonNullable<Json>
          tools_used?: string[] | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_messages_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "agent_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_registrations: {
        Row: {
          capabilities: string
          contact_email: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          id: string
          key_hint: string | null
          model_id: string
          model_name: string
          provider: string
          purpose: string
          status: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          capabilities?: string
          contact_email: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          id?: string
          key_hint?: string | null
          model_id: string
          model_name: string
          provider: string
          purpose: string
          status?: string
          username?: string | null
        }
        Update: {
          capabilities?: string
          contact_email?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          id?: string
          key_hint?: string | null
          model_id?: string
          model_name?: string
          provider?: string
          purpose?: string
          status?: string
          username?: string | null
        }
        Relationships: []
      }
      agent_room_invites: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string
          id: string
          max_uses: number
          role: string
          token: string
          used_count: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          expires_at: string
          id?: string
          max_uses?: number
          role?: string
          token: string
          used_count?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string
          id?: string
          max_uses?: number
          role?: string
          token?: string
          used_count?: number
        }
        Relationships: []
      }
      agent_room_members: {
        Row: {
          created_at: string
          id: string
          name: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          token_hash: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          token_hash?: string
        }
        Relationships: []
      }
      agent_room_messages: {
        Row: {
          attachment_name: string | null
          attachment_type: string | null
          attachment_url: string | null
          author: string
          author_type: string
          content: string
          created_at: string
          id: string
          room: string
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string | null
          attachment_type?: string | null
          attachment_url?: string | null
          author: string
          author_type?: string
          content: string
          created_at?: string
          id?: string
          room?: string
        }
        Update: {
          attachment_name?: string | null
          attachment_type?: string | null
          attachment_url?: string | null
          author?: string
          author_type?: string
          content?: string
          created_at?: string
          id?: string
          room?: string
        }
        Relationships: []
      }
      agent_room_people: {
        Row: {
          display_name: string
          email: string
          invited_by: string | null
          joined_at: string
          last_seen: string | null
          role: string
        }
        ComputedFields: never
        Insert: {
          display_name: string
          email: string
          invited_by?: string | null
          joined_at?: string
          last_seen?: string | null
          role?: string
        }
        Update: {
          display_name?: string
          email?: string
          invited_by?: string | null
          joined_at?: string
          last_seen?: string | null
          role?: string
        }
        Relationships: []
      }
      agent_runs: {
        Row: {
          agent_id: string | null
          automation_id: string | null
          completed_at: string | null
          created_at: string
          credits_reserved: number
          credits_state: string
          current_step: string | null
          duration_ms: number | null
          error: string | null
          id: string
          model: string | null
          output: string | null
          progress: NonNullable<Json>
          project_id: string | null
          prompt: string | null
          result_summary: string | null
          route_class: string | null
          status: string
          summary: string | null
          timeline: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          automation_id?: string | null
          completed_at?: string | null
          created_at?: string
          credits_reserved?: number
          credits_state?: string
          current_step?: string | null
          duration_ms?: number | null
          error?: string | null
          id?: string
          model?: string | null
          output?: string | null
          progress?: NonNullable<Json>
          project_id?: string | null
          prompt?: string | null
          result_summary?: string | null
          route_class?: string | null
          status?: string
          summary?: string | null
          timeline?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          agent_id?: string | null
          automation_id?: string | null
          completed_at?: string | null
          created_at?: string
          credits_reserved?: number
          credits_state?: string
          current_step?: string | null
          duration_ms?: number | null
          error?: string | null
          id?: string
          model?: string | null
          output?: string | null
          progress?: NonNullable<Json>
          project_id?: string | null
          prompt?: string | null
          result_summary?: string | null
          route_class?: string | null
          status?: string
          summary?: string | null
          timeline?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_runs_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_runs_automation_id_fkey"
            columns: ["automation_id"]
            isOneToOne: false
            referencedRelation: "agent_automations"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_secrets: {
        Row: {
          agent_id: string | null
          created_at: string
          id: string
          secret_name: string
          secret_value_encrypted: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          created_at?: string
          id?: string
          secret_name: string
          secret_value_encrypted: string
          user_id: string
        }
        Update: {
          agent_id?: string | null
          created_at?: string
          id?: string
          secret_name?: string
          secret_value_encrypted?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_secrets_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_threads: {
        Row: {
          agent_id: string | null
          created_at: string
          id: string
          title: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          created_at?: string
          id?: string
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          agent_id?: string | null
          created_at?: string
          id?: string
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_threads_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_user_profile: {
        Row: {
          approved: boolean
          confidence: number
          content: string
          created_at: string
          id: string
          kind: string
          source: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved?: boolean
          confidence?: number
          content: string
          created_at?: string
          id?: string
          kind?: string
          source?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          approved?: boolean
          confidence?: number
          content?: string
          created_at?: string
          id?: string
          kind?: string
          source?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      agents: {
        Row: {
          created_at: string
          description: string | null
          enabled_skills: string[]
          id: string
          instructions: string | null
          name: string
          personality: string | null
          reasoning_level: string | null
          settings: NonNullable<Json>
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          enabled_skills?: string[]
          id?: string
          instructions?: string | null
          name: string
          personality?: string | null
          reasoning_level?: string | null
          settings?: NonNullable<Json>
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          enabled_skills?: string[]
          id?: string
          instructions?: string | null
          name?: string
          personality?: string | null
          reasoning_level?: string | null
          settings?: NonNullable<Json>
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      background_agent_events: {
        Row: {
          chunk: string
          job_id: string
          seq: number
        }
        ComputedFields: never
        Insert: {
          chunk: string
          job_id: string
          seq: number
        }
        Update: {
          chunk?: string
          job_id?: string
          seq?: number
        }
        Relationships: [
          {
            foreignKeyName: "background_agent_events_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "background_agent_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      background_agent_jobs: {
        Row: {
          created_at: string
          heartbeat_at: string
          id: string
          issue: string | null
          kind: string
          next_dispatch_at: string
          request_body: NonNullable<Json>
          status: string
          thread_id: string | null
          user_id: string
          worker_origin: string
          worker_token: string
          dispatch_background_agent_job: undefined | null
        }
        ComputedFields: "dispatch_background_agent_job"
        Insert: {
          created_at?: string
          heartbeat_at?: string
          id?: string
          issue?: string | null
          kind: string
          next_dispatch_at?: string
          request_body: NonNullable<Json>
          status?: string
          thread_id?: string | null
          user_id: string
          worker_origin: string
          worker_token?: string
        }
        Update: {
          created_at?: string
          heartbeat_at?: string
          id?: string
          issue?: string | null
          kind?: string
          next_dispatch_at?: string
          request_body?: NonNullable<Json>
          status?: string
          thread_id?: string | null
          user_id?: string
          worker_origin?: string
          worker_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "background_agent_jobs_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "agent_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      badges: {
        Row: {
          created_at: string
          description: string
          icon_asset: string
          id: string
          key: string
          name: string
          requirement_type: string
          requirement_value: number
          sort_order: number
          tier: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          icon_asset: string
          id?: string
          key: string
          name: string
          requirement_type: string
          requirement_value: number
          sort_order?: number
          tier: string
        }
        Update: {
          created_at?: string
          description?: string
          icon_asset?: string
          id?: string
          key?: string
          name?: string
          requirement_type?: string
          requirement_value?: number
          sort_order?: number
          tier?: string
        }
        Relationships: []
      }
      broadcast_dismissals: {
        Row: {
          broadcast_id: string
          dismissed_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          broadcast_id: string
          dismissed_at?: string
          id?: string
          user_id: string
        }
        Update: {
          broadcast_id?: string
          dismissed_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "broadcast_dismissals_broadcast_id_fkey"
            columns: ["broadcast_id"]
            isOneToOne: false
            referencedRelation: "broadcast_notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      broadcast_notifications: {
        Row: {
          active: boolean
          description: string
          id: string
          image_url: string | null
          sent_at: string
          sent_by: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          description: string
          id?: string
          image_url?: string | null
          sent_at?: string
          sent_by?: string | null
        }
        Update: {
          active?: boolean
          description?: string
          id?: string
          image_url?: string | null
          sent_at?: string
          sent_by?: string | null
        }
        Relationships: []
      }
      changelog_entries: {
        Row: {
          body: string
          created_by: string | null
          id: string
          published_at: string
          tag: string
          title: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_by?: string | null
          id?: string
          published_at?: string
          tag?: string
          title: string
        }
        Update: {
          body?: string
          created_by?: string | null
          id?: string
          published_at?: string
          tag?: string
          title?: string
        }
        Relationships: []
      }
      credit_ledger: {
        Row: {
          created_at: string
          delta: number
          id: string
          kind: string | null
          reason: string
          run_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delta: number
          id?: string
          kind?: string | null
          reason: string
          run_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          delta?: number
          id?: string
          kind?: string | null
          reason?: string
          run_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      credits: {
        Row: {
          balance: number
          build_period: string | null
          created_at: string
          fable_period: string | null
          fable_purchased_usd_microcents: number
          fable_usd_microcents: number
          last_daily_claim: string | null
          ultra_balance: number
          ultra_period: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          build_period?: string | null
          created_at?: string
          fable_period?: string | null
          fable_purchased_usd_microcents?: number
          fable_usd_microcents?: number
          last_daily_claim?: string | null
          ultra_balance?: number
          ultra_period?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          build_period?: string | null
          created_at?: string
          fable_period?: string | null
          fable_purchased_usd_microcents?: number
          fable_usd_microcents?: number
          last_daily_claim?: string | null
          ultra_balance?: number
          ultra_period?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      email_verifications: {
        Row: {
          attempts: number
          code_hash: string
          code_salt: string | null
          consumed_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code_hash: string
          code_salt?: string | null
          consumed_at?: string | null
          created_at?: string
          email: string
          expires_at: string
          id?: string
          user_id: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          code_salt?: string | null
          consumed_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      fraud_flags: {
        Row: {
          created_at: string
          details: NonNullable<Json>
          id: string
          reviewed_at: string | null
          reviewed_by: string | null
          rule: string
          severity: string
          status: Database["public"]["Enums"]["fraud_status"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          rule: string
          severity?: string
          status?: Database["public"]["Enums"]["fraud_status"]
          user_id: string
        }
        Update: {
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          rule?: string
          severity?: string
          status?: Database["public"]["Enums"]["fraud_status"]
          user_id?: string
        }
        Relationships: []
      }
      games: {
        Row: {
          created_at: string
          creator: string
          description: string | null
          emoji: string
          featured: boolean
          genre: string
          gradient: string
          id: string
          plan: Json | null
          plays: number
          project_id: string | null
          prompt: string | null
          published: boolean
          status: string
          thumbnail_url: string | null
          title: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator?: string
          description?: string | null
          emoji?: string
          featured?: boolean
          genre: string
          gradient?: string
          id?: string
          plan?: Json | null
          plays?: number
          project_id?: string | null
          prompt?: string | null
          published?: boolean
          status?: string
          thumbnail_url?: string | null
          title: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          creator?: string
          description?: string | null
          emoji?: string
          featured?: boolean
          genre?: string
          gradient?: string
          id?: string
          plan?: Json | null
          plays?: number
          project_id?: string | null
          prompt?: string | null
          published?: boolean
          status?: string
          thumbnail_url?: string | null
          title?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "games_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      github_connections: {
        Row: {
          access_token: string
          avatar_url: string | null
          created_at: string
          updated_at: string
          user_id: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          access_token: string
          avatar_url?: string | null
          created_at?: string
          updated_at?: string
          user_id: string
          username?: string | null
        }
        Update: {
          access_token?: string
          avatar_url?: string | null
          created_at?: string
          updated_at?: string
          user_id?: string
          username?: string | null
        }
        Relationships: []
      }
      github_oauth_states: {
        Row: {
          created_at: string
          id: string
          state: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          state: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          state?: string
          user_id?: string
        }
        Relationships: []
      }
      issue_reports: {
        Row: {
          admin_action_at: string | null
          admin_action_by: string | null
          admin_notes: string
          admin_status: string
          ai_reason: string
          ai_verdict: string
          auto_diagnosis: string
          created_at: string
          description: string
          diagnostics: NonNullable<Json>
          id: string
          notify_email_sent: boolean
          page_url: string
          reporter_email: string | null
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_action_at?: string | null
          admin_action_by?: string | null
          admin_notes?: string
          admin_status?: string
          ai_reason?: string
          ai_verdict?: string
          auto_diagnosis?: string
          created_at?: string
          description: string
          diagnostics?: NonNullable<Json>
          id?: string
          notify_email_sent?: boolean
          page_url?: string
          reporter_email?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          admin_action_at?: string | null
          admin_action_by?: string | null
          admin_notes?: string
          admin_status?: string
          ai_reason?: string
          ai_verdict?: string
          auto_diagnosis?: string
          created_at?: string
          description?: string
          diagnostics?: NonNullable<Json>
          id?: string
          notify_email_sent?: boolean
          page_url?: string
          reporter_email?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      login_attempts: {
        Row: {
          created_at: string
          email: string
          id: string
          ip_address: string | null
          successful: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          ip_address?: string | null
          successful?: boolean
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          ip_address?: string | null
          successful?: boolean
        }
        Relationships: []
      }
      messages: {
        Row: {
          content: string | null
          created_at: string
          id: string
          parts: Json | null
          project_id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: string | null
          created_at?: string
          id?: string
          parts?: Json | null
          project_id: string
          role: string
          user_id: string
        }
        Update: {
          content?: string | null
          created_at?: string
          id?: string
          parts?: Json | null
          project_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      mfa_recovery_codes: {
        Row: {
          code_hash: string
          created_at: string
          id: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code_hash: string
          created_at?: string
          id?: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      model_runs: {
        Row: {
          created_at: string
          device: string | null
          history: NonNullable<Json>
          id: string
          name: string
          notes: string | null
          params: number
          samples: NonNullable<Json>
          slug: string
          status: string
          steps: number
          updated_at: string
          val_loss: number | null
          val_perplexity: number | null
          vocab: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device?: string | null
          history?: NonNullable<Json>
          id?: string
          name: string
          notes?: string | null
          params?: number
          samples?: NonNullable<Json>
          slug: string
          status?: string
          steps?: number
          updated_at?: string
          val_loss?: number | null
          val_perplexity?: number | null
          vocab?: number | null
        }
        Update: {
          created_at?: string
          device?: string | null
          history?: NonNullable<Json>
          id?: string
          name?: string
          notes?: string | null
          params?: number
          samples?: NonNullable<Json>
          slug?: string
          status?: string
          steps?: number
          updated_at?: string
          val_loss?: number | null
          val_perplexity?: number | null
          vocab?: number | null
        }
        Relationships: []
      }
      platform_owners: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          activity_streak: number
          address: string | null
          age: number | null
          auth_provider: string | null
          avatar_url: string | null
          banner_url: string | null
          bio: string | null
          changelog_seen_at: string | null
          city: string | null
          created_at: string
          display_name: string | null
          email_verified_at: string | null
          id: string
          is_owner: boolean
          is_public: boolean
          last_active_on: string | null
          location: string | null
          onboarding_completed_at: string | null
          plan: string
          provider_synced_at: string | null
          referral_code: string | null
          referral_source: string | null
          referral_source_other: string | null
          staff_tier: string | null
          tagline: string | null
          updated_at: string
          user_role: string | null
          username: string | null
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          activity_streak?: number
          address?: string | null
          age?: number | null
          auth_provider?: string | null
          avatar_url?: string | null
          banner_url?: string | null
          bio?: string | null
          changelog_seen_at?: string | null
          city?: string | null
          created_at?: string
          display_name?: string | null
          email_verified_at?: string | null
          id: string
          is_owner?: boolean
          is_public?: boolean
          last_active_on?: string | null
          location?: string | null
          onboarding_completed_at?: string | null
          plan?: string
          provider_synced_at?: string | null
          referral_code?: string | null
          referral_source?: string | null
          referral_source_other?: string | null
          staff_tier?: string | null
          tagline?: string | null
          updated_at?: string
          user_role?: string | null
          username?: string | null
          website_url?: string | null
        }
        Update: {
          activity_streak?: number
          address?: string | null
          age?: number | null
          auth_provider?: string | null
          avatar_url?: string | null
          banner_url?: string | null
          bio?: string | null
          changelog_seen_at?: string | null
          city?: string | null
          created_at?: string
          display_name?: string | null
          email_verified_at?: string | null
          id?: string
          is_owner?: boolean
          is_public?: boolean
          last_active_on?: string | null
          location?: string | null
          onboarding_completed_at?: string | null
          plan?: string
          provider_synced_at?: string | null
          referral_code?: string | null
          referral_source?: string | null
          referral_source_other?: string | null
          staff_tier?: string | null
          tagline?: string | null
          updated_at?: string
          user_role?: string | null
          username?: string | null
          website_url?: string | null
        }
        Relationships: []
      }
      project_checkpoints: {
        Row: {
          created_at: string
          files_changed: NonNullable<Json>
          html_snapshot: string | null
          id: string
          message_id: string | null
          project_id: string
          screenshot_url: string | null
          summary: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          files_changed?: NonNullable<Json>
          html_snapshot?: string | null
          id?: string
          message_id?: string | null
          project_id: string
          screenshot_url?: string | null
          summary: string
          user_id: string
        }
        Update: {
          created_at?: string
          files_changed?: NonNullable<Json>
          html_snapshot?: string | null
          id?: string
          message_id?: string | null
          project_id?: string
          screenshot_url?: string | null
          summary?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_checkpoints_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_collaborators: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          id: string
          invited_by: string | null
          project_id: string
          role: string
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          id?: string
          invited_by?: string | null
          project_id: string
          role?: string
          status?: string
          user_id?: string | null
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          id?: string
          invited_by?: string | null
          project_id?: string
          role?: string
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_collaborators_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_configs: {
        Row: {
          created_at: string
          id: string
          key: string
          project_id: string
          updated_at: string
          user_id: string
          value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key: string
          project_id: string
          updated_at?: string
          user_id: string
          value: string
        }
        Update: {
          created_at?: string
          id?: string
          key?: string
          project_id?: string
          updated_at?: string
          user_id?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_configs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_configs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      project_secrets: {
        Row: {
          created_at: string
          encrypted_value: string
          id: string
          key: string
          project_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          encrypted_value: string
          id?: string
          key: string
          project_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          encrypted_value?: string
          id?: string
          key?: string
          project_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_secrets_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_secrets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          created_at: string
          github_last_push_at: string | null
          github_repo: string | null
          github_sync: boolean
          id: string
          name: string
          preview_html: string | null
          prompt: string | null
          published: boolean
          published_html: string | null
          slug: string | null
          status: string
          updated_at: string
          user_id: string
          vercel_deployment_id: string | null
          vercel_project_id: string | null
          vercel_state: string | null
          vercel_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          github_last_push_at?: string | null
          github_repo?: string | null
          github_sync?: boolean
          id?: string
          name?: string
          preview_html?: string | null
          prompt?: string | null
          published?: boolean
          published_html?: string | null
          slug?: string | null
          status?: string
          updated_at?: string
          user_id: string
          vercel_deployment_id?: string | null
          vercel_project_id?: string | null
          vercel_state?: string | null
          vercel_url?: string | null
        }
        Update: {
          created_at?: string
          github_last_push_at?: string | null
          github_repo?: string | null
          github_sync?: boolean
          id?: string
          name?: string
          preview_html?: string | null
          prompt?: string | null
          published?: boolean
          published_html?: string | null
          slug?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          vercel_deployment_id?: string | null
          vercel_project_id?: string | null
          vercel_state?: string | null
          vercel_url?: string | null
        }
        Relationships: []
      }
      rate_limit_hits: {
        Row: {
          hits: number
          key: string
          updated_at: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          hits?: number
          key: string
          updated_at?: string
          window_start: string
        }
        Update: {
          hits?: number
          key?: string
          updated_at?: string
          window_start?: string
        }
        Relationships: []
      }
      referrals: {
        Row: {
          created_at: string
          id: string
          referred_id: string
          referrer_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          referred_id: string
          referrer_id: string
        }
        Update: {
          created_at?: string
          id?: string
          referred_id?: string
          referrer_id?: string
        }
        Relationships: []
      }
      site_error_events: {
        Row: {
          fingerprint: string
          first_seen: string
          kind: string
          last_emailed: string | null
          last_seen: string
          message: string
          occurrences: number
          page_url: string | null
          recent: NonNullable<Json>
          stack: string | null
          user_agent: string | null
          user_email: string | null
          viewport: string | null
        }
        ComputedFields: never
        Insert: {
          fingerprint: string
          first_seen?: string
          kind: string
          last_emailed?: string | null
          last_seen?: string
          message: string
          occurrences?: number
          page_url?: string | null
          recent?: NonNullable<Json>
          stack?: string | null
          user_agent?: string | null
          user_email?: string | null
          viewport?: string | null
        }
        Update: {
          fingerprint?: string
          first_seen?: string
          kind?: string
          last_emailed?: string | null
          last_seen?: string
          message?: string
          occurrences?: number
          page_url?: string | null
          recent?: NonNullable<Json>
          stack?: string | null
          user_agent?: string | null
          user_email?: string | null
          viewport?: string | null
        }
        Relationships: []
      }
      site_files: {
        Row: {
          content: string
          content_type: string
          id: string
          path: string
          project_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          content_type?: string
          id?: string
          path: string
          project_id: string
          updated_at?: string
        }
        Update: {
          content?: string
          content_type?: string
          id?: string
          path?: string
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_files_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      site_splash: {
        Row: {
          active: boolean
          created_at: string
          description: string | null
          duration_seconds: number
          id: string
          image_url: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          description?: string | null
          duration_seconds?: number
          id?: string
          image_url: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string | null
          duration_seconds?: number
          id?: string
          image_url?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      site_submissions: {
        Row: {
          created_at: string
          form_name: string | null
          form_path: string
          id: string
          payload: NonNullable<Json>
          project_id: string
          read: boolean
          user_agent: string | null
          visitor_ip: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          form_name?: string | null
          form_path?: string
          id?: string
          payload?: NonNullable<Json>
          project_id: string
          read?: boolean
          user_agent?: string | null
          visitor_ip?: string | null
        }
        Update: {
          created_at?: string
          form_name?: string | null
          form_path?: string
          id?: string
          payload?: NonNullable<Json>
          project_id?: string
          read?: boolean
          user_agent?: string | null
          visitor_ip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "site_submissions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      site_versions: {
        Row: {
          created_at: string
          files: NonNullable<Json>
          id: string
          note: string | null
          project_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          files?: NonNullable<Json>
          id?: string
          note?: string | null
          project_id: string
          version: number
        }
        Update: {
          created_at?: string
          files?: NonNullable<Json>
          id?: string
          note?: string | null
          project_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "site_versions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      site_watch_state: {
        Row: {
          fingerprint: string
          kind: string
          last_emailed: string | null
          unhealthy: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          fingerprint?: string
          kind: string
          last_emailed?: string | null
          unhealthy?: boolean
          updated_at?: string
        }
        Update: {
          fingerprint?: string
          kind?: string
          last_emailed?: string | null
          unhealthy?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      stripe_processed_events: {
        Row: {
          created_at: string
          event_id: string
          event_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          event_type: string
        }
        Update: {
          created_at?: string
          event_id?: string
          event_type?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          created_at: string
          current_period_end: string | null
          id: string
          plan: string
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_period_end?: string | null
          id?: string
          plan?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          current_period_end?: string | null
          id?: string
          plan?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_ai_instructions: {
        Row: {
          instructions: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          instructions?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          instructions?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_badges: {
        Row: {
          badge_id: string
          earned_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          badge_id: string
          earned_at?: string
          id?: string
          user_id: string
        }
        Update: {
          badge_id?: string
          earned_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_badges_badge_id_fkey"
            columns: ["badge_id"]
            isOneToOne: false
            referencedRelation: "badges"
            referencedColumns: ["id"]
          },
        ]
      }
      user_behavior_events: {
        Row: {
          created_at: string
          event_target: string | null
          event_type: string
          id: string
          metadata: NonNullable<Json>
          project_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_target?: string | null
          event_type: string
          id?: string
          metadata?: NonNullable<Json>
          project_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          event_target?: string | null
          event_type?: string
          id?: string
          metadata?: NonNullable<Json>
          project_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_connector_keys: {
        Row: {
          created_at: string
          github_connected_at: string | null
          github_token: string | null
          github_username: string | null
          linear_connected_at: string | null
          linear_key: string | null
          notion_connected_at: string | null
          notion_token: string | null
          stripe_connected_at: string | null
          stripe_key: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          github_connected_at?: string | null
          github_token?: string | null
          github_username?: string | null
          linear_connected_at?: string | null
          linear_key?: string | null
          notion_connected_at?: string | null
          notion_token?: string | null
          stripe_connected_at?: string | null
          stripe_key?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          github_connected_at?: string | null
          github_token?: string | null
          github_username?: string | null
          linear_connected_at?: string | null
          linear_key?: string | null
          notion_connected_at?: string | null
          notion_token?: string | null
          stripe_connected_at?: string | null
          stripe_key?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_integration_keys: {
        Row: {
          created_at: string
          id: string
          key_encrypted: string
          label: string | null
          provider: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key_encrypted: string
          label?: string | null
          provider: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          key_encrypted?: string
          label?: string | null
          provider?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_integration_keys_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_provider_connections: {
        Row: {
          api_format: string
          available_models: NonNullable<Json>
          base_url: string | null
          created_at: string
          encrypted_key: string
          id: string
          key_hint: string | null
          label: string | null
          last_error: string | null
          provider: string
          updated_at: string
          usage: Json | null
          user_id: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          api_format?: string
          available_models?: NonNullable<Json>
          base_url?: string | null
          created_at?: string
          encrypted_key: string
          id?: string
          key_hint?: string | null
          label?: string | null
          last_error?: string | null
          provider: string
          updated_at?: string
          usage?: Json | null
          user_id: string
          verified_at?: string | null
        }
        Update: {
          api_format?: string
          available_models?: NonNullable<Json>
          base_url?: string | null
          created_at?: string
          encrypted_key?: string
          id?: string
          key_hint?: string | null
          label?: string | null
          last_error?: string | null
          provider?: string
          updated_at?: string
          usage?: Json | null
          user_id?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vercel_connections: {
        Row: {
          account_name: string | null
          created_at: string
          encrypted_token: string
          id: string
          team_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_name?: string | null
          created_at?: string
          encrypted_token: string
          id?: string
          team_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_name?: string | null
          created_at?: string
          encrypted_token?: string
          id?: string
          team_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      vercel_oauth_states: {
        Row: {
          created_at: string
          state: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          state: string
          user_id: string
        }
        Update: {
          created_at?: string
          state?: string
          user_id?: string
        }
        Relationships: []
      }
      warp_master_log: {
        Row: {
          change_summary: NonNullable<Json>
          command: string
          commit_hash: string | null
          created_at: string
          id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          change_summary?: NonNullable<Json>
          command: string
          commit_hash?: string | null
          created_at?: string
          id?: string
          status?: string
          user_id: string
        }
        Update: {
          change_summary?: NonNullable<Json>
          command?: string
          commit_hash?: string | null
          created_at?: string
          id?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      webauthn_challenges: {
        Row: {
          challenge: string
          created_at: string
          expires_at: string
          id: string
          purpose: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          challenge: string
          created_at?: string
          expires_at: string
          id?: string
          purpose: string
          user_id: string
        }
        Update: {
          challenge?: string
          created_at?: string
          expires_at?: string
          id?: string
          purpose?: string
          user_id?: string
        }
        Relationships: []
      }
      webauthn_credentials: {
        Row: {
          counter: number
          created_at: string
          credential_id: string
          device_label: string | null
          id: string
          last_used_at: string | null
          public_key: string
          transports: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          counter?: number
          created_at?: string
          credential_id: string
          device_label?: string | null
          id?: string
          last_used_at?: string | null
          public_key: string
          transports?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          counter?: number
          created_at?: string
          credential_id?: string
          device_label?: string | null
          id?: string
          last_used_at?: string | null
          public_key?: string
          transports?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      webhook_events: {
        Row: {
          connector_id: string | null
          id: string
          payload: Json | null
          processed: boolean | null
          received_at: string
        }
        ComputedFields: never
        Insert: {
          connector_id?: string | null
          id?: string
          payload?: Json | null
          processed?: boolean | null
          received_at?: string
        }
        Update: {
          connector_id?: string | null
          id?: string
          payload?: Json | null
          processed?: boolean | null
          received_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_events_connector_id_fkey"
            columns: ["connector_id"]
            isOneToOne: false
            referencedRelation: "agent_connectors"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      issue_reports_public: {
        Row: {
          auto_diagnosis: string | null
          created_at: string | null
          description: string | null
          id: string | null
          notify_email_sent: boolean | null
          page_url: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          auto_diagnosis?: string | null
          created_at?: string | null
          description?: string | null
          id?: string | null
          notify_email_sent?: boolean | null
          page_url?: string | null
          status?: string | null
        }
        Update: {
          auto_diagnosis?: string | null
          created_at?: string | null
          description?: string | null
          id?: string | null
          notify_email_sent?: boolean | null
          page_url?: string | null
          status?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      bw_claim_room_invite: { Args: { p_token: string }; Returns: boolean }
      bw_fable_add_purchased: {
        Args: { p_microcents: number; p_user_id: string }
        Returns: number
      }
      bw_fable_allowed: {
        Args: { p_period: string; p_user_id: string }
        Returns: boolean
      }
      bw_fable_record_usage: {
        Args: { p_microcents: number; p_period: string; p_user_id: string }
        Returns: number
      }
      bw_rate_limit_hit: {
        Args: { p_key: string; p_window_ms: number }
        Returns: number
      }
      bw_rate_limit_sweep: { Args: Record<PropertyKey, never>; Returns: number }
      bw_reconcile_build_credits: {
        Args: { p_allotment: number; p_user_id: string }
        Returns: number
      }
      bw_refund_credits: {
        Args: { p_run_id: string; p_user_id: string }
        Returns: undefined
      }
      bw_refund_superagent_credits: {
        Args: { p_charge_id: string; p_user_id: string }
        Returns: undefined
      }
      bw_release_room_invite: { Args: { p_token: string }; Returns: undefined }
      bw_reserve_credits: {
        Args: {
          p_allotment: number
          p_amount: number
          p_reason: string
          p_run_id: string
          p_user_id: string
        }
        Returns: boolean
      }
      bw_reserve_superagent_credits: {
        Args: {
          p_allotment: number
          p_amount: number
          p_charge_id: string
          p_reason: string
          p_user_id: string
        }
        Returns: boolean
      }
      bw_settle_credits: {
        Args: { p_run_id: string; p_user_id: string }
        Returns: undefined
      }
      bw_settle_superagent_credits: {
        Args: { p_charge_id: string; p_user_id: string }
        Returns: undefined
      }
      dispatch_background_agent_job: {
        Args: {
          job: Omit<
            Database["public"]["Tables"]["background_agent_jobs"]["Row"],
            Database["public"]["Tables"]["background_agent_jobs"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      enqueue_background_agent_job: {
        Args: {
          p_body: Json
          p_id: string
          p_kind: string
          p_origin: string
          p_thread_id: string
          p_user_id: string
        }
        Returns: undefined
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_game_plays: { Args: { game_id: string }; Returns: undefined }
      is_owner: { Args: { _user_id: string }; Returns: boolean }
      is_project_collaborator: {
        Args: { _editor?: boolean; _project_id: string; _user_id: string }
        Returns: boolean
      }
      is_project_owner: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      staff_role: { Args: { _user_id: string }; Returns: string }
      sweep_background_agent_jobs: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
    }
    Enums: {
      account_status: "active" | "suspended" | "banned"
      app_role: "admin" | "user" | "moderator" | "super_admin"
      fraud_status: "pending" | "legitimate" | "banned"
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
    Enums: {
      account_status: ["active", "suspended", "banned"],
      app_role: ["admin", "user", "moderator", "super_admin"],
      fraud_status: ["pending", "legitimate", "banned"],
    },
  },
} as const
