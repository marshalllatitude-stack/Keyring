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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      asset_parts: {
        Row: {
          asset_id: string
          buy_url: string | null
          created_at: string
          created_by: string | null
          id: string
          name: string
          org_id: string
          property_id: string
          replace_every_months: number | null
          spares_on_hand: number | null
          spec: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          buy_url?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          org_id: string
          property_id: string
          replace_every_months?: number | null
          spares_on_hand?: number | null
          spec?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          asset_id?: string
          buy_url?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          org_id?: string
          property_id?: string
          replace_every_months?: number | null
          spares_on_hand?: number | null
          spec?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "asset_parts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_parts_org_id_property_id_asset_id_fkey"
            columns: ["org_id", "property_id", "asset_id"]
            isOneToOne: false
            referencedRelation: "property_assets"
            referencedColumns: ["org_id", "property_id", "id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          changed_at: string
          changed_by: string | null
          id: number
          new_row: Json | null
          old_row: Json | null
          org_id: string
          record_id: string | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          changed_at?: string
          changed_by?: string | null
          id?: number
          new_row?: Json | null
          old_row?: Json | null
          org_id: string
          record_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          changed_at?: string
          changed_by?: string | null
          id?: number
          new_row?: Json | null
          old_row?: Json | null
          org_id?: string
          record_id?: string | null
          table_name?: string
        }
        Relationships: []
      }
      chat_reads: {
        Row: {
          member_id: string
          org_id: string
          property_id: string
          read_through: string
        }
        ComputedFields: never
        Insert: {
          member_id: string
          org_id: string
          property_id: string
          read_through: string
        }
        Update: {
          member_id?: string
          org_id?: string
          property_id?: string
          read_through?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_reads_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_reads_org_id_member_id_fkey"
            columns: ["org_id", "member_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "chat_reads_org_id_property_id_fkey"
            columns: ["org_id", "property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      contacts: {
        Row: {
          created_at: string
          created_by: string | null
          email: string | null
          gets_invoices: boolean
          gets_updates: boolean
          id: string
          name: string
          org_id: string
          owner_id: string | null
          phone: string | null
          role_id: string | null
          updated_at: string
          updated_by: string | null
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          gets_invoices?: boolean
          gets_updates?: boolean
          id?: string
          name: string
          org_id: string
          owner_id?: string | null
          phone?: string | null
          role_id?: string | null
          updated_at?: string
          updated_by?: string | null
          vendor_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          gets_invoices?: boolean
          gets_updates?: boolean
          id?: string
          name?: string
          org_id?: string
          owner_id?: string | null
          phone?: string | null
          role_id?: string | null
          updated_at?: string
          updated_by?: string | null
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contacts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_org_id_owner_id_fkey"
            columns: ["org_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "owners"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "contacts_org_id_role_id_fkey"
            columns: ["org_id", "role_id"]
            isOneToOne: false
            referencedRelation: "picklist_values"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "contacts_org_id_vendor_id_fkey"
            columns: ["org_id", "vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      memberships: {
        Row: {
          active: boolean
          created_at: string
          display_name: string
          hours_per_day: number
          id: string
          org_id: string
          profile_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          display_name: string
          hours_per_day?: number
          id?: string
          org_id: string
          profile_id: string
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          display_name?: string
          hours_per_day?: number
          id?: string
          org_id?: string
          profile_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_profile_same_org"
            columns: ["org_id", "profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      message_mentions: {
        Row: {
          label: string
          member_id: string
          message_id: string
          org_id: string
        }
        ComputedFields: never
        Insert: {
          label: string
          member_id: string
          message_id: string
          org_id: string
        }
        Update: {
          label?: string
          member_id?: string
          message_id?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_mentions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_mentions_org_id_member_id_fkey"
            columns: ["org_id", "member_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "message_mentions_org_id_message_id_fkey"
            columns: ["org_id", "message_id"]
            isOneToOne: false
            referencedRelation: "property_messages"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      notices: {
        Row: {
          created_at: string
          id: string
          kind: string
          member_id: string
          message_id: string
          org_id: string
          read_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          member_id: string
          message_id: string
          org_id: string
          read_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          member_id?: string
          message_id?: string
          org_id?: string
          read_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notices_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notices_org_id_member_id_fkey"
            columns: ["org_id", "member_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "notices_org_id_message_id_fkey"
            columns: ["org_id", "message_id"]
            isOneToOne: false
            referencedRelation: "property_messages"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
          time_zone: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          time_zone?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          time_zone?: string
        }
        Relationships: []
      }
      owners: {
        Row: {
          agreement_start: string | null
          billing_email: string | null
          created_at: string
          created_by: string | null
          custom_fields: NonNullable<Json>
          id: string
          invoice_terms_days: number | null
          mailing_address: string | null
          name: string
          notes: string | null
          org_id: string
          status: string
          type_id: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          agreement_start?: string | null
          billing_email?: string | null
          created_at?: string
          created_by?: string | null
          custom_fields?: NonNullable<Json>
          id?: string
          invoice_terms_days?: number | null
          mailing_address?: string | null
          name: string
          notes?: string | null
          org_id: string
          status?: string
          type_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          agreement_start?: string | null
          billing_email?: string | null
          created_at?: string
          created_by?: string | null
          custom_fields?: NonNullable<Json>
          id?: string
          invoice_terms_days?: number | null
          mailing_address?: string | null
          name?: string
          notes?: string | null
          org_id?: string
          status?: string
          type_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "owners_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "owners_org_id_type_id_fkey"
            columns: ["org_id", "type_id"]
            isOneToOne: false
            referencedRelation: "picklist_values"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      part_replacements: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          note: string | null
          org_id: string
          part_id: string
          replaced_by: string | null
          replaced_on: string
          spares_taken: number
          spares_used: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          org_id: string
          part_id: string
          replaced_by?: string | null
          replaced_on: string
          spares_taken?: number
          spares_used?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          org_id?: string
          part_id?: string
          replaced_by?: string | null
          replaced_on?: string
          spares_taken?: number
          spares_used?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "part_replacements_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_replacements_org_id_part_id_fkey"
            columns: ["org_id", "part_id"]
            isOneToOne: false
            referencedRelation: "asset_parts"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "part_replacements_org_id_part_id_fkey"
            columns: ["org_id", "part_id"]
            isOneToOne: false
            referencedRelation: "part_status"
            referencedColumns: ["org_id", "part_id"]
          },
          {
            foreignKeyName: "part_replacements_org_id_replaced_by_fkey"
            columns: ["org_id", "replaced_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      period_locks: {
        Row: {
          closed_at: string
          closed_by: string
          id: string
          org_id: string
          period_end: string
          period_start: string
          reopen_reason: string | null
          reopened_at: string | null
          reopened_by: string | null
        }
        ComputedFields: never
        Insert: {
          closed_at?: string
          closed_by: string
          id?: string
          org_id: string
          period_end: string
          period_start: string
          reopen_reason?: string | null
          reopened_at?: string | null
          reopened_by?: string | null
        }
        Update: {
          closed_at?: string
          closed_by?: string
          id?: string
          org_id?: string
          period_end?: string
          period_start?: string
          reopen_reason?: string | null
          reopened_at?: string | null
          reopened_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "period_locks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      picklist_values: {
        Row: {
          active: boolean
          created_at: string
          created_by: string | null
          id: string
          label: string
          list: string
          org_id: string
          position: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          label: string
          list: string
          org_id: string
          position?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string
          list?: string
          org_id?: string
          position?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "picklist_values_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          id: string
          is_admin: boolean
          name: string
          org_id: string
          permissions: NonNullable<Json>
          special: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_admin?: boolean
          name: string
          org_id: string
          permissions?: NonNullable<Json>
          special?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          id?: string
          is_admin?: boolean
          name?: string
          org_id?: string
          permissions?: NonNullable<Json>
          special?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "profiles_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      properties: {
        Row: {
          address: string | null
          bathrooms: number | null
          bedrooms: number | null
          city: string | null
          created_at: string
          created_by: string | null
          custom_fields: NonNullable<Json>
          guest_entries: number | null
          hot_tub: boolean
          id: string
          lead_id: string | null
          levels: number | null
          name: string
          notes: string | null
          org_id: string
          owner_id: string | null
          pms_listing_id: string | null
          postal_code: string | null
          sleeps: number | null
          state: string | null
          status: string
          type_id: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          bathrooms?: number | null
          bedrooms?: number | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          custom_fields?: NonNullable<Json>
          guest_entries?: number | null
          hot_tub?: boolean
          id?: string
          lead_id?: string | null
          levels?: number | null
          name: string
          notes?: string | null
          org_id: string
          owner_id?: string | null
          pms_listing_id?: string | null
          postal_code?: string | null
          sleeps?: number | null
          state?: string | null
          status?: string
          type_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          address?: string | null
          bathrooms?: number | null
          bedrooms?: number | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          custom_fields?: NonNullable<Json>
          guest_entries?: number | null
          hot_tub?: boolean
          id?: string
          lead_id?: string | null
          levels?: number | null
          name?: string
          notes?: string | null
          org_id?: string
          owner_id?: string | null
          pms_listing_id?: string | null
          postal_code?: string | null
          sleeps?: number | null
          state?: string | null
          status?: string
          type_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "properties_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_org_id_lead_id_fkey"
            columns: ["org_id", "lead_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "properties_org_id_owner_id_fkey"
            columns: ["org_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "owners"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "properties_org_id_type_id_fkey"
            columns: ["org_id", "type_id"]
            isOneToOne: false
            referencedRelation: "picklist_values"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      property_access_items: {
        Row: {
          created_at: string
          created_by: string | null
          has_value: boolean
          id: string
          kind_id: string
          notes: string | null
          org_id: string
          position: number
          property_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          has_value?: boolean
          id?: string
          kind_id: string
          notes?: string | null
          org_id: string
          position?: number
          property_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          has_value?: boolean
          id?: string
          kind_id?: string
          notes?: string | null
          org_id?: string
          position?: number
          property_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "property_access_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_access_items_org_id_kind_id_fkey"
            columns: ["org_id", "kind_id"]
            isOneToOne: false
            referencedRelation: "picklist_values"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "property_access_items_org_id_property_id_fkey"
            columns: ["org_id", "property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      property_accounts: {
        Row: {
          account_holder: string | null
          created_at: string
          created_by: string | null
          has_secrets: boolean
          id: string
          kind_id: string
          notes: string | null
          org_id: string
          phone: string | null
          property_id: string
          provider: string
          updated_at: string
          updated_by: string | null
          website: string | null
        }
        ComputedFields: never
        Insert: {
          account_holder?: string | null
          created_at?: string
          created_by?: string | null
          has_secrets?: boolean
          id?: string
          kind_id: string
          notes?: string | null
          org_id: string
          phone?: string | null
          property_id: string
          provider: string
          updated_at?: string
          updated_by?: string | null
          website?: string | null
        }
        Update: {
          account_holder?: string | null
          created_at?: string
          created_by?: string | null
          has_secrets?: boolean
          id?: string
          kind_id?: string
          notes?: string | null
          org_id?: string
          phone?: string | null
          property_id?: string
          provider?: string
          updated_at?: string
          updated_by?: string | null
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "property_accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_accounts_org_id_kind_id_fkey"
            columns: ["org_id", "kind_id"]
            isOneToOne: false
            referencedRelation: "picklist_values"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "property_accounts_org_id_property_id_fkey"
            columns: ["org_id", "property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      property_assets: {
        Row: {
          created_at: string
          created_by: string | null
          custom_fields: NonNullable<Json>
          id: string
          location: string | null
          make_model: string | null
          name: string
          notes: string | null
          org_id: string
          property_id: string
          purchased_from: string | null
          purchased_on: string | null
          serial_number: string | null
          updated_at: string
          updated_by: string | null
          vendor_id: string | null
          warranty_ends: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          custom_fields?: NonNullable<Json>
          id?: string
          location?: string | null
          make_model?: string | null
          name: string
          notes?: string | null
          org_id: string
          property_id: string
          purchased_from?: string | null
          purchased_on?: string | null
          serial_number?: string | null
          updated_at?: string
          updated_by?: string | null
          vendor_id?: string | null
          warranty_ends?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          custom_fields?: NonNullable<Json>
          id?: string
          location?: string | null
          make_model?: string | null
          name?: string
          notes?: string | null
          org_id?: string
          property_id?: string
          purchased_from?: string | null
          purchased_on?: string | null
          serial_number?: string | null
          updated_at?: string
          updated_by?: string | null
          vendor_id?: string | null
          warranty_ends?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "property_assets_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_assets_org_id_property_id_fkey"
            columns: ["org_id", "property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "property_assets_org_id_vendor_id_fkey"
            columns: ["org_id", "vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      property_beds: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          org_id: string
          property_id: string
          quantity: number
          type_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          org_id: string
          property_id: string
          quantity?: number
          type_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          org_id?: string
          property_id?: string
          quantity?: number
          type_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "property_beds_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_beds_org_id_property_id_fkey"
            columns: ["org_id", "property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "property_beds_org_id_type_id_fkey"
            columns: ["org_id", "type_id"]
            isOneToOne: false
            referencedRelation: "picklist_values"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      property_events: {
        Row: {
          actor_id: string | null
          body: string
          created_at: string
          id: string
          kind: string
          org_id: string
          property_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          body: string
          created_at?: string
          id?: string
          kind: string
          org_id: string
          property_id: string
        }
        Update: {
          actor_id?: string | null
          body?: string
          created_at?: string
          id?: string
          kind?: string
          org_id?: string
          property_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_events_org_id_actor_id_fkey"
            columns: ["org_id", "actor_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "property_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_events_org_id_property_id_fkey"
            columns: ["org_id", "property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      property_links: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          label: string
          org_id: string
          position: number
          property_id: string
          updated_at: string
          updated_by: string | null
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          label: string
          org_id: string
          position?: number
          property_id: string
          updated_at?: string
          updated_by?: string | null
          url: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string
          org_id?: string
          position?: number
          property_id?: string
          updated_at?: string
          updated_by?: string | null
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_links_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_links_org_id_property_id_fkey"
            columns: ["org_id", "property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      property_messages: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          edited_at: string | null
          id: string
          org_id: string
          pinned_at: string | null
          pinned_by: string | null
          property_id: string
          reply_to: string | null
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          edited_at?: string | null
          id?: string
          org_id: string
          pinned_at?: string | null
          pinned_by?: string | null
          property_id: string
          reply_to?: string | null
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          edited_at?: string | null
          id?: string
          org_id?: string
          pinned_at?: string | null
          pinned_by?: string | null
          property_id?: string
          reply_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "property_messages_org_id_author_id_fkey"
            columns: ["org_id", "author_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "property_messages_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_messages_org_id_property_id_fkey"
            columns: ["org_id", "property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "property_messages_org_id_property_id_reply_to_fkey"
            columns: ["org_id", "property_id", "reply_to"]
            isOneToOne: false
            referencedRelation: "property_messages"
            referencedColumns: ["org_id", "property_id", "id"]
          },
        ]
      }
      property_vendors: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          org_id: string
          position: number
          property_id: string
          updated_at: string
          updated_by: string | null
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          org_id: string
          position?: number
          property_id: string
          updated_at?: string
          updated_by?: string | null
          vendor_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          org_id?: string
          position?: number
          property_id?: string
          updated_at?: string
          updated_by?: string | null
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_vendors_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_vendors_org_id_property_id_fkey"
            columns: ["org_id", "property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "property_vendors_org_id_vendor_id_fkey"
            columns: ["org_id", "vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      record_locks: {
        Row: {
          id: string
          locked_at: string
          locked_by: string
          org_id: string
          reason: string
          record_id: string
          table_name: string
          unlock_reason: string | null
          unlocked_at: string | null
          unlocked_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          locked_at?: string
          locked_by: string
          org_id: string
          reason: string
          record_id: string
          table_name: string
          unlock_reason?: string | null
          unlocked_at?: string | null
          unlocked_by?: string | null
        }
        Update: {
          id?: string
          locked_at?: string
          locked_by?: string
          org_id?: string
          reason?: string
          record_id?: string
          table_name?: string
          unlock_reason?: string | null
          unlocked_at?: string | null
          unlocked_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "record_locks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      vendors: {
        Row: {
          created_at: string
          created_by: string | null
          custom_fields: NonNullable<Json>
          email: string | null
          id: string
          name: string
          notes: string | null
          org_id: string
          phone: string | null
          status: string
          trade_id: string | null
          updated_at: string
          updated_by: string | null
          w9_on_file: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          custom_fields?: NonNullable<Json>
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          org_id: string
          phone?: string | null
          status?: string
          trade_id?: string | null
          updated_at?: string
          updated_by?: string | null
          w9_on_file?: boolean
        }
        Update: {
          created_at?: string
          created_by?: string | null
          custom_fields?: NonNullable<Json>
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          org_id?: string
          phone?: string | null
          status?: string
          trade_id?: string | null
          updated_at?: string
          updated_by?: string | null
          w9_on_file?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "vendors_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendors_org_id_trade_id_fkey"
            columns: ["org_id", "trade_id"]
            isOneToOne: false
            referencedRelation: "picklist_values"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
    }
    Views: {
      part_status: {
        Row: {
          asset_id: string | null
          due_status: string | null
          last_replaced: string | null
          name: string | null
          next_due: string | null
          org_id: string | null
          part_id: string | null
          property_id: string | null
          replace_every_months: number | null
          spares_on_hand: number | null
          spares_status: string | null
          spec: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "asset_parts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_parts_org_id_property_id_asset_id_fkey"
            columns: ["org_id", "property_id", "asset_id"]
            isOneToOne: false
            referencedRelation: "property_assets"
            referencedColumns: ["org_id", "property_id", "id"]
          },
        ]
      }
    }
    Functions: {
      chat_people: {
        Args: { p_org: string }
        Returns: {
          email: string
          id: string
          name: string
        }[]
      }
      chat_unread: {
        Args: { p_org: string }
        Returns: {
          property_id: string
          unread: number
        }[]
      }
      close_period: {
        Args: { p_end: string; p_org: string; p_start: string }
        Returns: string
      }
      create_organization: {
        Args: { p_display_name: string; p_name: string }
        Returns: string
      }
      delete_event: { Args: { p_event: string }; Returns: undefined }
      delete_message: { Args: { p_message: string }; Returns: undefined }
      edit_message: {
        Args: { p_body: string; p_mentions?: string[]; p_message: string }
        Returns: undefined
      }
      lock_record: {
        Args: { p_id: string; p_reason: string; p_table: string }
        Returns: string
      }
      log_part_replacement: {
        Args: {
          p_date?: string
          p_note?: string
          p_part: string
          p_spares_used?: number
        }
        Returns: string
      }
      mark_chat_read: {
        Args: { p_property: string; p_through: string }
        Returns: undefined
      }
      mark_notices_read: {
        Args: { p_notice?: string; p_org: string }
        Returns: undefined
      }
      my_notices: {
        Args: { p_limit?: number; p_org: string }
        Returns: {
          author: string
          body: string
          created_at: string
          id: string
          message_id: string
          property_id: string
          property_name: string
          unread: boolean
        }[]
      }
      pin_message: {
        Args: { p_message: string; p_pinned: boolean }
        Returns: undefined
      }
      post_message: {
        Args: {
          p_body: string
          p_mentions?: string[]
          p_property: string
          p_reply_to?: string
        }
        Returns: string
      }
      property_chat: {
        Args: {
          p_include?: string
          p_limit?: number
          p_property: string
          p_show?: string
        }
        Returns: Json
      }
      reopen_period: {
        Args: { p_lock: string; p_reason: string }
        Returns: undefined
      }
      reveal_access_codes: {
        Args: { p_property: string }
        Returns: {
          item_id: string
          value: string
        }[]
      }
      reveal_account: {
        Args: { p_account: string }
        Returns: {
          account_number: string
          master_code: string
          password: string
          security_answers: string
          username: string
        }[]
      }
      set_access_code: {
        Args: { p_item: string; p_value: string }
        Returns: undefined
      }
      set_account_secrets: {
        Args: { p_account: string; p_values: Json }
        Returns: undefined
      }
      undo_part_replacement: {
        Args: { p_replacement: string }
        Returns: undefined
      }
      unlock_record: {
        Args: { p_id: string; p_reason: string; p_table: string }
        Returns: undefined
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

