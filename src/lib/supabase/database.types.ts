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
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      audit_log: {
        Row: {
          action: string
          at: string
          detail: Json
          id: number
          lead_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          at?: string
          detail?: Json
          id?: never
          lead_id?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          at?: string
          detail?: Json
          id?: never
          lead_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      leads: {
        Row: {
          best_time: string | null
          company: string | null
          created_at: string
          email: string | null
          first_name: string
          form: string
          heard_from: string | null
          id: string
          industry: string | null
          last_name: string | null
          message: string | null
          phone: string | null
          preferred_contact: string | null
          service: string | null
          staff_note: string | null
          status: Database["public"]["Enums"]["lead_status"]
          wants_updates: boolean
        }
        ComputedFields: never
        Insert: {
          best_time?: string | null
          company?: string | null
          created_at?: string
          email?: string | null
          first_name: string
          form: string
          heard_from?: string | null
          id?: string
          industry?: string | null
          last_name?: string | null
          message?: string | null
          phone?: string | null
          preferred_contact?: string | null
          service?: string | null
          staff_note?: string | null
          status?: Database["public"]["Enums"]["lead_status"]
          wants_updates?: boolean
        }
        Update: {
          best_time?: string | null
          company?: string | null
          created_at?: string
          email?: string | null
          first_name?: string
          form?: string
          heard_from?: string | null
          id?: string
          industry?: string | null
          last_name?: string | null
          message?: string | null
          phone?: string | null
          preferred_contact?: string | null
          service?: string | null
          staff_note?: string | null
          status?: Database["public"]["Enums"]["lead_status"]
          wants_updates?: boolean
        }
        Relationships: []
      }
      staff: {
        Row: {
          created_at: string
          full_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name: string
          user_id: string
        }
        Update: {
          created_at?: string
          full_name?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      is_staff_mfa: { Args: Record<PropertyKey, never>; Returns: boolean }
      // Phase 5 admin functions (supabase/migrations/20261209084355_admin_access.sql).
      admin_list_leads: {
        Args: { p_status?: Database["public"]["Enums"]["lead_status"] | null; p_page?: number }
        Returns: {
          id: string
          created_at: string
          form: string
          first_name: string
          last_name: string | null
          company: string | null
          email: string | null
          phone: string | null
          service: string | null
          status: Database["public"]["Enums"]["lead_status"]
          total: number
        }[]
      }
      admin_get_lead: {
        Args: { p_id: string }
        Returns: Database["public"]["Tables"]["leads"]["Row"][]
      }
      admin_update_lead: {
        Args: {
          p_id: string
          p_status: Database["public"]["Enums"]["lead_status"]
          p_staff_note: string | null
        }
        Returns: boolean
      }
      admin_export_leads: {
        Args: { p_status?: Database["public"]["Enums"]["lead_status"] | null }
        Returns: Database["public"]["Tables"]["leads"]["Row"][]
      }
      admin_lead_history: {
        Args: { p_lead_id: string }
        Returns: { at: string; action: string; detail: Json; staff_name: string | null }[]
      }
      admin_audit: {
        Args: { p_page?: number }
        Returns: {
          at: string
          action: string
          detail: Json
          lead_id: string | null
          staff_name: string | null
          total: number
        }[]
      }
    }
    Enums: {
      lead_status: "new" | "contacted" | "booked" | "closed" | "spam"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      lead_status: ["new", "contacted", "booked", "closed", "spam"],
    },
  },
} as const
