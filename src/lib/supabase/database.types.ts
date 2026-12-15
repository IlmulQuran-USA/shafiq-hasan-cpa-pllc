export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      audit_log: {
        Row: {
          action: string;
          at: string;
          detail: Json;
          id: number;
          lead_id: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          at?: string;
          detail?: Json;
          id?: never;
          lead_id?: string | null;
          user_id?: string | null;
        };
        Update: {
          action?: string;
          at?: string;
          detail?: Json;
          id?: never;
          lead_id?: string | null;
          user_id?: string | null;
        };
        Relationships: [];
      };
      leads: {
        Row: {
          best_time: string | null;
          company: string | null;
          created_at: string;
          email: string | null;
          first_name: string;
          form: string;
          heard_from: string | null;
          id: string;
          industry: string | null;
          last_name: string | null;
          message: string | null;
          phone: string | null;
          preferred_contact: string | null;
          service: string | null;
          status: Database["public"]["Enums"]["lead_status"];
          wants_updates: boolean;
          // Stage 3 (supabase/migrations/20261210193035_admin_v2_leads.sql).
          assigned_to: string | null;
          follow_up_on: string | null;
          outcome: Database["public"]["Enums"]["lead_outcome"] | null;
          closed_at: string | null;
          email_norm: string | null;
          phone_digits: string | null;
        };
        ComputedFields: never;
        Insert: {
          best_time?: string | null;
          company?: string | null;
          created_at?: string;
          email?: string | null;
          first_name: string;
          form: string;
          heard_from?: string | null;
          id?: string;
          industry?: string | null;
          last_name?: string | null;
          message?: string | null;
          phone?: string | null;
          preferred_contact?: string | null;
          service?: string | null;
          status?: Database["public"]["Enums"]["lead_status"];
          wants_updates?: boolean;
          assigned_to?: string | null;
          follow_up_on?: string | null;
          outcome?: Database["public"]["Enums"]["lead_outcome"] | null;
          closed_at?: string | null;
          email_norm?: never;
          phone_digits?: never;
        };
        Update: {
          best_time?: string | null;
          company?: string | null;
          created_at?: string;
          email?: string | null;
          first_name?: string;
          form?: string;
          heard_from?: string | null;
          id?: string;
          industry?: string | null;
          last_name?: string | null;
          message?: string | null;
          phone?: string | null;
          preferred_contact?: string | null;
          service?: string | null;
          status?: Database["public"]["Enums"]["lead_status"];
          wants_updates?: boolean;
          assigned_to?: string | null;
          follow_up_on?: string | null;
          outcome?: Database["public"]["Enums"]["lead_outcome"] | null;
          closed_at?: string | null;
          email_norm?: never;
          phone_digits?: never;
        };
        Relationships: [];
      };
      staff: {
        Row: {
          created_at: string;
          full_name: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          full_name: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          full_name?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      is_staff_mfa: { Args: Record<PropertyKey, never>; Returns: boolean };
      // The Phase 5 functions (admin_list_leads, admin_get_lead, admin_update_lead,
      // admin_export_leads, admin_audit, admin_whoami) were dropped in Stage 8
      // (supabase/migrations/20261213050332_admin_v2_contract.sql).
      // Admin v2, Stage 2 (supabase/migrations/20261210113453_admin_v2_roles_log.sql).
      admin_audit_log: {
        Args: {
          p_page?: number;
          p_person?: string | null;
          p_action?: string | null;
          p_lead?: string | null;
          p_from?: string | null;
          p_to?: string | null;
          p_check?: boolean;
        };
        Returns: Json;
      };
      admin_my_activity: {
        Args: { p_page?: number };
        Returns: Json;
      };
      // Admin v2, Stage 3 (supabase/migrations/20261210193035_admin_v2_leads.sql).
      admin_leads: {
        Args: {
          p_search?: string;
          p_status?: Database["public"]["Enums"]["lead_status"];
          p_form?: string;
          p_service?: string;
          p_person?: string;
          p_unassigned?: boolean;
          p_from?: string;
          p_to?: string;
          p_view?: string;
          p_sort?: string;
          p_dir?: string;
          p_page?: number;
          p_size?: number;
        };
        Returns: Json;
      };
      admin_lead: {
        Args: { p_id: string };
        Returns: Json;
      };
      admin_assign: {
        Args: { p_ids: string[]; p_person: string | null };
        Returns: number;
      };
      admin_log_contact: {
        Args: { p_id: string; p_kind: string; p_note?: string };
        Returns: boolean;
      };
      admin_add_note: {
        Args: { p_id: string; p_body: string };
        Returns: boolean;
      };
      admin_set_follow_up: {
        Args: { p_id: string; p_on: string | null };
        Returns: boolean;
      };
      admin_set_status: {
        Args: {
          p_ids: string[];
          p_status: Database["public"]["Enums"]["lead_status"];
          p_outcome?: Database["public"]["Enums"]["lead_outcome"];
        };
        Returns: number;
      };
      admin_bulk: {
        Args: {
          p_ids: string[];
          p_status?: Database["public"]["Enums"]["lead_status"];
          p_outcome?: Database["public"]["Enums"]["lead_outcome"];
          p_person?: string;
          p_unassign?: boolean;
        };
        Returns: number;
      };
      admin_dashboard: {
        Args: {
          p_week_start: string;
          p_week_end: string;
          p_new_before: string;
          p_from: string;
          p_form?: string | null;
          p_service?: string | null;
          p_heard?: string | null;
        };
        Returns: Json;
      };
      admin_delete_leads: {
        Args: { p_ids: string[]; p_reason: string };
        Returns: number;
      };
      admin_export: {
        Args: {
          p_reason: string;
          p_search?: string;
          p_status?: Database["public"]["Enums"]["lead_status"];
          p_form?: string;
          p_service?: string;
          p_person?: string;
          p_unassigned?: boolean;
          p_from?: string;
          p_to?: string;
          p_view?: string;
        };
        Returns: Json;
      };
      admin_audit_export: {
        Args: {
          p_person?: string;
          p_action?: string;
          p_lead?: string;
          p_from?: string;
          p_to?: string;
        };
        Returns: Json;
      };
      // Stage 5 (supabase/migrations/20261211120000_admin_v2_team_settings.sql).
      admin_me: { Args: Record<PropertyKey, never>; Returns: Json };
      team_list: { Args: Record<PropertyKey, never>; Returns: Json };
      team_begin_invite: {
        Args: {
          p_email: string;
          p_name: string;
          p_role: Database["public"]["Enums"]["staff_role"];
        };
        Returns: Json;
      };
      team_add_member: {
        Args: {
          p_user: string;
          p_email: string;
          p_name: string;
          p_role: Database["public"]["Enums"]["staff_role"];
        };
        Returns: undefined;
      };
      team_set_role: {
        Args: {
          p_user: string;
          p_role: Database["public"]["Enums"]["staff_role"];
        };
        Returns: undefined;
      };
      team_remove: {
        Args: { p_user: string; p_reason: string };
        Returns: Json;
      };
      team_withdraw_invite: { Args: { p_user: string }; Returns: Json };
      team_resend_invite: { Args: { p_user: string }; Returns: string };
      team_restore: {
        Args: {
          p_user: string;
          p_role: Database["public"]["Enums"]["staff_role"];
        };
        Returns: Json;
      };
      team_log_sign_in: {
        Args: {
          p_user: string;
          p_blocked: boolean;
          p_ok: boolean;
          p_code?: string;
        };
        Returns: undefined;
      };
      team_reset_mfa: { Args: { p_user: string }; Returns: number };
      settings_set_mfa_policy: {
        Args: { p_policy: string; p_acknowledged: boolean };
        Returns: string;
      };
      // Stage 6 (supabase/migrations/20261211164739_admin_v2_visits.sql). record_visit is
      // called by the /v route with fetch (src/lib/visits/record.ts), never through this client.
      admin_visits: { Args: { p_from: string; p_to: string }; Returns: Json };
      record_visit: {
        Args: {
          p_token: string;
          p_path: string;
          p_source: string;
          p_entry: boolean;
          p_visitor?: string | null;
        };
        Returns: undefined;
      };
      // Stage 8 (supabase/migrations/20261213050319_admin_v2_daily_job.sql). The daily job's
      // two functions are called by /cron/daily with fetch (src/lib/jobs/daily.ts), never
      // through this client.
      admin_chain_entry: {
        Args: { p_entry?: number | null; p_note?: number | null };
        Returns: Json;
      };
      run_daily_job: { Args: { p_token: string }; Returns: Json };
      daily_job_email_sent: {
        Args: { p_token: string; p_day: string };
        Returns: boolean;
      };
      // After v2, P1 (supabase/migrations/20261213230218_after_v2_weekly_numbers.sql): the Monday
      // email's lead numbers, also called by /cron/daily with fetch.
      daily_job_lead_numbers: {
        Args: { p_token: string; p_new_before: string };
        Returns: Json;
      };
      // After v2, P2 (supabase/migrations/20261213233606_after_v2_note_templates.sql).
      settings_note_templates: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      settings_add_template: {
        Args: { p_title: string; p_body: string };
        Returns: string;
      };
      settings_change_template: {
        Args: { p_id: string; p_title: string; p_body: string };
        Returns: string;
      };
      settings_remove_template: { Args: { p_id: string }; Returns: string };
      // After v2, P4 (supabase/migrations/20261215111104_after_v2_retention.sql): the retention
      // rule (owner). daily_job_retention is called by /cron/daily with fetch, never through
      // this client.
      settings_retention: { Args: Record<PropertyKey, never>; Returns: Json };
      settings_set_retention: {
        Args: { p_months: number | null };
        Returns: number | null;
      };
      daily_job_retention: { Args: { p_token: string }; Returns: Json };
      // After v2, P3 (supabase/migrations/20261214003214_after_v2_assignment_email.sql): the
      // assignment with the email's notice ({ n, notice }); the notice stays on the server.
      admin_assign_notify: {
        Args: { p_ids: string[]; p_person: string | null };
        Returns: Json;
      };
      admin_bulk_notify: {
        Args: {
          p_ids: string[];
          p_status?: Database["public"]["Enums"]["lead_status"];
          p_outcome?: Database["public"]["Enums"]["lead_outcome"];
          p_person?: string;
          p_unassign?: boolean;
        };
        Returns: Json;
      };
    };
    Enums: {
      lead_status: "new" | "contacted" | "booked" | "closed" | "spam";
      staff_role: "owner" | "staff";
      lead_outcome: "client" | "not_fit" | "no_reply" | "not_recorded";
      note_kind:
        | "note"
        | "no_answer"
        | "voicemail"
        | "emailed"
        | "spoke"
        | "carried_over";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      lead_status: ["new", "contacted", "booked", "closed", "spam"],
    },
  },
} as const;
