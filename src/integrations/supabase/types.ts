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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      app_versions: {
        Row: {
          created_at: string
          download_count: number
          file_size_mb: number | null
          file_url: string
          id: string
          is_active: boolean
          release_notes: string | null
          updated_at: string
          uploaded_by: string | null
          version_code: number
          version_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          download_count?: number
          file_size_mb?: number | null
          file_url: string
          id?: string
          is_active?: boolean
          release_notes?: string | null
          updated_at?: string
          uploaded_by?: string | null
          version_code: number
          version_name: string
        }
        Update: {
          created_at?: string
          download_count?: number
          file_size_mb?: number | null
          file_url?: string
          id?: string
          is_active?: boolean
          release_notes?: string | null
          updated_at?: string
          uploaded_by?: string | null
          version_code?: number
          version_name?: string
        }
        Relationships: []
      }
      appointments: {
        Row: {
          appointment_date: string
          appointment_time: string
          cancellation_reason: string | null
          cancelled_at: string | null
          completed_at: string | null
          confirmed_at: string | null
          consultation_notes: string | null
          consultation_type: Database["public"]["Enums"]["consultation_type"]
          created_at: string
          doctor_id: string
          fee: number
          hospital_doctor_id: string | null
          id: string
          location_name: string | null
          notes: string | null
          patient_id: string
          practice_location_id: string | null
          prescription_uploaded_at: string | null
          prescription_url: string | null
          status: Database["public"]["Enums"]["appointment_status"]
          unique_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          appointment_date: string
          appointment_time: string
          cancellation_reason?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          confirmed_at?: string | null
          consultation_notes?: string | null
          consultation_type?: Database["public"]["Enums"]["consultation_type"]
          created_at?: string
          doctor_id: string
          fee: number
          hospital_doctor_id?: string | null
          id?: string
          location_name?: string | null
          notes?: string | null
          patient_id: string
          practice_location_id?: string | null
          prescription_uploaded_at?: string | null
          prescription_url?: string | null
          status?: Database["public"]["Enums"]["appointment_status"]
          unique_id?: string | null
          updated_at?: string
        }
        Update: {
          appointment_date?: string
          appointment_time?: string
          cancellation_reason?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          confirmed_at?: string | null
          consultation_notes?: string | null
          consultation_type?: Database["public"]["Enums"]["consultation_type"]
          created_at?: string
          doctor_id?: string
          fee?: number
          hospital_doctor_id?: string | null
          id?: string
          location_name?: string | null
          notes?: string | null
          patient_id?: string
          practice_location_id?: string | null
          prescription_uploaded_at?: string | null
          prescription_url?: string | null
          status?: Database["public"]["Enums"]["appointment_status"]
          unique_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_hospital_doctor_id_fkey"
            columns: ["hospital_doctor_id"]
            isOneToOne: false
            referencedRelation: "hospital_doctors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_practice_location_id_fkey"
            columns: ["practice_location_id"]
            isOneToOne: false
            referencedRelation: "doctor_practice_locations"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_links: {
        Row: {
          booking_id: string
          booking_ids: string[]
          booking_table: string
          created_at: string
          expires_at: string | null
          id: string
          patient_email: string | null
          purpose: string
          snapshot: NonNullable<Json>
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          booking_ids: string[]
          booking_table: string
          created_at?: string
          expires_at?: string | null
          id?: string
          patient_email?: string | null
          purpose: string
          snapshot?: NonNullable<Json>
          token: string
          used_at?: string | null
        }
        Update: {
          booking_id?: string
          booking_ids?: string[]
          booking_table?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          patient_email?: string | null
          purpose?: string
          snapshot?: NonNullable<Json>
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      chat_calls: {
        Row: {
          call_type: Database["public"]["Enums"]["call_type"]
          caller_id: string
          caller_type: string
          created_at: string
          daily_room_url: string | null
          duration_seconds: number | null
          ended_at: string | null
          id: string
          room_id: string
          started_at: string | null
          status: Database["public"]["Enums"]["call_status"]
        }
        ComputedFields: never
        Insert: {
          call_type: Database["public"]["Enums"]["call_type"]
          caller_id: string
          caller_type: string
          created_at?: string
          daily_room_url?: string | null
          duration_seconds?: number | null
          ended_at?: string | null
          id?: string
          room_id: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["call_status"]
        }
        Update: {
          call_type?: Database["public"]["Enums"]["call_type"]
          caller_id?: string
          caller_type?: string
          created_at?: string
          daily_room_url?: string | null
          duration_seconds?: number | null
          ended_at?: string | null
          id?: string
          room_id?: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["call_status"]
        }
        Relationships: [
          {
            foreignKeyName: "chat_calls_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          content: string | null
          created_at: string
          id: string
          is_read: boolean
          media_duration: number | null
          media_url: string | null
          message_type: Database["public"]["Enums"]["chat_message_type"]
          read_at: string | null
          room_id: string
          sender_id: string
          sender_type: string
          status: Database["public"]["Enums"]["message_delivery_status"]
        }
        ComputedFields: never
        Insert: {
          content?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          media_duration?: number | null
          media_url?: string | null
          message_type?: Database["public"]["Enums"]["chat_message_type"]
          read_at?: string | null
          room_id: string
          sender_id: string
          sender_type: string
          status?: Database["public"]["Enums"]["message_delivery_status"]
        }
        Update: {
          content?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          media_duration?: number | null
          media_url?: string | null
          message_type?: Database["public"]["Enums"]["chat_message_type"]
          read_at?: string | null
          room_id?: string
          sender_id?: string
          sender_type?: string
          status?: Database["public"]["Enums"]["message_delivery_status"]
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_rooms: {
        Row: {
          activated_at: string | null
          appointment_id: string
          created_at: string
          deactivated_at: string | null
          doctor_id: string
          id: string
          is_active: boolean
          patient_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          appointment_id: string
          created_at?: string
          deactivated_at?: string | null
          doctor_id: string
          id?: string
          is_active?: boolean
          patient_id: string
          updated_at?: string
        }
        Update: {
          activated_at?: string | null
          appointment_id?: string
          created_at?: string
          deactivated_at?: string | null
          doctor_id?: string
          id?: string
          is_active?: boolean
          patient_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_rooms_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: true
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_rooms_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["id"]
          },
        ]
      }
      cities: {
        Row: {
          created_at: string
          display_order: number | null
          id: string
          is_active: boolean | null
          name: string
          province_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number | null
          id?: string
          is_active?: boolean | null
          name: string
          province_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_order?: number | null
          id?: string
          is_active?: boolean | null
          name?: string
          province_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cities_province_id_fkey"
            columns: ["province_id"]
            isOneToOne: false
            referencedRelation: "provinces"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_settings: {
        Row: {
          commission_percentage: number
          created_at: string
          grace_period_days: number
          id: string
          is_active: boolean
          payment_cycle_days: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          commission_percentage?: number
          created_at?: string
          grace_period_days?: number
          id?: string
          is_active?: boolean
          payment_cycle_days?: number
          updated_at?: string
        }
        Update: {
          commission_percentage?: number
          created_at?: string
          grace_period_days?: number
          id?: string
          is_active?: boolean
          payment_cycle_days?: number
          updated_at?: string
        }
        Relationships: []
      }
      counted_events: {
        Row: {
          created_at: string
          day: string
          item_id: string
          kind: string
          visitor: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day?: string
          item_id: string
          kind: string
          visitor: string
        }
        Update: {
          created_at?: string
          day?: string
          item_id?: string
          kind?: string
          visitor?: string
        }
        Relationships: []
      }
      doctor_practice_locations: {
        Row: {
          address: string | null
          appointment_duration: number | null
          available_days: string[] | null
          available_time_end: string | null
          available_time_start: string | null
          city: string | null
          consultation_fee: number
          contact_phone: string | null
          created_at: string
          doctor_id: string
          followup_fee: number | null
          id: string
          is_active: boolean | null
          is_primary: boolean | null
          location_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          appointment_duration?: number | null
          available_days?: string[] | null
          available_time_end?: string | null
          available_time_start?: string | null
          city?: string | null
          consultation_fee: number
          contact_phone?: string | null
          created_at?: string
          doctor_id: string
          followup_fee?: number | null
          id?: string
          is_active?: boolean | null
          is_primary?: boolean | null
          location_name: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          appointment_duration?: number | null
          available_days?: string[] | null
          available_time_end?: string | null
          available_time_start?: string | null
          city?: string | null
          consultation_fee?: number
          contact_phone?: string | null
          created_at?: string
          doctor_id?: string
          followup_fee?: number | null
          id?: string
          is_active?: boolean | null
          is_primary?: boolean | null
          location_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "doctor_practice_locations_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["id"]
          },
        ]
      }
      doctor_profile_videos: {
        Row: {
          created_at: string
          description: string | null
          doctor_id: string
          duration_seconds: number
          hearts_count: number
          helpful_count: number
          id: string
          is_active: boolean
          likes_count: number
          thumbnail_url: string | null
          title: string | null
          updated_at: string
          video_url: string
          views_count: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          doctor_id: string
          duration_seconds: number
          hearts_count?: number
          helpful_count?: number
          id?: string
          is_active?: boolean
          likes_count?: number
          thumbnail_url?: string | null
          title?: string | null
          updated_at?: string
          video_url: string
          views_count?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          doctor_id?: string
          duration_seconds?: number
          hearts_count?: number
          helpful_count?: number
          id?: string
          is_active?: boolean
          likes_count?: number
          thumbnail_url?: string | null
          title?: string | null
          updated_at?: string
          video_url?: string
          views_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "doctor_profile_videos_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: true
            referencedRelation: "doctors"
            referencedColumns: ["id"]
          },
        ]
      }
      doctor_review_notes: {
        Row: {
          admin_notes: string | null
          doctor_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          doctor_id: string
          updated_at?: string
        }
        Update: {
          admin_notes?: string | null
          doctor_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "doctor_review_notes_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: true
            referencedRelation: "doctors"
            referencedColumns: ["id"]
          },
        ]
      }
      doctor_specializations: {
        Row: {
          created_at: string
          description: string | null
          display_order: number | null
          icon_name: string | null
          icon_url: string | null
          id: string
          is_active: boolean | null
          name: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          display_order?: number | null
          icon_name?: string | null
          icon_url?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          display_order?: number | null
          icon_name?: string | null
          icon_url?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      doctor_video_reactions: {
        Row: {
          created_at: string
          id: string
          reaction_type: string
          user_id: string
          video_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reaction_type: string
          user_id: string
          video_id: string
        }
        Update: {
          created_at?: string
          id?: string
          reaction_type?: string
          user_id?: string
          video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "doctor_video_reactions_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "doctor_profile_videos"
            referencedColumns: ["id"]
          },
        ]
      }
      doctor_video_views: {
        Row: {
          id: string
          ip_hash: string | null
          user_id: string | null
          video_id: string
          viewed_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          ip_hash?: string | null
          user_id?: string | null
          video_id: string
          viewed_at?: string
        }
        Update: {
          id?: string
          ip_hash?: string | null
          user_id?: string | null
          video_id?: string
          viewed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "doctor_video_views_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "doctor_profile_videos"
            referencedColumns: ["id"]
          },
        ]
      }
      doctors: {
        Row: {
          about: string | null
          admin_notes: string | null
          appointment_duration: number | null
          areas_of_expertise: string[] | null
          availability: string | null
          available_days: string[] | null
          available_time_end: string | null
          available_time_start: string | null
          bio: string | null
          city: string | null
          clinic_address: string | null
          clinic_name: string | null
          cnic_url: string | null
          consultation_fee: number | null
          consultation_type: string | null
          created_at: string
          date_of_birth: string | null
          degree_certificate_url: string | null
          email: string | null
          emergency_available: boolean | null
          experience_years: number | null
          featured_order: number | null
          firebase_uid: string | null
          followup_fee: number | null
          full_name: string
          gender: string | null
          hospital_name: string | null
          id: string
          is_active: boolean
          is_featured: boolean | null
          languages_spoken: string[] | null
          online_consultation_fee: number | null
          phone: string | null
          photo_url: string | null
          pmc_certificate_url: string | null
          pmc_number: string
          preferred_platform: string | null
          privacy_accepted: boolean | null
          qualification: string | null
          rating: number | null
          registration_council: string | null
          review_count: number | null
          reviewed_at: string | null
          reviewed_by: string | null
          services_offered: string[] | null
          specialization_id: string | null
          status: string
          sub_specialty: string | null
          terms_accepted: boolean | null
          updated_at: string
          user_id: string | null
          video_consultation: boolean | null
          whatsapp_number: string | null
        }
        ComputedFields: never
        Insert: {
          about?: string | null
          admin_notes?: string | null
          appointment_duration?: number | null
          areas_of_expertise?: string[] | null
          availability?: string | null
          available_days?: string[] | null
          available_time_end?: string | null
          available_time_start?: string | null
          bio?: string | null
          city?: string | null
          clinic_address?: string | null
          clinic_name?: string | null
          cnic_url?: string | null
          consultation_fee?: number | null
          consultation_type?: string | null
          created_at?: string
          date_of_birth?: string | null
          degree_certificate_url?: string | null
          email?: string | null
          emergency_available?: boolean | null
          experience_years?: number | null
          featured_order?: number | null
          firebase_uid?: string | null
          followup_fee?: number | null
          full_name: string
          gender?: string | null
          hospital_name?: string | null
          id?: string
          is_active?: boolean
          is_featured?: boolean | null
          languages_spoken?: string[] | null
          online_consultation_fee?: number | null
          phone?: string | null
          photo_url?: string | null
          pmc_certificate_url?: string | null
          pmc_number: string
          preferred_platform?: string | null
          privacy_accepted?: boolean | null
          qualification?: string | null
          rating?: number | null
          registration_council?: string | null
          review_count?: number | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          services_offered?: string[] | null
          specialization_id?: string | null
          status?: string
          sub_specialty?: string | null
          terms_accepted?: boolean | null
          updated_at?: string
          user_id?: string | null
          video_consultation?: boolean | null
          whatsapp_number?: string | null
        }
        Update: {
          about?: string | null
          admin_notes?: string | null
          appointment_duration?: number | null
          areas_of_expertise?: string[] | null
          availability?: string | null
          available_days?: string[] | null
          available_time_end?: string | null
          available_time_start?: string | null
          bio?: string | null
          city?: string | null
          clinic_address?: string | null
          clinic_name?: string | null
          cnic_url?: string | null
          consultation_fee?: number | null
          consultation_type?: string | null
          created_at?: string
          date_of_birth?: string | null
          degree_certificate_url?: string | null
          email?: string | null
          emergency_available?: boolean | null
          experience_years?: number | null
          featured_order?: number | null
          firebase_uid?: string | null
          followup_fee?: number | null
          full_name?: string
          gender?: string | null
          hospital_name?: string | null
          id?: string
          is_active?: boolean
          is_featured?: boolean | null
          languages_spoken?: string[] | null
          online_consultation_fee?: number | null
          phone?: string | null
          photo_url?: string | null
          pmc_certificate_url?: string | null
          pmc_number?: string
          preferred_platform?: string | null
          privacy_accepted?: boolean | null
          qualification?: string | null
          rating?: number | null
          registration_council?: string | null
          review_count?: number | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          services_offered?: string[] | null
          specialization_id?: string | null
          status?: string
          sub_specialty?: string | null
          terms_accepted?: boolean | null
          updated_at?: string
          user_id?: string | null
          video_consultation?: boolean | null
          whatsapp_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "doctors_specialization_id_fkey"
            columns: ["specialization_id"]
            isOneToOne: false
            referencedRelation: "doctor_specializations"
            referencedColumns: ["id"]
          },
        ]
      }
      email_events: {
        Row: {
          attempts: number
          audience: string
          created_at: string
          event_key: string
          event_type: string
          id: string
          last_error: string | null
          payload: NonNullable<Json>
          provider_message_id: string | null
          recipients: string[]
          sender: string | null
          sent_at: string | null
          status: string
          subject: string | null
          template: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          audience: string
          created_at?: string
          event_key: string
          event_type: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          provider_message_id?: string | null
          recipients: string[]
          sender?: string | null
          sent_at?: string | null
          status?: string
          subject?: string | null
          template: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          audience?: string
          created_at?: string
          event_key?: string
          event_type?: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          provider_message_id?: string | null
          recipients?: string[]
          sender?: string | null
          sent_at?: string | null
          status?: string
          subject?: string | null
          template?: string
          updated_at?: string
        }
        Relationships: []
      }
      emergency_nursing_requests: {
        Row: {
          accepted_nurse_id: string | null
          accepted_offer_id: string | null
          admin_notes: string | null
          cancellation_reason: string | null
          cancelled_at: string | null
          city: string | null
          completed_at: string | null
          created_at: string
          house_address: string | null
          id: string
          location_address: string | null
          location_lat: number
          location_lng: number
          notes: string | null
          patient_id: string
          patient_name: string
          patient_offer_price: number | null
          patient_phone: string
          patient_rating: number | null
          patient_review: string | null
          services_needed: string[]
          status: Database["public"]["Enums"]["emergency_request_status"]
          tip_amount: number | null
          updated_at: string
          urgency: Database["public"]["Enums"]["emergency_urgency"]
        }
        ComputedFields: never
        Insert: {
          accepted_nurse_id?: string | null
          accepted_offer_id?: string | null
          admin_notes?: string | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          city?: string | null
          completed_at?: string | null
          created_at?: string
          house_address?: string | null
          id?: string
          location_address?: string | null
          location_lat: number
          location_lng: number
          notes?: string | null
          patient_id: string
          patient_name: string
          patient_offer_price?: number | null
          patient_phone: string
          patient_rating?: number | null
          patient_review?: string | null
          services_needed?: string[]
          status?: Database["public"]["Enums"]["emergency_request_status"]
          tip_amount?: number | null
          updated_at?: string
          urgency?: Database["public"]["Enums"]["emergency_urgency"]
        }
        Update: {
          accepted_nurse_id?: string | null
          accepted_offer_id?: string | null
          admin_notes?: string | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          city?: string | null
          completed_at?: string | null
          created_at?: string
          house_address?: string | null
          id?: string
          location_address?: string | null
          location_lat?: number
          location_lng?: number
          notes?: string | null
          patient_id?: string
          patient_name?: string
          patient_offer_price?: number | null
          patient_phone?: string
          patient_rating?: number | null
          patient_review?: string | null
          services_needed?: string[]
          status?: Database["public"]["Enums"]["emergency_request_status"]
          tip_amount?: number | null
          updated_at?: string
          urgency?: Database["public"]["Enums"]["emergency_urgency"]
        }
        Relationships: []
      }
      fcm_tokens: {
        Row: {
          created_at: string
          device_type: string | null
          id: string
          is_active: boolean | null
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_type?: string | null
          id?: string
          is_active?: boolean | null
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_type?: string | null
          id?: string
          is_active?: boolean | null
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      health_comment_likes: {
        Row: {
          comment_id: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "health_comment_likes_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "health_post_comments"
            referencedColumns: ["id"]
          },
        ]
      }
      health_packages: {
        Row: {
          created_at: string
          description: string | null
          discount_percentage: number | null
          discounted_price: number
          featured_order: number | null
          id: string
          is_active: boolean | null
          is_featured: boolean | null
          lab_id: string
          name: string
          original_price: number
          tests_included: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          discount_percentage?: number | null
          discounted_price?: number
          featured_order?: number | null
          id?: string
          is_active?: boolean | null
          is_featured?: boolean | null
          lab_id: string
          name: string
          original_price?: number
          tests_included?: Json | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          discount_percentage?: number | null
          discounted_price?: number
          featured_order?: number | null
          id?: string
          is_active?: boolean | null
          is_featured?: boolean | null
          lab_id?: string
          name?: string
          original_price?: number
          tests_included?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "health_packages_lab_id_fkey"
            columns: ["lab_id"]
            isOneToOne: false
            referencedRelation: "labs"
            referencedColumns: ["id"]
          },
        ]
      }
      health_post_comments: {
        Row: {
          content: string
          created_at: string
          doctor_id: string | null
          id: string
          is_doctor_reply: boolean
          likes_count: number
          parent_comment_id: string | null
          post_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          doctor_id?: string | null
          id?: string
          is_doctor_reply?: boolean
          likes_count?: number
          parent_comment_id?: string | null
          post_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          doctor_id?: string | null
          id?: string
          is_doctor_reply?: boolean
          likes_count?: number
          parent_comment_id?: string | null
          post_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "health_post_comments_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "health_post_comments_parent_comment_id_fkey"
            columns: ["parent_comment_id"]
            isOneToOne: false
            referencedRelation: "health_post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "health_post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "health_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      health_post_likes: {
        Row: {
          created_at: string
          id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "health_post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "health_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      health_posts: {
        Row: {
          author_id: string
          author_type: string
          comments_count: number
          content: string
          created_at: string
          doctor_id: string | null
          excerpt: string | null
          featured_image_url: string | null
          id: string
          is_published: boolean
          likes_count: number
          tags: string[] | null
          title: string
          updated_at: string
          views_count: number
        }
        ComputedFields: never
        Insert: {
          author_id: string
          author_type: string
          comments_count?: number
          content: string
          created_at?: string
          doctor_id?: string | null
          excerpt?: string | null
          featured_image_url?: string | null
          id?: string
          is_published?: boolean
          likes_count?: number
          tags?: string[] | null
          title: string
          updated_at?: string
          views_count?: number
        }
        Update: {
          author_id?: string
          author_type?: string
          comments_count?: number
          content?: string
          created_at?: string
          doctor_id?: string | null
          excerpt?: string | null
          featured_image_url?: string | null
          id?: string
          is_published?: boolean
          likes_count?: number
          tags?: string[] | null
          title?: string
          updated_at?: string
          views_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "health_posts_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["id"]
          },
        ]
      }
      hero_settings: {
        Row: {
          background_gradient: string | null
          badge_text: string | null
          content_ratio: number | null
          created_at: string
          hero_alignment: string | null
          hero_border_radius: number | null
          hero_image_url: string | null
          hero_margin_bottom: number | null
          hero_margin_left: number | null
          hero_margin_right: number | null
          hero_margin_top: number | null
          hero_max_width: number | null
          hero_min_height: number | null
          hero_padding_x: number | null
          hero_padding_y: number | null
          hero_shadow_intensity: number | null
          id: string
          image_blend_mode: string | null
          image_fade_intensity: number | null
          image_gradient_direction: string | null
          image_height: number | null
          image_mask_type: string | null
          image_overlay_color: string | null
          image_overlay_opacity: number | null
          image_position_x: number | null
          image_position_y: number | null
          image_soft_edges: boolean | null
          image_width: number | null
          is_active: boolean | null
          page_background_color: string | null
          search_placeholder: string | null
          title_highlight: string
          title_line1: string
          title_line2: string
          trust_badges: Json | null
          typing_words: string[] | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          background_gradient?: string | null
          badge_text?: string | null
          content_ratio?: number | null
          created_at?: string
          hero_alignment?: string | null
          hero_border_radius?: number | null
          hero_image_url?: string | null
          hero_margin_bottom?: number | null
          hero_margin_left?: number | null
          hero_margin_right?: number | null
          hero_margin_top?: number | null
          hero_max_width?: number | null
          hero_min_height?: number | null
          hero_padding_x?: number | null
          hero_padding_y?: number | null
          hero_shadow_intensity?: number | null
          id?: string
          image_blend_mode?: string | null
          image_fade_intensity?: number | null
          image_gradient_direction?: string | null
          image_height?: number | null
          image_mask_type?: string | null
          image_overlay_color?: string | null
          image_overlay_opacity?: number | null
          image_position_x?: number | null
          image_position_y?: number | null
          image_soft_edges?: boolean | null
          image_width?: number | null
          is_active?: boolean | null
          page_background_color?: string | null
          search_placeholder?: string | null
          title_highlight?: string
          title_line1?: string
          title_line2?: string
          trust_badges?: Json | null
          typing_words?: string[] | null
          updated_at?: string
        }
        Update: {
          background_gradient?: string | null
          badge_text?: string | null
          content_ratio?: number | null
          created_at?: string
          hero_alignment?: string | null
          hero_border_radius?: number | null
          hero_image_url?: string | null
          hero_margin_bottom?: number | null
          hero_margin_left?: number | null
          hero_margin_right?: number | null
          hero_margin_top?: number | null
          hero_max_width?: number | null
          hero_min_height?: number | null
          hero_padding_x?: number | null
          hero_padding_y?: number | null
          hero_shadow_intensity?: number | null
          id?: string
          image_blend_mode?: string | null
          image_fade_intensity?: number | null
          image_gradient_direction?: string | null
          image_height?: number | null
          image_mask_type?: string | null
          image_overlay_color?: string | null
          image_overlay_opacity?: number | null
          image_position_x?: number | null
          image_position_y?: number | null
          image_soft_edges?: boolean | null
          image_width?: number | null
          is_active?: boolean | null
          page_background_color?: string | null
          search_placeholder?: string | null
          title_highlight?: string
          title_line1?: string
          title_line2?: string
          trust_badges?: Json | null
          typing_words?: string[] | null
          updated_at?: string
        }
        Relationships: []
      }
      homepage_sections: {
        Row: {
          accent_color: string | null
          background_color: string | null
          background_gradient: string | null
          card_border_radius: number | null
          card_height: number | null
          card_shadow: string | null
          card_width: string | null
          columns_desktop: number | null
          columns_mobile: number | null
          columns_tablet: number | null
          created_at: string
          custom_content: Json | null
          display_order: number | null
          icon_container_size: number | null
          icon_size: number | null
          id: string
          image_border_radius: number | null
          image_fit: string | null
          image_height: number | null
          image_position_x: number | null
          image_position_y: number | null
          image_width: string | null
          is_visible: boolean | null
          items_gap: number | null
          justify_content: string | null
          layout_mode: string | null
          max_items: number | null
          section_key: string
          section_padding_x: number | null
          section_padding_y: number | null
          section_type: string | null
          show_labels: boolean | null
          subtitle: string | null
          text_color: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accent_color?: string | null
          background_color?: string | null
          background_gradient?: string | null
          card_border_radius?: number | null
          card_height?: number | null
          card_shadow?: string | null
          card_width?: string | null
          columns_desktop?: number | null
          columns_mobile?: number | null
          columns_tablet?: number | null
          created_at?: string
          custom_content?: Json | null
          display_order?: number | null
          icon_container_size?: number | null
          icon_size?: number | null
          id?: string
          image_border_radius?: number | null
          image_fit?: string | null
          image_height?: number | null
          image_position_x?: number | null
          image_position_y?: number | null
          image_width?: string | null
          is_visible?: boolean | null
          items_gap?: number | null
          justify_content?: string | null
          layout_mode?: string | null
          max_items?: number | null
          section_key: string
          section_padding_x?: number | null
          section_padding_y?: number | null
          section_type?: string | null
          show_labels?: boolean | null
          subtitle?: string | null
          text_color?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          accent_color?: string | null
          background_color?: string | null
          background_gradient?: string | null
          card_border_radius?: number | null
          card_height?: number | null
          card_shadow?: string | null
          card_width?: string | null
          columns_desktop?: number | null
          columns_mobile?: number | null
          columns_tablet?: number | null
          created_at?: string
          custom_content?: Json | null
          display_order?: number | null
          icon_container_size?: number | null
          icon_size?: number | null
          id?: string
          image_border_radius?: number | null
          image_fit?: string | null
          image_height?: number | null
          image_position_x?: number | null
          image_position_y?: number | null
          image_width?: string | null
          is_visible?: boolean | null
          items_gap?: number | null
          justify_content?: string | null
          layout_mode?: string | null
          max_items?: number | null
          section_key?: string
          section_padding_x?: number | null
          section_padding_y?: number | null
          section_type?: string | null
          show_labels?: boolean | null
          subtitle?: string | null
          text_color?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      hospital_doctors: {
        Row: {
          address: string | null
          appointment_duration: number | null
          available_days: string[] | null
          available_time_end: string | null
          available_time_start: string | null
          city: string | null
          consultation_fee: number | null
          contact_phone: string | null
          created_at: string
          department: string | null
          doctor_id: string
          end_year: number | null
          followup_fee: number | null
          hospital_id: string
          id: string
          is_active: boolean | null
          is_current: boolean | null
          is_primary: boolean | null
          schedule: string | null
          start_year: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          appointment_duration?: number | null
          available_days?: string[] | null
          available_time_end?: string | null
          available_time_start?: string | null
          city?: string | null
          consultation_fee?: number | null
          contact_phone?: string | null
          created_at?: string
          department?: string | null
          doctor_id: string
          end_year?: number | null
          followup_fee?: number | null
          hospital_id: string
          id?: string
          is_active?: boolean | null
          is_current?: boolean | null
          is_primary?: boolean | null
          schedule?: string | null
          start_year?: number | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          appointment_duration?: number | null
          available_days?: string[] | null
          available_time_end?: string | null
          available_time_start?: string | null
          city?: string | null
          consultation_fee?: number | null
          contact_phone?: string | null
          created_at?: string
          department?: string | null
          doctor_id?: string
          end_year?: number | null
          followup_fee?: number | null
          hospital_id?: string
          id?: string
          is_active?: boolean | null
          is_current?: boolean | null
          is_primary?: boolean | null
          schedule?: string | null
          start_year?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hospital_doctors_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hospital_doctors_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
        ]
      }
      hospitals: {
        Row: {
          address: string | null
          bed_count: number | null
          city: string | null
          closing_time: string | null
          contact_email: string | null
          contact_phone: string | null
          cover_image_url: string | null
          created_at: string
          departments: string[] | null
          description: string | null
          display_order: number | null
          emergency_available: boolean | null
          facilities: string[] | null
          featured_order: number | null
          id: string
          is_active: boolean | null
          is_featured: boolean | null
          logo_url: string | null
          name: string
          opening_time: string | null
          rating: number | null
          review_count: number | null
          slug: string
          specialties: string[] | null
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          bed_count?: number | null
          city?: string | null
          closing_time?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          cover_image_url?: string | null
          created_at?: string
          departments?: string[] | null
          description?: string | null
          display_order?: number | null
          emergency_available?: boolean | null
          facilities?: string[] | null
          featured_order?: number | null
          id?: string
          is_active?: boolean | null
          is_featured?: boolean | null
          logo_url?: string | null
          name: string
          opening_time?: string | null
          rating?: number | null
          review_count?: number | null
          slug: string
          specialties?: string[] | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          address?: string | null
          bed_count?: number | null
          city?: string | null
          closing_time?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          cover_image_url?: string | null
          created_at?: string
          departments?: string[] | null
          description?: string | null
          display_order?: number | null
          emergency_available?: boolean | null
          facilities?: string[] | null
          featured_order?: number | null
          id?: string
          is_active?: boolean | null
          is_featured?: boolean | null
          logo_url?: string | null
          name?: string
          opening_time?: string | null
          rating?: number | null
          review_count?: number | null
          slug?: string
          specialties?: string[] | null
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      lab_partner_applications: {
        Row: {
          address: string | null
          admin_notes: string | null
          applicant_name: string
          city: string
          created_at: string
          designation: string | null
          email: string | null
          firebase_uid: string
          id: string
          kind: string
          lab_id: string | null
          lab_name: string
          mou_accepted_at: string
          mou_signed_name: string
          patient_discount_percentage: number
          phone: string
          reviewed_at: string | null
          share_percentage: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          admin_notes?: string | null
          applicant_name: string
          city: string
          created_at?: string
          designation?: string | null
          email?: string | null
          firebase_uid: string
          id?: string
          kind: string
          lab_id?: string | null
          lab_name: string
          mou_accepted_at?: string
          mou_signed_name: string
          patient_discount_percentage?: number
          phone: string
          reviewed_at?: string | null
          share_percentage?: number
          status?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          admin_notes?: string | null
          applicant_name?: string
          city?: string
          created_at?: string
          designation?: string | null
          email?: string | null
          firebase_uid?: string
          id?: string
          kind?: string
          lab_id?: string | null
          lab_name?: string
          mou_accepted_at?: string
          mou_signed_name?: string
          patient_discount_percentage?: number
          phone?: string
          reviewed_at?: string | null
          share_percentage?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lab_partner_applications_lab_id_fkey"
            columns: ["lab_id"]
            isOneToOne: false
            referencedRelation: "labs"
            referencedColumns: ["id"]
          },
        ]
      }
      lab_tests: {
        Row: {
          created_at: string
          discounted_price: number | null
          id: string
          is_available: boolean | null
          lab_id: string
          price: number
          test_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          discounted_price?: number | null
          id?: string
          is_available?: boolean | null
          lab_id: string
          price: number
          test_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          discounted_price?: number | null
          id?: string
          is_available?: boolean | null
          lab_id?: string
          price?: number
          test_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lab_tests_lab_id_fkey"
            columns: ["lab_id"]
            isOneToOne: false
            referencedRelation: "labs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lab_tests_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "tests"
            referencedColumns: ["id"]
          },
        ]
      }
      labs: {
        Row: {
          branches: Json | null
          cities: string[] | null
          closing_time: string | null
          contact_email: string | null
          contact_phone: string | null
          cover_image_url: string | null
          created_at: string
          description: string | null
          discount_percentage: number | null
          featured_order: number | null
          home_collection_charge: number
          home_collection_days: string[]
          home_collection_enabled: boolean
          home_collection_end: string
          home_collection_slot_minutes: number
          home_collection_start: string
          id: string
          is_active: boolean | null
          is_featured: boolean | null
          logo_url: string | null
          name: string
          opening_time: string | null
          popular_tests: string[] | null
          rating: number | null
          review_count: number | null
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branches?: Json | null
          cities?: string[] | null
          closing_time?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          cover_image_url?: string | null
          created_at?: string
          description?: string | null
          discount_percentage?: number | null
          featured_order?: number | null
          home_collection_charge?: number
          home_collection_days?: string[]
          home_collection_enabled?: boolean
          home_collection_end?: string
          home_collection_slot_minutes?: number
          home_collection_start?: string
          id?: string
          is_active?: boolean | null
          is_featured?: boolean | null
          logo_url?: string | null
          name: string
          opening_time?: string | null
          popular_tests?: string[] | null
          rating?: number | null
          review_count?: number | null
          slug: string
          updated_at?: string
        }
        Update: {
          branches?: Json | null
          cities?: string[] | null
          closing_time?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          cover_image_url?: string | null
          created_at?: string
          description?: string | null
          discount_percentage?: number | null
          featured_order?: number | null
          home_collection_charge?: number
          home_collection_days?: string[]
          home_collection_enabled?: boolean
          home_collection_end?: string
          home_collection_slot_minutes?: number
          home_collection_start?: string
          id?: string
          is_active?: boolean | null
          is_featured?: boolean | null
          logo_url?: string | null
          name?: string
          opening_time?: string | null
          popular_tests?: string[] | null
          rating?: number | null
          review_count?: number | null
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      legal_pages: {
        Row: {
          badge_text: string | null
          created_at: string
          display_order: number | null
          footer_label: string | null
          footer_section: string | null
          icon_name: string | null
          id: string
          is_active: boolean | null
          last_updated: string | null
          page_type: string
          route_path: string
          sections: NonNullable<Json>
          show_in_footer: boolean | null
          subtitle: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          badge_text?: string | null
          created_at?: string
          display_order?: number | null
          footer_label?: string | null
          footer_section?: string | null
          icon_name?: string | null
          id?: string
          is_active?: boolean | null
          last_updated?: string | null
          page_type: string
          route_path: string
          sections?: NonNullable<Json>
          show_in_footer?: boolean | null
          subtitle?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          badge_text?: string | null
          created_at?: string
          display_order?: number | null
          footer_label?: string | null
          footer_section?: string | null
          icon_name?: string | null
          id?: string
          is_active?: boolean | null
          last_updated?: string | null
          page_type?: string
          route_path?: string
          sections?: NonNullable<Json>
          show_in_footer?: boolean | null
          subtitle?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      marketing_campaigns: {
        Row: {
          audience: NonNullable<Json>
          created_at: string
          created_by: string | null
          description: string
          design: NonNullable<Json>
          id: string
          link: NonNullable<Json>
          name: string
          preview_text: string
          reply_to: string
          scheduled_at: string | null
          sender_name: string
          sent_at: string | null
          status: string
          subject: string
          template: string | null
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audience?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          description?: string
          design?: NonNullable<Json>
          id?: string
          link?: NonNullable<Json>
          name: string
          preview_text?: string
          reply_to?: string
          scheduled_at?: string | null
          sender_name?: string
          sent_at?: string | null
          status?: string
          subject?: string
          template?: string | null
          type?: string
          updated_at?: string
        }
        Update: {
          audience?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          description?: string
          design?: NonNullable<Json>
          id?: string
          link?: NonNullable<Json>
          name?: string
          preview_text?: string
          reply_to?: string
          scheduled_at?: string | null
          sender_name?: string
          sent_at?: string | null
          status?: string
          subject?: string
          template?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      marketing_contacts: {
        Row: {
          created_at: string
          email: string
          last_seen_at: string
          uid: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          last_seen_at?: string
          uid: string
        }
        Update: {
          created_at?: string
          email?: string
          last_seen_at?: string
          uid?: string
        }
        Relationships: []
      }
      marketing_recipients: {
        Row: {
          attempts: number
          banner_clicks: number
          campaign_id: string
          city: string
          claimed_at: string | null
          clicked_at: string | null
          clicks: number
          delivery: string | null
          email: string
          error: string | null
          id: string
          lab_name: string
          name: string
          opened_at: string | null
          provider_message_id: string | null
          registered_at: string | null
          role: string
          sent_at: string | null
          status: string
          token: string
          uid: string | null
          unsubscribed_at: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          banner_clicks?: number
          campaign_id: string
          city?: string
          claimed_at?: string | null
          clicked_at?: string | null
          clicks?: number
          delivery?: string | null
          email: string
          error?: string | null
          id?: string
          lab_name?: string
          name?: string
          opened_at?: string | null
          provider_message_id?: string | null
          registered_at?: string | null
          role?: string
          sent_at?: string | null
          status?: string
          token?: string
          uid?: string | null
          unsubscribed_at?: string | null
        }
        Update: {
          attempts?: number
          banner_clicks?: number
          campaign_id?: string
          city?: string
          claimed_at?: string | null
          clicked_at?: string | null
          clicks?: number
          delivery?: string | null
          email?: string
          error?: string | null
          id?: string
          lab_name?: string
          name?: string
          opened_at?: string | null
          provider_message_id?: string | null
          registered_at?: string | null
          role?: string
          sent_at?: string | null
          status?: string
          token?: string
          uid?: string | null
          unsubscribed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marketing_recipients_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_settings: {
        Row: {
          app_link: string
          button_color: string
          default_banner: string | null
          footer: string
          id: boolean
          reply_to: string
          sender_name: string
          updated_at: string
          website_link: string
        }
        ComputedFields: never
        Insert: {
          app_link?: string
          button_color?: string
          default_banner?: string | null
          footer?: string
          id?: boolean
          reply_to?: string
          sender_name?: string
          updated_at?: string
          website_link?: string
        }
        Update: {
          app_link?: string
          button_color?: string
          default_banner?: string | null
          footer?: string
          id?: boolean
          reply_to?: string
          sender_name?: string
          updated_at?: string
          website_link?: string
        }
        Relationships: []
      }
      marketing_unsubscribes: {
        Row: {
          campaign_id: string | null
          created_at: string
          email: string
          reason: string
          status: string
          uid: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          campaign_id?: string | null
          created_at?: string
          email: string
          reason?: string
          status?: string
          uid?: string | null
          updated_at?: string
        }
        Update: {
          campaign_id?: string | null
          created_at?: string
          email?: string
          reason?: string
          status?: string
          uid?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_unsubscribes_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      medical_stores: {
        Row: {
          admin_notes: string | null
          area: string
          city: string
          closing_time: string | null
          cnic: string | null
          cover_image_url: string | null
          created_at: string
          delivery_available: boolean | null
          email: string | null
          featured_order: number | null
          firebase_uid: string | null
          full_address: string
          google_maps_url: string | null
          id: string
          is_24_hours: boolean | null
          is_active: boolean | null
          is_featured: boolean | null
          license_number: string
          location_lat: number | null
          location_lng: number | null
          logo_url: string | null
          name: string
          opening_time: string | null
          owner_name: string
          phone: string
          rating: number | null
          review_count: number | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          area: string
          city: string
          closing_time?: string | null
          cnic?: string | null
          cover_image_url?: string | null
          created_at?: string
          delivery_available?: boolean | null
          email?: string | null
          featured_order?: number | null
          firebase_uid?: string | null
          full_address: string
          google_maps_url?: string | null
          id?: string
          is_24_hours?: boolean | null
          is_active?: boolean | null
          is_featured?: boolean | null
          license_number: string
          location_lat?: number | null
          location_lng?: number | null
          logo_url?: string | null
          name: string
          opening_time?: string | null
          owner_name: string
          phone: string
          rating?: number | null
          review_count?: number | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          admin_notes?: string | null
          area?: string
          city?: string
          closing_time?: string | null
          cnic?: string | null
          cover_image_url?: string | null
          created_at?: string
          delivery_available?: boolean | null
          email?: string | null
          featured_order?: number | null
          firebase_uid?: string | null
          full_address?: string
          google_maps_url?: string | null
          id?: string
          is_24_hours?: boolean | null
          is_active?: boolean | null
          is_featured?: boolean | null
          license_number?: string
          location_lat?: number | null
          location_lng?: number | null
          logo_url?: string | null
          name?: string
          opening_time?: string | null
          owner_name?: string
          phone?: string
          rating?: number | null
          review_count?: number | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      medicine_orders: {
        Row: {
          cancellation_reason: string | null
          cancelled_at: string | null
          created_at: string
          delivery_address: string
          delivery_lat: number | null
          delivery_lng: number | null
          dispatched_at: string | null
          estimated_delivery_time: string | null
          estimated_price: number | null
          final_price: number | null
          id: string
          medicines: Json | null
          notes: string | null
          pharmacy_confirmed_at: string | null
          pharmacy_notes: string | null
          prepared_at: string | null
          prescription_url: string | null
          status: string
          store_id: string
          unique_id: string
          updated_at: string
          user_confirmed_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancellation_reason?: string | null
          cancelled_at?: string | null
          created_at?: string
          delivery_address: string
          delivery_lat?: number | null
          delivery_lng?: number | null
          dispatched_at?: string | null
          estimated_delivery_time?: string | null
          estimated_price?: number | null
          final_price?: number | null
          id?: string
          medicines?: Json | null
          notes?: string | null
          pharmacy_confirmed_at?: string | null
          pharmacy_notes?: string | null
          prepared_at?: string | null
          prescription_url?: string | null
          status?: string
          store_id: string
          unique_id: string
          updated_at?: string
          user_confirmed_at?: string | null
          user_id: string
        }
        Update: {
          cancellation_reason?: string | null
          cancelled_at?: string | null
          created_at?: string
          delivery_address?: string
          delivery_lat?: number | null
          delivery_lng?: number | null
          dispatched_at?: string | null
          estimated_delivery_time?: string | null
          estimated_price?: number | null
          final_price?: number | null
          id?: string
          medicines?: Json | null
          notes?: string | null
          pharmacy_confirmed_at?: string | null
          pharmacy_notes?: string | null
          prepared_at?: string | null
          prescription_url?: string | null
          status?: string
          store_id?: string
          unique_id?: string
          updated_at?: string
          user_confirmed_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "medicine_orders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "medical_stores"
            referencedColumns: ["id"]
          },
        ]
      }
      nurse_bookings: {
        Row: {
          cancelled_at: string | null
          completed_at: string | null
          confirmed_at: string | null
          created_at: string
          id: string
          notes: string | null
          nurse_id: string
          nurse_notes: string | null
          patient_address: string | null
          patient_id: string | null
          patient_name: string
          patient_phone: string
          preferred_date: string
          preferred_time: string
          service_needed: string
          status: string
          unique_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          completed_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          nurse_id: string
          nurse_notes?: string | null
          patient_address?: string | null
          patient_id?: string | null
          patient_name: string
          patient_phone: string
          preferred_date: string
          preferred_time: string
          service_needed: string
          status?: string
          unique_id?: string | null
          updated_at?: string
        }
        Update: {
          cancelled_at?: string | null
          completed_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          nurse_id?: string
          nurse_notes?: string | null
          patient_address?: string | null
          patient_id?: string | null
          patient_name?: string
          patient_phone?: string
          preferred_date?: string
          preferred_time?: string
          service_needed?: string
          status?: string
          unique_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nurse_bookings_nurse_id_fkey"
            columns: ["nurse_id"]
            isOneToOne: false
            referencedRelation: "nurses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nurse_bookings_nurse_id_fkey"
            columns: ["nurse_id"]
            isOneToOne: false
            referencedRelation: "public_nurses"
            referencedColumns: ["id"]
          },
        ]
      }
      nurse_commission_payments: {
        Row: {
          admin_notes: string | null
          amount: number
          created_at: string
          id: string
          nurse_id: string
          payment_method: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          screenshot_url: string | null
          status: string
          transaction_reference: string | null
          updated_at: string
          wallet_id: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          amount: number
          created_at?: string
          id?: string
          nurse_id: string
          payment_method?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          screenshot_url?: string | null
          status?: string
          transaction_reference?: string | null
          updated_at?: string
          wallet_id: string
        }
        Update: {
          admin_notes?: string | null
          amount?: number
          created_at?: string
          id?: string
          nurse_id?: string
          payment_method?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          screenshot_url?: string | null
          status?: string
          transaction_reference?: string | null
          updated_at?: string
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nurse_commission_payments_nurse_id_fkey"
            columns: ["nurse_id"]
            isOneToOne: false
            referencedRelation: "nurses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nurse_commission_payments_nurse_id_fkey"
            columns: ["nurse_id"]
            isOneToOne: false
            referencedRelation: "public_nurses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nurse_commission_payments_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "nurse_wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      nurse_emergency_tracking: {
        Row: {
          arrived_at: string | null
          current_lat: number
          current_lng: number
          id: string
          nurse_id: string
          request_id: string
          service_started_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          arrived_at?: string | null
          current_lat: number
          current_lng: number
          id?: string
          nurse_id: string
          request_id: string
          service_started_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          arrived_at?: string | null
          current_lat?: number
          current_lng?: number
          id?: string
          nurse_id?: string
          request_id?: string
          service_started_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nurse_emergency_tracking_nurse_id_fkey"
            columns: ["nurse_id"]
            isOneToOne: false
            referencedRelation: "nurses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nurse_emergency_tracking_nurse_id_fkey"
            columns: ["nurse_id"]
            isOneToOne: false
            referencedRelation: "public_nurses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nurse_emergency_tracking_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "emergency_nursing_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      nurse_hospitals: {
        Row: {
          created_at: string
          department: string | null
          end_year: number | null
          hospital_id: string
          id: string
          is_current: boolean | null
          nurse_id: string
          schedule: string | null
          start_year: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          department?: string | null
          end_year?: number | null
          hospital_id: string
          id?: string
          is_current?: boolean | null
          nurse_id: string
          schedule?: string | null
          start_year?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          department?: string | null
          end_year?: number | null
          hospital_id?: string
          id?: string
          is_current?: boolean | null
          nurse_id?: string
          schedule?: string | null
          start_year?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nurse_hospitals_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nurse_hospitals_nurse_id_fkey"
            columns: ["nurse_id"]
            isOneToOne: false
            referencedRelation: "nurses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nurse_hospitals_nurse_id_fkey"
            columns: ["nurse_id"]
            isOneToOne: false
            referencedRelation: "public_nurses"
            referencedColumns: ["id"]
          },
        ]
      }
      nurse_offers: {
        Row: {
          created_at: string
          distance_km: number | null
          eta_minutes: number
          id: string
          message: string | null
          nurse_id: string
          nurse_lat: number | null
          nurse_lng: number | null
          offered_price: number
          patient_counter_price: number | null
          request_id: string
          status: Database["public"]["Enums"]["nurse_offer_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          distance_km?: number | null
          eta_minutes: number
          id?: string
          message?: string | null
          nurse_id: string
          nurse_lat?: number | null
          nurse_lng?: number | null
          offered_price: number
          patient_counter_price?: number | null
          request_id: string
          status?: Database["public"]["Enums"]["nurse_offer_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          distance_km?: number | null
          eta_minutes?: number
          id?: string
          message?: string | null
          nurse_id?: string
          nurse_lat?: number | null
          nurse_lng?: number | null
          offered_price?: number
          patient_counter_price?: number | null
          request_id?: string
          status?: Database["public"]["Enums"]["nurse_offer_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nurse_offers_nurse_id_fkey"
            columns: ["nurse_id"]
            isOneToOne: false
            referencedRelation: "nurses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nurse_offers_nurse_id_fkey"
            columns: ["nurse_id"]
            isOneToOne: false
            referencedRelation: "public_nurses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nurse_offers_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "emergency_nursing_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      nurse_wallet_transactions: {
        Row: {
          amount: number
          booking_id: string
          booking_type: string
          commission_amount: number
          created_at: string
          id: string
          net_amount: number
          nurse_id: string
          status: string
          wallet_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          booking_id: string
          booking_type: string
          commission_amount: number
          created_at?: string
          id?: string
          net_amount: number
          nurse_id: string
          status?: string
          wallet_id: string
        }
        Update: {
          amount?: number
          booking_id?: string
          booking_type?: string
          commission_amount?: number
          created_at?: string
          id?: string
          net_amount?: number
          nurse_id?: string
          status?: string
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nurse_wallet_transactions_nurse_id_fkey"
            columns: ["nurse_id"]
            isOneToOne: false
            referencedRelation: "nurses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nurse_wallet_transactions_nurse_id_fkey"
            columns: ["nurse_id"]
            isOneToOne: false
            referencedRelation: "public_nurses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nurse_wallet_transactions_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "nurse_wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      nurse_wallets: {
        Row: {
          created_at: string
          id: string
          is_suspended: boolean
          last_payment_date: string | null
          nurse_id: string
          pending_commission: number
          suspension_reason: string | null
          total_commission_owed: number
          total_commission_paid: number
          total_earnings: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_suspended?: boolean
          last_payment_date?: string | null
          nurse_id: string
          pending_commission?: number
          suspension_reason?: string | null
          total_commission_owed?: number
          total_commission_paid?: number
          total_earnings?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_suspended?: boolean
          last_payment_date?: string | null
          nurse_id?: string
          pending_commission?: number
          suspension_reason?: string | null
          total_commission_owed?: number
          total_commission_paid?: number
          total_earnings?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nurse_wallets_nurse_id_fkey"
            columns: ["nurse_id"]
            isOneToOne: true
            referencedRelation: "nurses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nurse_wallets_nurse_id_fkey"
            columns: ["nurse_id"]
            isOneToOne: true
            referencedRelation: "public_nurses"
            referencedColumns: ["id"]
          },
        ]
      }
      nurses: {
        Row: {
          admin_notes: string | null
          area_of_service: string | null
          available_days: string[] | null
          available_shifts: string[] | null
          background_check_consent: boolean | null
          certificate_urls: string[] | null
          certifications: string[] | null
          city: string | null
          cnic: string | null
          created_at: string
          current_employment: string | null
          date_of_birth: string | null
          degree_certificate_url: string | null
          department_experience: string[] | null
          email: string | null
          emergency_available: boolean | null
          ethics_accepted: boolean | null
          experience_years: number | null
          featured_order: number | null
          fee_negotiable: boolean | null
          firebase_uid: string | null
          full_name: string
          gender: string | null
          home_visit_radius: number | null
          id: string
          institute_name: string | null
          is_active: boolean
          is_featured: boolean | null
          languages_spoken: string[] | null
          leave_days: NonNullable<Json>
          monthly_package_fee: number | null
          per_hour_fee: number | null
          per_visit_fee: number | null
          phone: string | null
          photo_url: string | null
          pnc_card_url: string | null
          pnc_expiry_date: string | null
          pnc_number: string
          previous_workplaces: string[] | null
          qualification: string
          rating: number | null
          review_count: number | null
          reviewed_at: string | null
          reviewed_by: string | null
          services_offered: string[]
          slot_minutes: number
          status: string
          terms_accepted: boolean | null
          updated_at: string
          user_id: string | null
          weekly_availability: NonNullable<Json>
          whatsapp_number: string | null
          year_of_completion: number | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          area_of_service?: string | null
          available_days?: string[] | null
          available_shifts?: string[] | null
          background_check_consent?: boolean | null
          certificate_urls?: string[] | null
          certifications?: string[] | null
          city?: string | null
          cnic?: string | null
          created_at?: string
          current_employment?: string | null
          date_of_birth?: string | null
          degree_certificate_url?: string | null
          department_experience?: string[] | null
          email?: string | null
          emergency_available?: boolean | null
          ethics_accepted?: boolean | null
          experience_years?: number | null
          featured_order?: number | null
          fee_negotiable?: boolean | null
          firebase_uid?: string | null
          full_name: string
          gender?: string | null
          home_visit_radius?: number | null
          id?: string
          institute_name?: string | null
          is_active?: boolean
          is_featured?: boolean | null
          languages_spoken?: string[] | null
          leave_days?: NonNullable<Json>
          monthly_package_fee?: number | null
          per_hour_fee?: number | null
          per_visit_fee?: number | null
          phone?: string | null
          photo_url?: string | null
          pnc_card_url?: string | null
          pnc_expiry_date?: string | null
          pnc_number: string
          previous_workplaces?: string[] | null
          qualification: string
          rating?: number | null
          review_count?: number | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          services_offered?: string[]
          slot_minutes?: number
          status?: string
          terms_accepted?: boolean | null
          updated_at?: string
          user_id?: string | null
          weekly_availability?: NonNullable<Json>
          whatsapp_number?: string | null
          year_of_completion?: number | null
        }
        Update: {
          admin_notes?: string | null
          area_of_service?: string | null
          available_days?: string[] | null
          available_shifts?: string[] | null
          background_check_consent?: boolean | null
          certificate_urls?: string[] | null
          certifications?: string[] | null
          city?: string | null
          cnic?: string | null
          created_at?: string
          current_employment?: string | null
          date_of_birth?: string | null
          degree_certificate_url?: string | null
          department_experience?: string[] | null
          email?: string | null
          emergency_available?: boolean | null
          ethics_accepted?: boolean | null
          experience_years?: number | null
          featured_order?: number | null
          fee_negotiable?: boolean | null
          firebase_uid?: string | null
          full_name?: string
          gender?: string | null
          home_visit_radius?: number | null
          id?: string
          institute_name?: string | null
          is_active?: boolean
          is_featured?: boolean | null
          languages_spoken?: string[] | null
          leave_days?: NonNullable<Json>
          monthly_package_fee?: number | null
          per_hour_fee?: number | null
          per_visit_fee?: number | null
          phone?: string | null
          photo_url?: string | null
          pnc_card_url?: string | null
          pnc_expiry_date?: string | null
          pnc_number?: string
          previous_workplaces?: string[] | null
          qualification?: string
          rating?: number | null
          review_count?: number | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          services_offered?: string[]
          slot_minutes?: number
          status?: string
          terms_accepted?: boolean | null
          updated_at?: string
          user_id?: string | null
          weekly_availability?: NonNullable<Json>
          whatsapp_number?: string | null
          year_of_completion?: number | null
        }
        Relationships: []
      }
      orders: {
        Row: {
          availed_at: string | null
          created_at: string
          discount_percentage: number | null
          discounted_total: number
          id: string
          is_availed: boolean | null
          lab_id: string | null
          notes: string | null
          original_total: number
          pdf_url: string | null
          prescription_id: string | null
          qr_code_url: string | null
          status: Database["public"]["Enums"]["order_status"]
          tests: NonNullable<Json>
          unique_id: string
          updated_at: string
          user_id: string
          validity_date: string
        }
        ComputedFields: never
        Insert: {
          availed_at?: string | null
          created_at?: string
          discount_percentage?: number | null
          discounted_total: number
          id?: string
          is_availed?: boolean | null
          lab_id?: string | null
          notes?: string | null
          original_total: number
          pdf_url?: string | null
          prescription_id?: string | null
          qr_code_url?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          tests?: NonNullable<Json>
          unique_id: string
          updated_at?: string
          user_id: string
          validity_date: string
        }
        Update: {
          availed_at?: string | null
          created_at?: string
          discount_percentage?: number | null
          discounted_total?: number
          id?: string
          is_availed?: boolean | null
          lab_id?: string | null
          notes?: string | null
          original_total?: number
          pdf_url?: string | null
          prescription_id?: string | null
          qr_code_url?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          tests?: NonNullable<Json>
          unique_id?: string
          updated_at?: string
          user_id?: string
          validity_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_lab_id_fkey"
            columns: ["lab_id"]
            isOneToOne: false
            referencedRelation: "labs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_prescription_id_fkey"
            columns: ["prescription_id"]
            isOneToOne: false
            referencedRelation: "prescriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      package_tests: {
        Row: {
          created_at: string
          id: string
          package_id: string
          test_id: string
          test_price: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          package_id: string
          test_id: string
          test_price?: number
        }
        Update: {
          created_at?: string
          id?: string
          package_id?: string
          test_id?: string
          test_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "package_tests_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "health_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "package_tests_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "tests"
            referencedColumns: ["id"]
          },
        ]
      }
      page_layout_settings: {
        Row: {
          button_width: number | null
          card_border_radius: number | null
          card_min_height: number | null
          card_padding: number | null
          card_shadow: string | null
          columns_desktop: number | null
          columns_mobile: number | null
          columns_tablet: number | null
          created_at: string
          description_lines: number | null
          id: string
          items_gap: number | null
          layout_type: string | null
          logo_border_radius: number | null
          logo_size: number | null
          page_key: string
          page_title: string
          primary_button_text: string | null
          secondary_button_text: string | null
          show_branch_count: boolean | null
          show_description: boolean | null
          show_logo_border: boolean | null
          show_rating: boolean | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          button_width?: number | null
          card_border_radius?: number | null
          card_min_height?: number | null
          card_padding?: number | null
          card_shadow?: string | null
          columns_desktop?: number | null
          columns_mobile?: number | null
          columns_tablet?: number | null
          created_at?: string
          description_lines?: number | null
          id?: string
          items_gap?: number | null
          layout_type?: string | null
          logo_border_radius?: number | null
          logo_size?: number | null
          page_key: string
          page_title: string
          primary_button_text?: string | null
          secondary_button_text?: string | null
          show_branch_count?: boolean | null
          show_description?: boolean | null
          show_logo_border?: boolean | null
          show_rating?: boolean | null
          updated_at?: string
        }
        Update: {
          button_width?: number | null
          card_border_radius?: number | null
          card_min_height?: number | null
          card_padding?: number | null
          card_shadow?: string | null
          columns_desktop?: number | null
          columns_mobile?: number | null
          columns_tablet?: number | null
          created_at?: string
          description_lines?: number | null
          id?: string
          items_gap?: number | null
          layout_type?: string | null
          logo_border_radius?: number | null
          logo_size?: number | null
          page_key?: string
          page_title?: string
          primary_button_text?: string | null
          secondary_button_text?: string | null
          show_branch_count?: boolean | null
          show_description?: boolean | null
          show_logo_border?: boolean | null
          show_rating?: boolean | null
          updated_at?: string
        }
        Relationships: []
      }
      partners: {
        Row: {
          company_name: string
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          description: string | null
          display_order: number | null
          id: string
          is_approved: boolean | null
          logo_url: string | null
          partner_type: string | null
          updated_at: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          company_name: string
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          description?: string | null
          display_order?: number | null
          id?: string
          is_approved?: boolean | null
          logo_url?: string | null
          partner_type?: string | null
          updated_at?: string
          website_url?: string | null
        }
        Update: {
          company_name?: string
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          description?: string | null
          display_order?: number | null
          id?: string
          is_approved?: boolean | null
          logo_url?: string | null
          partner_type?: string | null
          updated_at?: string
          website_url?: string | null
        }
        Relationships: []
      }
      prescriptions: {
        Row: {
          admin_notes: string | null
          approved_tests: Json | null
          created_at: string
          id: string
          image_url: string
          lab_id: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["prescription_status"]
          unique_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          approved_tests?: Json | null
          created_at?: string
          id?: string
          image_url: string
          lab_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["prescription_status"]
          unique_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          approved_tests?: Json | null
          created_at?: string
          id?: string
          image_url?: string
          lab_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["prescription_status"]
          unique_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prescriptions_lab_id_fkey"
            columns: ["lab_id"]
            isOneToOne: false
            referencedRelation: "labs"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          age: number | null
          avatar_url: string | null
          city: string | null
          created_at: string
          full_name: string | null
          gender: string | null
          id: string
          medical_history: string | null
          phone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          age?: number | null
          avatar_url?: string | null
          city?: string | null
          created_at?: string
          full_name?: string | null
          gender?: string | null
          id?: string
          medical_history?: string | null
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          age?: number | null
          avatar_url?: string | null
          city?: string | null
          created_at?: string
          full_name?: string | null
          gender?: string | null
          id?: string
          medical_history?: string | null
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      provinces: {
        Row: {
          created_at: string
          display_order: number | null
          id: string
          is_active: boolean | null
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number | null
          id?: string
          is_active?: boolean | null
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_order?: number | null
          id?: string
          is_active?: boolean | null
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      quick_access_services: {
        Row: {
          bg_color: string | null
          created_at: string
          display_order: number | null
          icon_color: string | null
          icon_name: string
          icon_size: number | null
          id: string
          is_active: boolean | null
          link: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bg_color?: string | null
          created_at?: string
          display_order?: number | null
          icon_color?: string | null
          icon_name?: string
          icon_size?: number | null
          id?: string
          is_active?: boolean | null
          link: string
          title: string
          updated_at?: string
        }
        Update: {
          bg_color?: string | null
          created_at?: string
          display_order?: number | null
          icon_color?: string | null
          icon_name?: string
          icon_size?: number | null
          id?: string
          is_active?: boolean | null
          link?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      review_replies: {
        Row: {
          comment: string
          created_at: string
          id: string
          review_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment: string
          created_at?: string
          id?: string
          review_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          comment?: string
          created_at?: string
          id?: string
          review_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_replies_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          admin_notes: string | null
          comment: string | null
          created_at: string
          entity_id: string | null
          entity_type: Database["public"]["Enums"]["review_entity_type"]
          id: string
          rating: number
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["review_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          comment?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: Database["public"]["Enums"]["review_entity_type"]
          id?: string
          rating: number
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["review_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          comment?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: Database["public"]["Enums"]["review_entity_type"]
          id?: string
          rating?: number
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["review_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      service_cards: {
        Row: {
          bg_color: string | null
          card_height: number | null
          card_size: string | null
          col_span: number | null
          created_at: string
          display_order: number | null
          icon_name: string | null
          id: string
          image_url: string | null
          is_active: boolean | null
          link: string
          row_span: number | null
          subtitle: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bg_color?: string | null
          card_height?: number | null
          card_size?: string | null
          col_span?: number | null
          created_at?: string
          display_order?: number | null
          icon_name?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          link: string
          row_span?: number | null
          subtitle?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          bg_color?: string | null
          card_height?: number | null
          card_size?: string | null
          col_span?: number | null
          created_at?: string
          display_order?: number | null
          icon_name?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          link?: string
          row_span?: number | null
          subtitle?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      surgeries: {
        Row: {
          created_at: string
          description: string | null
          discount_percentage: number | null
          display_order: number | null
          doctor_discount_percentage: number | null
          hospital_discount_percentage: number | null
          id: string
          image_position_x: number | null
          image_position_y: number | null
          image_url: string | null
          is_active: boolean | null
          name: string
          price_range: string | null
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          discount_percentage?: number | null
          display_order?: number | null
          doctor_discount_percentage?: number | null
          hospital_discount_percentage?: number | null
          id?: string
          image_position_x?: number | null
          image_position_y?: number | null
          image_url?: string | null
          is_active?: boolean | null
          name: string
          price_range?: string | null
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          discount_percentage?: number | null
          display_order?: number | null
          doctor_discount_percentage?: number | null
          hospital_discount_percentage?: number | null
          id?: string
          image_position_x?: number | null
          image_position_y?: number | null
          image_url?: string | null
          is_active?: boolean | null
          name?: string
          price_range?: string | null
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      surgery_inquiries: {
        Row: {
          admin_notes: string | null
          city: string | null
          created_at: string
          id: string
          name: string
          phone: string
          question: string | null
          status: string
          surgery_id: string | null
          surgery_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          city?: string | null
          created_at?: string
          id?: string
          name: string
          phone: string
          question?: string | null
          status?: string
          surgery_id?: string | null
          surgery_name: string
          updated_at?: string
        }
        Update: {
          admin_notes?: string | null
          city?: string | null
          created_at?: string
          id?: string
          name?: string
          phone?: string
          question?: string | null
          status?: string
          surgery_id?: string | null
          surgery_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "surgery_inquiries_surgery_id_fkey"
            columns: ["surgery_id"]
            isOneToOne: false
            referencedRelation: "surgeries"
            referencedColumns: ["id"]
          },
        ]
      }
      tests: {
        Row: {
          category: string | null
          created_at: string
          description: string | null
          id: string
          is_active: boolean | null
          name: string
          sample_type: string | null
          slug: string
          turnaround_time: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          sample_type?: string | null
          slug: string
          turnaround_time?: string | null
          updated_at?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          sample_type?: string | null
          slug?: string
          turnaround_time?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      user_notifications: {
        Row: {
          created_at: string
          icon: string | null
          id: string
          is_read: boolean
          message: string
          navigate_to: string | null
          reference_id: string | null
          reference_type: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          icon?: string | null
          id?: string
          is_read?: boolean
          message: string
          navigate_to?: string | null
          reference_id?: string | null
          reference_type?: string | null
          title: string
          type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          icon?: string | null
          id?: string
          is_read?: boolean
          message?: string
          navigate_to?: string | null
          reference_id?: string | null
          reference_type?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      user_presence: {
        Row: {
          id: string
          is_online: boolean
          last_seen: string
          typing_in_room: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          is_online?: boolean
          last_seen?: string
          typing_in_room?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          id?: string
          is_online?: boolean
          last_seen?: string
          typing_in_room?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_presence_typing_in_room_fkey"
            columns: ["typing_in_room"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
        ]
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
          role?: Database["public"]["Enums"]["app_role"]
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
      wallet_settings: {
        Row: {
          created_at: string
          credits_expiry_months: number | null
          credits_per_booking: number
          credits_to_pkr_ratio: number
          id: string
          is_enabled: boolean
          minimum_redemption_credits: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credits_expiry_months?: number | null
          credits_per_booking?: number
          credits_to_pkr_ratio?: number
          id?: string
          is_enabled?: boolean
          minimum_redemption_credits?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          credits_expiry_months?: number | null
          credits_per_booking?: number
          credits_to_pkr_ratio?: number
          id?: string
          is_enabled?: boolean
          minimum_redemption_credits?: number
          updated_at?: string
        }
        Relationships: []
      }
      wallet_transactions: {
        Row: {
          created_at: string
          credits: number
          description: string | null
          id: string
          reference_id: string | null
          service_type: string
          type: Database["public"]["Enums"]["wallet_transaction_type"]
          user_id: string
          wallet_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credits: number
          description?: string | null
          id?: string
          reference_id?: string | null
          service_type: string
          type: Database["public"]["Enums"]["wallet_transaction_type"]
          user_id: string
          wallet_id: string
        }
        Update: {
          created_at?: string
          credits?: number
          description?: string | null
          id?: string
          reference_id?: string | null
          service_type?: string
          type?: Database["public"]["Enums"]["wallet_transaction_type"]
          user_id?: string
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_transactions_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      wallets: {
        Row: {
          created_at: string
          id: string
          total_credits: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          total_credits?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          total_credits?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      public_nurses: {
        Row: {
          available_days: string[] | null
          available_shifts: string[] | null
          certifications: string[] | null
          city: string | null
          created_at: string | null
          emergency_available: boolean | null
          experience_years: number | null
          featured_order: number | null
          fee_negotiable: boolean | null
          firebase_uid: string | null
          full_name: string | null
          gender: string | null
          home_visit_radius: number | null
          id: string | null
          institute_name: string | null
          is_active: boolean | null
          is_featured: boolean | null
          languages_spoken: string[] | null
          leave_days: Json | null
          monthly_package_fee: number | null
          per_hour_fee: number | null
          per_visit_fee: number | null
          photo_url: string | null
          qualification: string | null
          rating: number | null
          review_count: number | null
          services_offered: string[] | null
          slot_minutes: number | null
          status: string | null
          user_id: string | null
          weekly_availability: Json | null
        }
        ComputedFields: never
        Insert: {
          available_days?: string[] | null
          available_shifts?: string[] | null
          certifications?: string[] | null
          city?: string | null
          created_at?: string | null
          emergency_available?: boolean | null
          experience_years?: number | null
          featured_order?: number | null
          fee_negotiable?: boolean | null
          firebase_uid?: string | null
          full_name?: string | null
          gender?: string | null
          home_visit_radius?: number | null
          id?: string | null
          institute_name?: string | null
          is_active?: boolean | null
          is_featured?: boolean | null
          languages_spoken?: string[] | null
          leave_days?: Json | null
          monthly_package_fee?: number | null
          per_hour_fee?: number | null
          per_visit_fee?: number | null
          photo_url?: string | null
          qualification?: string | null
          rating?: number | null
          review_count?: number | null
          services_offered?: string[] | null
          slot_minutes?: number | null
          status?: string | null
          user_id?: string | null
          weekly_availability?: Json | null
        }
        Update: {
          available_days?: string[] | null
          available_shifts?: string[] | null
          certifications?: string[] | null
          city?: string | null
          created_at?: string | null
          emergency_available?: boolean | null
          experience_years?: number | null
          featured_order?: number | null
          fee_negotiable?: boolean | null
          firebase_uid?: string | null
          full_name?: string | null
          gender?: string | null
          home_visit_radius?: number | null
          id?: string | null
          institute_name?: string | null
          is_active?: boolean | null
          is_featured?: boolean | null
          languages_spoken?: string[] | null
          leave_days?: Json | null
          monthly_package_fee?: number | null
          per_hour_fee?: number | null
          per_visit_fee?: number | null
          photo_url?: string | null
          qualification?: string | null
          rating?: number | null
          review_count?: number | null
          services_offered?: string[] | null
          slot_minutes?: number | null
          status?: string | null
          user_id?: string | null
          weekly_availability?: Json | null
        }
        Relationships: []
      }
      public_profiles: {
        Row: {
          avatar_url: string | null
          full_name: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          full_name?: string | null
          user_id?: string | null
        }
        Update: {
          avatar_url?: string | null
          full_name?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      add_nurse_earnings: {
        Args: {
          p_amount: number
          p_booking_id: string
          p_booking_type: string
          p_nurse_id: string
        }
        Returns: undefined
      }
      add_nurse_earnings_verified: {
        Args: {
          p_booking_id: string
          p_booking_type: string
          p_nurse_id: string
          p_patient_id?: string
        }
        Returns: undefined
      }
      add_nurse_visit_earnings: {
        Args: {
          p_amount?: number
          p_booking_id: string
          p_booking_type: string
          p_nurse_id: string
          p_patient_id?: string
        }
        Returns: undefined
      }
      add_wallet_credits: {
        Args: {
          p_credits: number
          p_description?: string
          p_reference_id?: string
          p_service_type: string
          p_user_id: string
        }
        Returns: undefined
      }
      check_nurse_payment_status: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      deduct_wallet_credits: {
        Args: {
          p_credits: number
          p_description?: string
          p_reference_id?: string
          p_service_type: string
          p_user_id: string
        }
        Returns: boolean
      }
      generate_booking_unique_id: {
        Args: { booking_type: string }
        Returns: string
      }
      get_next_order_sequence: { Args: { prefix: string }; Returns: number }
      get_nurse_booked_times: {
        Args: { p_date: string; p_nurse_id: string }
        Returns: {
          preferred_time: string
        }[]
      }
      get_user_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_download_count: {
        Args: { version_id: string }
        Returns: undefined
      }
      increment_video_view: { Args: { video_uuid: string }; Returns: undefined }
      is_privileged_writer: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      mark_messages_delivered: {
        Args: { p_room_id: string; p_user_id: string }
        Returns: undefined
      }
      mark_messages_read: {
        Args: { p_room_id: string; p_user_id: string }
        Returns: undefined
      }
      marketing_campaign_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          banner_clicks: number
          bounced: number
          campaign_id: string
          cancelled: number
          clicked: number
          clicks: number
          delivered: number
          failed: number
          opened: number
          pending: number
          recipients: number
          sent: number
          unsubscribed: number
        }[]
      }
      marketing_track: {
        Args: { p_kind: string; p_token: string }
        Returns: string
      }
      my_related_nurse_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      update_chat_room_activation: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "patient"
        | "lab"
        | "moderator"
        | "lab_admin"
        | "pharmacy"
      appointment_status:
        | "pending"
        | "confirmed"
        | "cancelled"
        | "completed"
        | "no_show"
      call_status:
        | "initiated"
        | "ringing"
        | "connected"
        | "ended"
        | "missed"
        | "rejected"
      call_type: "video" | "audio"
      chat_message_type:
        | "text"
        | "image"
        | "voice"
        | "call_started"
        | "call_ended"
      consultation_type: "physical" | "online"
      emergency_request_status:
        | "live"
        | "accepted"
        | "in_progress"
        | "completed"
        | "cancelled"
      emergency_urgency: "critical" | "within_1_hour" | "scheduled"
      message_delivery_status: "sent" | "delivered" | "read"
      nurse_offer_status:
        | "pending"
        | "accepted"
        | "rejected"
        | "expired"
        | "countered"
      order_status: "pending" | "confirmed" | "completed" | "cancelled"
      prescription_status: "pending_review" | "approved" | "rejected"
      review_entity_type:
        | "doctor"
        | "lab"
        | "hospital"
        | "nurse"
        | "pharmacy"
        | "platform"
        | "app"
      review_status: "pending" | "approved" | "rejected"
      wallet_transaction_type: "credit" | "debit"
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
      app_role: [
        "admin",
        "patient",
        "lab",
        "moderator",
        "lab_admin",
        "pharmacy",
      ],
      appointment_status: [
        "pending",
        "confirmed",
        "cancelled",
        "completed",
        "no_show",
      ],
      call_status: [
        "initiated",
        "ringing",
        "connected",
        "ended",
        "missed",
        "rejected",
      ],
      call_type: ["video", "audio"],
      chat_message_type: [
        "text",
        "image",
        "voice",
        "call_started",
        "call_ended",
      ],
      consultation_type: ["physical", "online"],
      emergency_request_status: [
        "live",
        "accepted",
        "in_progress",
        "completed",
        "cancelled",
      ],
      emergency_urgency: ["critical", "within_1_hour", "scheduled"],
      message_delivery_status: ["sent", "delivered", "read"],
      nurse_offer_status: [
        "pending",
        "accepted",
        "rejected",
        "expired",
        "countered",
      ],
      order_status: ["pending", "confirmed", "completed", "cancelled"],
      prescription_status: ["pending_review", "approved", "rejected"],
      review_entity_type: [
        "doctor",
        "lab",
        "hospital",
        "nurse",
        "pharmacy",
        "platform",
        "app",
      ],
      review_status: ["pending", "approved", "rejected"],
      wallet_transaction_type: ["credit", "debit"],
    },
  },
} as const
