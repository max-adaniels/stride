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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      activities: {
        Row: {
          analysed_at: string | null
          ascent_m: number | null
          avg_cadence_spm: number | null
          avg_hr: number | null
          avg_pace_s_per_km: number | null
          avg_temp_c: number | null
          calories: number | null
          created_at: string
          descent_m: number | null
          distance_m: number
          elapsed_s: number
          engine_version: string | null
          file_sha256: string | null
          garmin_activity_id: number | null
          garmin_device: string | null
          has_gps: boolean
          hr_zone_seconds: number[] | null
          id: string
          import_job_id: string | null
          is_run_walk: boolean
          max_hr: number | null
          moving_s: number
          name: string
          not_assessed: Json | null
          notes: string | null
          perceived_effort: number | null
          route_geojson: Json | null
          run_type: Database["public"]["Enums"]["run_type"] | null
          source: Database["public"]["Enums"]["activity_source"]
          sport: string
          start_lat: number | null
          start_lng: number | null
          started_at: string
          timezone: string
          updated_at: string
          user_id: string
          utc_offset_min: number | null
          verdict: Database["public"]["Enums"]["verdict"] | null
        }
        Insert: {
          analysed_at?: string | null
          ascent_m?: number | null
          avg_cadence_spm?: number | null
          avg_hr?: number | null
          avg_pace_s_per_km?: number | null
          avg_temp_c?: number | null
          calories?: number | null
          created_at?: string
          descent_m?: number | null
          distance_m: number
          elapsed_s: number
          engine_version?: string | null
          file_sha256?: string | null
          garmin_activity_id?: number | null
          garmin_device?: string | null
          has_gps?: boolean
          hr_zone_seconds?: number[] | null
          id?: string
          import_job_id?: string | null
          is_run_walk?: boolean
          max_hr?: number | null
          moving_s: number
          name: string
          not_assessed?: Json | null
          notes?: string | null
          perceived_effort?: number | null
          route_geojson?: Json | null
          run_type?: Database["public"]["Enums"]["run_type"] | null
          source: Database["public"]["Enums"]["activity_source"]
          sport?: string
          start_lat?: number | null
          start_lng?: number | null
          started_at: string
          timezone?: string
          updated_at?: string
          user_id: string
          utc_offset_min?: number | null
          verdict?: Database["public"]["Enums"]["verdict"] | null
        }
        Update: {
          analysed_at?: string | null
          ascent_m?: number | null
          avg_cadence_spm?: number | null
          avg_hr?: number | null
          avg_pace_s_per_km?: number | null
          avg_temp_c?: number | null
          calories?: number | null
          created_at?: string
          descent_m?: number | null
          distance_m?: number
          elapsed_s?: number
          engine_version?: string | null
          file_sha256?: string | null
          garmin_activity_id?: number | null
          garmin_device?: string | null
          has_gps?: boolean
          hr_zone_seconds?: number[] | null
          id?: string
          import_job_id?: string | null
          is_run_walk?: boolean
          max_hr?: number | null
          moving_s?: number
          name?: string
          not_assessed?: Json | null
          notes?: string | null
          perceived_effort?: number | null
          route_geojson?: Json | null
          run_type?: Database["public"]["Enums"]["run_type"] | null
          source?: Database["public"]["Enums"]["activity_source"]
          sport?: string
          start_lat?: number | null
          start_lng?: number | null
          started_at?: string
          timezone?: string
          updated_at?: string
          user_id?: string
          utc_offset_min?: number | null
          verdict?: Database["public"]["Enums"]["verdict"] | null
        }
        Relationships: [
          {
            foreignKeyName: "activities_import_job_fk"
            columns: ["import_job_id"]
            isOneToOne: false
            referencedRelation: "import_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_laps: {
        Row: {
          activity_id: string
          ascent_m: number | null
          avg_cadence_spm: number | null
          avg_hr: number | null
          distance_m: number
          duration_s: number
          lap_index: number
          max_hr: number | null
          start_offset_s: number
          user_id: string
        }
        Insert: {
          activity_id: string
          ascent_m?: number | null
          avg_cadence_spm?: number | null
          avg_hr?: number | null
          distance_m: number
          duration_s: number
          lap_index: number
          max_hr?: number | null
          start_offset_s: number
          user_id: string
        }
        Update: {
          activity_id?: string
          ascent_m?: number | null
          avg_cadence_spm?: number | null
          avg_hr?: number | null
          distance_m?: number
          duration_s?: number
          lap_index?: number
          max_hr?: number | null
          start_offset_s?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_laps_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_segments: {
        Row: {
          activity_id: string
          avg_cadence_spm: number | null
          avg_hr: number | null
          avg_speed_mps: number | null
          distance_m: number
          duration_s: number
          kind: Database["public"]["Enums"]["segment_kind"]
          max_hr: number | null
          segment_index: number
          start_offset_s: number
          user_id: string
        }
        Insert: {
          activity_id: string
          avg_cadence_spm?: number | null
          avg_hr?: number | null
          avg_speed_mps?: number | null
          distance_m: number
          duration_s: number
          kind: Database["public"]["Enums"]["segment_kind"]
          max_hr?: number | null
          segment_index: number
          start_offset_s: number
          user_id: string
        }
        Update: {
          activity_id?: string
          avg_cadence_spm?: number | null
          avg_hr?: number | null
          avg_speed_mps?: number | null
          distance_m?: number
          duration_s?: number
          kind?: Database["public"]["Enums"]["segment_kind"]
          max_hr?: number | null
          segment_index?: number
          start_offset_s?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_segments_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_splits: {
        Row: {
          activity_id: string
          avg_cadence_spm: number | null
          avg_hr: number | null
          distance_m: number
          duration_s: number
          elevation_change_m: number | null
          pace_s_per_km: number
          split_index: number
          user_id: string
        }
        Insert: {
          activity_id: string
          avg_cadence_spm?: number | null
          avg_hr?: number | null
          distance_m: number
          duration_s: number
          elevation_change_m?: number | null
          pace_s_per_km: number
          split_index: number
          user_id: string
        }
        Update: {
          activity_id?: string
          avg_cadence_spm?: number | null
          avg_hr?: number | null
          distance_m?: number
          duration_s?: number
          elevation_change_m?: number | null
          pace_s_per_km?: number
          split_index?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_splits_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_streams: {
        Row: {
          activity_id: string
          data: Json
          sample_count: number
          user_id: string
        }
        Insert: {
          activity_id: string
          data: Json
          sample_count: number
          user_id: string
        }
        Update: {
          activity_id?: string
          data?: Json
          sample_count?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_streams_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: true
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_summaries: {
        Row: {
          activity_id: string | null
          body: string
          created_at: string
          id: string
          input_hash: string
          model: string
          period_end: string | null
          period_start: string | null
          user_id: string
        }
        Insert: {
          activity_id?: string | null
          body: string
          created_at?: string
          id?: string
          input_hash: string
          model: string
          period_end?: string | null
          period_start?: string | null
          user_id: string
        }
        Update: {
          activity_id?: string | null
          body?: string
          created_at?: string
          id?: string
          input_hash?: string
          model?: string
          period_end?: string | null
          period_start?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_summaries_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
        ]
      }
      best_efforts: {
        Row: {
          achieved_at: string
          activity_id: string
          distance_label: string
          id: string
          user_id: string
          value_m: number | null
          value_s: number | null
        }
        Insert: {
          achieved_at: string
          activity_id: string
          distance_label: string
          id?: string
          user_id: string
          value_m?: number | null
          value_s?: number | null
        }
        Update: {
          achieved_at?: string
          activity_id?: string
          distance_label?: string
          id?: string
          user_id?: string
          value_m?: number | null
          value_s?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "best_efforts_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
        ]
      }
      body_measurements: {
        Row: {
          body_fat_pct: number | null
          created_at: string
          id: string
          measured_on: string
          note: string | null
          resting_hr: number | null
          updated_at: string
          user_id: string
          weight_kg: number
        }
        Insert: {
          body_fat_pct?: number | null
          created_at?: string
          id?: string
          measured_on: string
          note?: string | null
          resting_hr?: number | null
          updated_at?: string
          user_id: string
          weight_kg: number
        }
        Update: {
          body_fat_pct?: number | null
          created_at?: string
          id?: string
          measured_on?: string
          note?: string | null
          resting_hr?: number | null
          updated_at?: string
          user_id?: string
          weight_kg?: number
        }
        Relationships: []
      }
      findings: {
        Row: {
          activity_id: string | null
          created_at: string
          engine_version: string
          evidence: Json
          explanation: string
          id: string
          kind: Database["public"]["Enums"]["finding_kind"]
          period_end: string | null
          period_start: string | null
          priority: number
          rule_code: string
          suggestion: string | null
          title: string
          user_id: string
        }
        Insert: {
          activity_id?: string | null
          created_at?: string
          engine_version: string
          evidence?: Json
          explanation: string
          id?: string
          kind: Database["public"]["Enums"]["finding_kind"]
          period_end?: string | null
          period_start?: string | null
          priority?: number
          rule_code: string
          suggestion?: string | null
          title: string
          user_id: string
        }
        Update: {
          activity_id?: string | null
          created_at?: string
          engine_version?: string
          evidence?: Json
          explanation?: string
          id?: string
          kind?: Database["public"]["Enums"]["finding_kind"]
          period_end?: string | null
          period_start?: string | null
          priority?: number
          rule_code?: string
          suggestion?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "findings_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
        ]
      }
      import_jobs: {
        Row: {
          created_at: string
          duplicates: number
          failed: number
          finished_at: string | null
          id: string
          imported: number
          method: string
          results: Json
          status: Database["public"]["Enums"]["import_status"]
          total_files: number
          user_id: string
        }
        Insert: {
          created_at?: string
          duplicates?: number
          failed?: number
          finished_at?: string | null
          id?: string
          imported?: number
          method: string
          results?: Json
          status?: Database["public"]["Enums"]["import_status"]
          total_files?: number
          user_id: string
        }
        Update: {
          created_at?: string
          duplicates?: number
          failed?: number
          finished_at?: string | null
          id?: string
          imported?: number
          method?: string
          results?: Json
          status?: Database["public"]["Enums"]["import_status"]
          total_files?: number
          user_id?: string
        }
        Relationships: []
      }
      privacy_zones: {
        Row: {
          created_at: string
          id: string
          label: string
          lat: number
          lng: number
          radius_m: number
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          label: string
          lat: number
          lng: number
          radius_m: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          lat?: number
          lng?: number
          radius_m?: number
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          ai_summary_enabled: boolean
          birth_year: number | null
          created_at: string
          display_name: string | null
          height_cm: number | null
          hr_source: string
          hr_zone_bounds: number[] | null
          hr_zone_method: string
          max_hr: number | null
          resting_hr: number | null
          sex: string | null
          theme: string
          timezone: string
          units: string
          updated_at: string
          user_id: string
        }
        Insert: {
          ai_summary_enabled?: boolean
          birth_year?: number | null
          created_at?: string
          display_name?: string | null
          height_cm?: number | null
          hr_source?: string
          hr_zone_bounds?: number[] | null
          hr_zone_method?: string
          max_hr?: number | null
          resting_hr?: number | null
          sex?: string | null
          theme?: string
          timezone?: string
          units?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          ai_summary_enabled?: boolean
          birth_year?: number | null
          created_at?: string
          display_name?: string | null
          height_cm?: number | null
          hr_source?: string
          hr_zone_bounds?: number[] | null
          hr_zone_method?: string
          max_hr?: number | null
          resting_hr?: number | null
          sex?: string | null
          theme?: string
          timezone?: string
          units?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          count: number
          key: string
          window_start: string
        }
        Insert: {
          count?: number
          key: string
          window_start: string
        }
        Update: {
          count?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
    }
    Views: {
      weekly_stats: {
        Row: {
          avg_hr: number | null
          distance_km: number | null
          moving_s: number | null
          runs: number | null
          user_id: string | null
          week_start: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      hit_rate_limit: {
        Args: { p_key: string; p_limit: number; p_window_seconds: number }
        Returns: boolean
      }
      import_activity: {
        Args: {
          p_activity: Json
          p_best: Json
          p_job: string
          p_laps: Json
          p_segments: Json
          p_splits: Json
          p_stream: Json
          p_user: string
        }
        Returns: string
      }
      save_analysis: {
        Args: {
          p_activity: string
          p_engine_version: string
          p_findings: Json
          p_hr_zone_seconds: number[]
          p_not_assessed: Json
          p_user: string
          p_verdict: Database["public"]["Enums"]["verdict"]
        }
        Returns: boolean
      }
    }
    Enums: {
      activity_source: "fit" | "gpx" | "tcx" | "manual"
      finding_kind: "strength" | "ok" | "watch" | "problem" | "info"
      import_status: "running" | "done" | "cancelled" | "failed"
      run_type:
        | "easy"
        | "long"
        | "recovery"
        | "tempo"
        | "intervals"
        | "race"
        | "other"
      segment_kind: "run" | "walk" | "stand" | "other"
      verdict: "strong" | "solid" | "needs_attention" | "not_enough_data"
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
      activity_source: ["fit", "gpx", "tcx", "manual"],
      finding_kind: ["strength", "ok", "watch", "problem", "info"],
      import_status: ["running", "done", "cancelled", "failed"],
      run_type: [
        "easy",
        "long",
        "recovery",
        "tempo",
        "intervals",
        "race",
        "other",
      ],
      segment_kind: ["run", "walk", "stand", "other"],
      verdict: ["strong", "solid", "needs_attention", "not_enough_data"],
    },
  },
} as const
