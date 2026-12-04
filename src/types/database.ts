
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "achievements": {
                  Row: {
                    "category": string,"created_at": string,"description": string,"icon": string,"id": string,"metric": string,"name": string,"slug": string,"sort_order": number,"threshold": number,"tier": number,"translations": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"created_at"?: string,"description": string,"icon"?: string,"id"?: string,"metric": string,"name": string,"slug": string,"sort_order"?: number,"threshold": number,"tier"?: number,"translations"?: NonNullable<Json>
                  }
                  Update: {
                    "category"?: string,"created_at"?: string,"description"?: string,"icon"?: string,"id"?: string,"metric"?: string,"name"?: string,"slug"?: string,"sort_order"?: number,"threshold"?: number,"tier"?: number,"translations"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"blocks": {
                  Row: {
                    "blocked_id": string,"blocker_id": string,"created_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked_id": string,"blocker_id": string,"created_at"?: string
                  }
                  Update: {
                    "blocked_id"?: string,"blocker_id"?: string,"created_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "blocks_blocked_id_fkey"
      columns: ["blocked_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "blocks_blocker_id_fkey"
      columns: ["blocker_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"body_measurement_photos": {
                  Row: {
                    "created_at": string,"id": string,"measurement_id": string,"object_path": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"measurement_id": string,"object_path": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"measurement_id"?: string,"object_path"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "body_measurement_photos_measurement_id_fkey"
      columns: ["measurement_id"]
isOneToOne: false
      referencedRelation: "body_measurements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "body_measurement_photos_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"body_measurements": {
                  Row: {
                    "arm_cm": number | null,"body_fat_pct": number | null,"bodyweight_kg": number | null,"calf_cm": number | null,"chest_cm": number | null,"created_at": string,"hips_cm": number | null,"id": string,"measured_on": string,"neck_cm": number | null,"notes": string | null,"shoulders_cm": number | null,"thigh_cm": number | null,"updated_at": string,"user_id": string,"waist_cm": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "arm_cm"?: number | null,"body_fat_pct"?: number | null,"bodyweight_kg"?: number | null,"calf_cm"?: number | null,"chest_cm"?: number | null,"created_at"?: string,"hips_cm"?: number | null,"id"?: string,"measured_on": string,"neck_cm"?: number | null,"notes"?: string | null,"shoulders_cm"?: number | null,"thigh_cm"?: number | null,"updated_at"?: string,"user_id": string,"waist_cm"?: number | null
                  }
                  Update: {
                    "arm_cm"?: number | null,"body_fat_pct"?: number | null,"bodyweight_kg"?: number | null,"calf_cm"?: number | null,"chest_cm"?: number | null,"created_at"?: string,"hips_cm"?: number | null,"id"?: string,"measured_on"?: string,"neck_cm"?: number | null,"notes"?: string | null,"shoulders_cm"?: number | null,"thigh_cm"?: number | null,"updated_at"?: string,"user_id"?: string,"waist_cm"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "body_measurements_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"challenge_participants": {
                  Row: {
                    "challenge_id": string,"completed_at": string | null,"created_at": string,"invited_by": string | null,"joined_at": string | null,"progress": number,"status": Database["public"]['Enums']["participant_status"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_id": string,"completed_at"?: string | null,"created_at"?: string,"invited_by"?: string | null,"joined_at"?: string | null,"progress"?: number,"status"?: Database["public"]['Enums']["participant_status"],"user_id": string
                  }
                  Update: {
                    "challenge_id"?: string,"completed_at"?: string | null,"created_at"?: string,"invited_by"?: string | null,"joined_at"?: string | null,"progress"?: number,"status"?: Database["public"]['Enums']["participant_status"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_participants_challenge_id_fkey"
      columns: ["challenge_id"]
isOneToOne: false
      referencedRelation: "challenges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "challenge_participants_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "challenge_participants_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"challenges": {
                  Row: {
                    "achievement_id": string | null,"created_at": string,"creator_id": string | null,"description": string | null,"ends_at": string,"exercise_id": string | null,"id": string,"metric": Database["public"]['Enums']["challenge_metric"],"participant_count": number,"scope": Database["public"]['Enums']["challenge_scope"],"slug": string | null,"start_notified_at": string | null,"starts_at": string,"target_value": number,"title": string,"translations": NonNullable<Json>,"weekly_target": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "achievement_id"?: string | null,"created_at"?: string,"creator_id"?: string | null,"description"?: string | null,"ends_at": string,"exercise_id"?: string | null,"id"?: string,"metric": Database["public"]['Enums']["challenge_metric"],"participant_count"?: number,"scope"?: Database["public"]['Enums']["challenge_scope"],"slug"?: string | null,"start_notified_at"?: string | null,"starts_at": string,"target_value": number,"title": string,"translations"?: NonNullable<Json>,"weekly_target"?: number | null
                  }
                  Update: {
                    "achievement_id"?: string | null,"created_at"?: string,"creator_id"?: string | null,"description"?: string | null,"ends_at"?: string,"exercise_id"?: string | null,"id"?: string,"metric"?: Database["public"]['Enums']["challenge_metric"],"participant_count"?: number,"scope"?: Database["public"]['Enums']["challenge_scope"],"slug"?: string | null,"start_notified_at"?: string | null,"starts_at"?: string,"target_value"?: number,"title"?: string,"translations"?: NonNullable<Json>,"weekly_target"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenges_achievement_id_fkey"
      columns: ["achievement_id"]
isOneToOne: false
      referencedRelation: "achievements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "challenges_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "challenges_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    }
                  ]
                },"coach_certifications": {
                  Row: {
                    "coach_id": string,"created_at": string,"id": string,"issuer": string | null,"name": string,"verification_status": Database["public"]['Enums']["verification_status"],"verified_at": string | null,"year": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "coach_id": string,"created_at"?: string,"id"?: string,"issuer"?: string | null,"name": string,"verification_status"?: Database["public"]['Enums']["verification_status"],"verified_at"?: string | null,"year"?: number | null
                  }
                  Update: {
                    "coach_id"?: string,"created_at"?: string,"id"?: string,"issuer"?: string | null,"name"?: string,"verification_status"?: Database["public"]['Enums']["verification_status"],"verified_at"?: string | null,"year"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "coach_certifications_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "coach_profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"coach_profiles": {
                  Row: {
                    "accepting_students": boolean,"bio": string | null,"created_at": string,"experience_years": number | null,"headline": string | null,"professional_name": string | null,"specialties": (string)[],"student_count": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepting_students"?: boolean,"bio"?: string | null,"created_at"?: string,"experience_years"?: number | null,"headline"?: string | null,"professional_name"?: string | null,"specialties"?: (string)[],"student_count"?: number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "accepting_students"?: boolean,"bio"?: string | null,"created_at"?: string,"experience_years"?: number | null,"headline"?: string | null,"professional_name"?: string | null,"specialties"?: (string)[],"student_count"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coach_profiles_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"coaching_relationships": {
                  Row: {
                    "coach_id": string,"created_at": string,"ended_at": string | null,"id": string,"initiated_by": string,"message": string | null,"responded_at": string | null,"share_body_metrics": boolean,"share_records": boolean,"share_workouts": boolean,"status": Database["public"]['Enums']["coaching_status"],"student_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "coach_id": string,"created_at"?: string,"ended_at"?: string | null,"id"?: string,"initiated_by": string,"message"?: string | null,"responded_at"?: string | null,"share_body_metrics"?: boolean,"share_records"?: boolean,"share_workouts"?: boolean,"status"?: Database["public"]['Enums']["coaching_status"],"student_id": string,"updated_at"?: string
                  }
                  Update: {
                    "coach_id"?: string,"created_at"?: string,"ended_at"?: string | null,"id"?: string,"initiated_by"?: string,"message"?: string | null,"responded_at"?: string | null,"share_body_metrics"?: boolean,"share_records"?: boolean,"share_workouts"?: boolean,"status"?: Database["public"]['Enums']["coaching_status"],"student_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coaching_relationships_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coaching_relationships_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"comments": {
                  Row: {
                    "author_id": string,"body": string,"created_at": string,"edited_at": string | null,"id": string,"moderation_status": Database["public"]['Enums']["moderation_status"],"parent_id": string | null,"post_id": string,"reply_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"body": string,"created_at"?: string,"edited_at"?: string | null,"id"?: string,"moderation_status"?: Database["public"]['Enums']["moderation_status"],"parent_id"?: string | null,"post_id": string,"reply_count"?: number
                  }
                  Update: {
                    "author_id"?: string,"body"?: string,"created_at"?: string,"edited_at"?: string | null,"id"?: string,"moderation_status"?: Database["public"]['Enums']["moderation_status"],"parent_id"?: string | null,"post_id"?: string,"reply_count"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "comments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "comments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "posts"
      referencedColumns: ["id"]
    }
                  ]
                },"conversation_reads": {
                  Row: {
                    "conversation_id": string,"last_read_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "conversation_id": string,"last_read_at"?: string,"user_id": string
                  }
                  Update: {
                    "conversation_id"?: string,"last_read_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversation_reads_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversation_reads_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"conversations": {
                  Row: {
                    "created_at": string,"id": string,"last_message_at": string | null,"last_message_preview": string | null,"last_sender_id": string | null,"user_a": string,"user_b": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"last_message_at"?: string | null,"last_message_preview"?: string | null,"last_sender_id"?: string | null,"user_a": string,"user_b": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"last_message_at"?: string | null,"last_message_preview"?: string | null,"last_sender_id"?: string | null,"user_a"?: string,"user_b"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversations_last_sender_id_fkey"
      columns: ["last_sender_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_user_a_fkey"
      columns: ["user_a"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_user_b_fkey"
      columns: ["user_b"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"exercises": {
                  Row: {
                    "created_at": string,"description": string | null,"discipline": string | null,"equipment": Database["public"]['Enums']["equipment_type"],"id": string,"instructions": (string)[],"is_archived": boolean,"mechanics": string | null,"media_path": string | null,"name": string,"owner_id": string | null,"primary_muscle": Database["public"]['Enums']["muscle_group"],"secondary_muscles": (Database["public"]['Enums']["muscle_group"])[],"slug": string | null,"tracking_type": Database["public"]['Enums']["tracking_type"],"translations": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"discipline"?: string | null,"equipment": Database["public"]['Enums']["equipment_type"],"id"?: string,"instructions"?: (string)[],"is_archived"?: boolean,"mechanics"?: string | null,"media_path"?: string | null,"name": string,"owner_id"?: string | null,"primary_muscle": Database["public"]['Enums']["muscle_group"],"secondary_muscles"?: (Database["public"]['Enums']["muscle_group"])[],"slug"?: string | null,"tracking_type"?: Database["public"]['Enums']["tracking_type"],"translations"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"discipline"?: string | null,"equipment"?: Database["public"]['Enums']["equipment_type"],"id"?: string,"instructions"?: (string)[],"is_archived"?: boolean,"mechanics"?: string | null,"media_path"?: string | null,"name"?: string,"owner_id"?: string | null,"primary_muscle"?: Database["public"]['Enums']["muscle_group"],"secondary_muscles"?: (Database["public"]['Enums']["muscle_group"])[],"slug"?: string | null,"tracking_type"?: Database["public"]['Enums']["tracking_type"],"translations"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exercises_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"follows": {
                  Row: {
                    "accepted_at": string | null,"created_at": string,"follower_id": string,"following_id": string,"status": Database["public"]['Enums']["follow_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"created_at"?: string,"follower_id": string,"following_id": string,"status"?: Database["public"]['Enums']["follow_status"]
                  }
                  Update: {
                    "accepted_at"?: string | null,"created_at"?: string,"follower_id"?: string,"following_id"?: string,"status"?: Database["public"]['Enums']["follow_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "follows_follower_id_fkey"
      columns: ["follower_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "follows_following_id_fkey"
      columns: ["following_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"likes": {
                  Row: {
                    "created_at": string,"post_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"post_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"post_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "likes_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "posts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "likes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"media_assets": {
                  Row: {
                    "bucket": string,"created_at": string,"duration_ms": number | null,"height": number | null,"id": string,"kind": Database["public"]['Enums']["media_kind"],"mime_type": string,"object_path": string,"owner_id": string,"provider": string,"size_bytes": number | null,"status": Database["public"]['Enums']["media_status"],"thumbnail_path": string | null,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bucket": string,"created_at"?: string,"duration_ms"?: number | null,"height"?: number | null,"id"?: string,"kind": Database["public"]['Enums']["media_kind"],"mime_type": string,"object_path": string,"owner_id": string,"provider"?: string,"size_bytes"?: number | null,"status"?: Database["public"]['Enums']["media_status"],"thumbnail_path"?: string | null,"width"?: number | null
                  }
                  Update: {
                    "bucket"?: string,"created_at"?: string,"duration_ms"?: number | null,"height"?: number | null,"id"?: string,"kind"?: Database["public"]['Enums']["media_kind"],"mime_type"?: string,"object_path"?: string,"owner_id"?: string,"provider"?: string,"size_bytes"?: number | null,"status"?: Database["public"]['Enums']["media_status"],"thumbnail_path"?: string | null,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "media_assets_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "body": string | null,"conversation_id": string,"created_at": string,"duration_ms": number | null,"id": string,"kind": string,"media_path": string | null,"sender_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"conversation_id": string,"created_at"?: string,"duration_ms"?: number | null,"id"?: string,"kind"?: string,"media_path"?: string | null,"sender_id": string
                  }
                  Update: {
                    "body"?: string | null,"conversation_id"?: string,"created_at"?: string,"duration_ms"?: number | null,"id"?: string,"kind"?: string,"media_path"?: string | null,"sender_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_sender_id_fkey"
      columns: ["sender_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"data": NonNullable<Json>,"entity_id": string | null,"entity_type": string | null,"id": string,"pushed_at": string | null,"read_at": string | null,"recipient_id": string,"type": Database["public"]['Enums']["notification_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"entity_id"?: string | null,"entity_type"?: string | null,"id"?: string,"pushed_at"?: string | null,"read_at"?: string | null,"recipient_id": string,"type": Database["public"]['Enums']["notification_type"]
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"entity_id"?: string | null,"entity_type"?: string | null,"id"?: string,"pushed_at"?: string | null,"read_at"?: string | null,"recipient_id"?: string,"type"?: Database["public"]['Enums']["notification_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_recipient_id_fkey"
      columns: ["recipient_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"personal_records": {
                  Row: {
                    "achieved_at": string,"duration_seconds": number | null,"exercise_id": string,"id": string,"is_current": boolean,"previous_value": number | null,"record_type": Database["public"]['Enums']["record_type"],"reps": number | null,"set_id": string,"user_id": string,"value": number,"weight_kg": number | null,"workout_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "achieved_at": string,"duration_seconds"?: number | null,"exercise_id": string,"id"?: string,"is_current"?: boolean,"previous_value"?: number | null,"record_type": Database["public"]['Enums']["record_type"],"reps"?: number | null,"set_id": string,"user_id": string,"value": number,"weight_kg"?: number | null,"workout_id": string
                  }
                  Update: {
                    "achieved_at"?: string,"duration_seconds"?: number | null,"exercise_id"?: string,"id"?: string,"is_current"?: boolean,"previous_value"?: number | null,"record_type"?: Database["public"]['Enums']["record_type"],"reps"?: number | null,"set_id"?: string,"user_id"?: string,"value"?: number,"weight_kg"?: number | null,"workout_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "personal_records_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "personal_records_set_id_fkey"
      columns: ["set_id"]
isOneToOne: false
      referencedRelation: "workout_sets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "personal_records_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "personal_records_workout_id_fkey"
      columns: ["workout_id"]
isOneToOne: false
      referencedRelation: "workouts"
      referencedColumns: ["id"]
    }
                  ]
                },"post_media": {
                  Row: {
                    "media_id": string,"position": number,"post_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "media_id": string,"position": number,"post_id": string
                  }
                  Update: {
                    "media_id"?: string,"position"?: number,"post_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "post_media_media_id_fkey"
      columns: ["media_id"]
isOneToOne: true
      referencedRelation: "media_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "post_media_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "posts"
      referencedColumns: ["id"]
    }
                  ]
                },"posts": {
                  Row: {
                    "author_id": string,"body": string | null,"challenge_id": string | null,"comment_count": number,"created_at": string,"edited_at": string | null,"id": string,"like_count": number,"metadata": NonNullable<Json>,"moderation_status": Database["public"]['Enums']["moderation_status"],"search_vector": unknown,"type": Database["public"]['Enums']["post_type"],"updated_at": string,"visibility": Database["public"]['Enums']["visibility"],"workout_id": string | null,"liked_by_me": boolean | null,"saved_by_me": boolean | null
                  }
                  ComputedFields: "liked_by_me" | "saved_by_me"
                  Insert: {
                    "author_id": string,"body"?: string | null,"challenge_id"?: string | null,"comment_count"?: number,"created_at"?: string,"edited_at"?: string | null,"id"?: string,"like_count"?: number,"metadata"?: NonNullable<Json>,"moderation_status"?: Database["public"]['Enums']["moderation_status"],"search_vector"?: never,"type": Database["public"]['Enums']["post_type"],"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"],"workout_id"?: string | null
                  }
                  Update: {
                    "author_id"?: string,"body"?: string | null,"challenge_id"?: string | null,"comment_count"?: number,"created_at"?: string,"edited_at"?: string | null,"id"?: string,"like_count"?: number,"metadata"?: NonNullable<Json>,"moderation_status"?: Database["public"]['Enums']["moderation_status"],"search_vector"?: never,"type"?: Database["public"]['Enums']["post_type"],"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"],"workout_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "posts_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "posts_challenge_id_fkey"
      columns: ["challenge_id"]
isOneToOne: false
      referencedRelation: "challenges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "posts_workout_id_fkey"
      columns: ["workout_id"]
isOneToOne: false
      referencedRelation: "workouts"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"banner_path": string | null,"bio": string | null,"created_at": string,"display_name": string,"followers_count": number,"following_count": number,"id": string,"is_coach": boolean,"is_private": boolean,"onboarded_at": string | null,"posts_count": number,"updated_at": string,"username": string,"workouts_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"banner_path"?: string | null,"bio"?: string | null,"created_at"?: string,"display_name": string,"followers_count"?: number,"following_count"?: number,"id": string,"is_coach"?: boolean,"is_private"?: boolean,"onboarded_at"?: string | null,"posts_count"?: number,"updated_at"?: string,"username": string,"workouts_count"?: number
                  }
                  Update: {
                    "avatar_path"?: string | null,"banner_path"?: string | null,"bio"?: string | null,"created_at"?: string,"display_name"?: string,"followers_count"?: number,"following_count"?: number,"id"?: string,"is_coach"?: boolean,"is_private"?: boolean,"onboarded_at"?: string | null,"posts_count"?: number,"updated_at"?: string,"username"?: string,"workouts_count"?: number
                  }
                  Relationships: [
                    
                  ]
                },"program_days": {
                  Row: {
                    "id": string,"notes": string | null,"program_id": string,"title": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"notes"?: string | null,"program_id": string,"title": string,"weekday": number
                  }
                  Update: {
                    "id"?: string,"notes"?: string | null,"program_id"?: string,"title"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "program_days_program_id_fkey"
      columns: ["program_id"]
isOneToOne: false
      referencedRelation: "training_programs"
      referencedColumns: ["id"]
    }
                  ]
                },"program_exercises": {
                  Row: {
                    "exercise_id": string,"id": string,"instructions": string | null,"is_warmup": boolean,"position": number,"program_day_id": string,"rest_seconds": number | null,"set_targets": Json | null,"target_duration_seconds": number | null,"target_reps_max": number | null,"target_reps_min": number | null,"target_rpe": number | null,"target_sets": number,"target_weight_kg": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "exercise_id": string,"id"?: string,"instructions"?: string | null,"is_warmup"?: boolean,"position": number,"program_day_id": string,"rest_seconds"?: number | null,"set_targets"?: Json | null,"target_duration_seconds"?: number | null,"target_reps_max"?: number | null,"target_reps_min"?: number | null,"target_rpe"?: number | null,"target_sets"?: number,"target_weight_kg"?: number | null
                  }
                  Update: {
                    "exercise_id"?: string,"id"?: string,"instructions"?: string | null,"is_warmup"?: boolean,"position"?: number,"program_day_id"?: string,"rest_seconds"?: number | null,"set_targets"?: Json | null,"target_duration_seconds"?: number | null,"target_reps_max"?: number | null,"target_reps_min"?: number | null,"target_rpe"?: number | null,"target_sets"?: number,"target_weight_kg"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "program_exercises_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "program_exercises_program_day_id_fkey"
      columns: ["program_day_id"]
isOneToOne: false
      referencedRelation: "program_days"
      referencedColumns: ["id"]
    }
                  ]
                },"push_tokens": {
                  Row: {
                    "app_version": string | null,"created_at": string,"device_name": string | null,"last_seen_at": string,"platform": string,"token": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "app_version"?: string | null,"created_at"?: string,"device_name"?: string | null,"last_seen_at"?: string,"platform": string,"token": string,"user_id": string
                  }
                  Update: {
                    "app_version"?: string | null,"created_at"?: string,"device_name"?: string | null,"last_seen_at"?: string,"platform"?: string,"token"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_tokens_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"reports": {
                  Row: {
                    "created_at": string,"details": string | null,"id": string,"reason": Database["public"]['Enums']["report_reason"],"reporter_id": string,"resolution_note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["report_status"],"target_id": string,"target_type": Database["public"]['Enums']["report_target"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"details"?: string | null,"id"?: string,"reason": Database["public"]['Enums']["report_reason"],"reporter_id": string,"resolution_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["report_status"],"target_id": string,"target_type": Database["public"]['Enums']["report_target"]
                  }
                  Update: {
                    "created_at"?: string,"details"?: string | null,"id"?: string,"reason"?: Database["public"]['Enums']["report_reason"],"reporter_id"?: string,"resolution_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["report_status"],"target_id"?: string,"target_type"?: Database["public"]['Enums']["report_target"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "reports_reporter_id_fkey"
      columns: ["reporter_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"saved_posts": {
                  Row: {
                    "created_at": string,"post_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"post_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"post_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_posts_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "posts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saved_posts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"subscriptions": {
                  Row: {
                    "created_at": string,"current_period_end": string | null,"plan": string,"provider": string,"provider_subscription_id": string | null,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"current_period_end"?: string | null,"plan": string,"provider": string,"provider_subscription_id"?: string | null,"status": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"current_period_end"?: string | null,"plan"?: string,"provider"?: string,"provider_subscription_id"?: string | null,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"template_exercises": {
                  Row: {
                    "exercise_id": string,"id": string,"is_warmup": boolean,"notes": string | null,"position": number,"rest_seconds": number | null,"sets": NonNullable<Json>,"template_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "exercise_id": string,"id"?: string,"is_warmup"?: boolean,"notes"?: string | null,"position": number,"rest_seconds"?: number | null,"sets"?: NonNullable<Json>,"template_id": string
                  }
                  Update: {
                    "exercise_id"?: string,"id"?: string,"is_warmup"?: boolean,"notes"?: string | null,"position"?: number,"rest_seconds"?: number | null,"sets"?: NonNullable<Json>,"template_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "template_exercises_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "template_exercises_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "workout_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"training_programs": {
                  Row: {
                    "assigned_to": string | null,"created_at": string,"description": string | null,"duration_weeks": number | null,"id": string,"name": string,"owner_id": string,"source_program_id": string | null,"start_date": string | null,"status": Database["public"]['Enums']["program_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"created_at"?: string,"description"?: string | null,"duration_weeks"?: number | null,"id"?: string,"name": string,"owner_id": string,"source_program_id"?: string | null,"start_date"?: string | null,"status"?: Database["public"]['Enums']["program_status"],"updated_at"?: string
                  }
                  Update: {
                    "assigned_to"?: string | null,"created_at"?: string,"description"?: string | null,"duration_weeks"?: number | null,"id"?: string,"name"?: string,"owner_id"?: string,"source_program_id"?: string | null,"start_date"?: string | null,"status"?: Database["public"]['Enums']["program_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_programs_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_programs_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_programs_source_program_id_fkey"
      columns: ["source_program_id"]
isOneToOne: false
      referencedRelation: "training_programs"
      referencedColumns: ["id"]
    }
                  ]
                },"user_achievements": {
                  Row: {
                    "achievement_id": string,"unlocked_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "achievement_id": string,"unlocked_at"?: string,"user_id": string
                  }
                  Update: {
                    "achievement_id"?: string,"unlocked_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_achievements_achievement_id_fkey"
      columns: ["achievement_id"]
isOneToOne: false
      referencedRelation: "achievements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_achievements_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_consents": {
                  Row: {
                    "accepted_at": string,"document": string,"id": number,"user_id": string,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string,"document": string,"id"?: never,"user_id": string,"version": string
                  }
                  Update: {
                    "accepted_at"?: string,"document"?: string,"id"?: never,"user_id"?: string,"version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_consents_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_roles": {
                  Row: {
                    "granted_at": string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "granted_at"?: string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  Update: {
                    "granted_at"?: string,"role"?: Database["public"]['Enums']["app_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_roles_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_settings": {
                  Row: {
                    "allow_comparisons": boolean,"body_metrics_visibility": Database["public"]['Enums']["visibility"],"created_at": string,"default_post_visibility": Database["public"]['Enums']["visibility"],"discoverable": boolean,"locale": string | null,"messages_from": string,"push_preferences": NonNullable<Json>,"records_visibility": Database["public"]['Enums']["visibility"],"theme": string,"units": string,"updated_at": string,"user_id": string,"workouts_visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_comparisons"?: boolean,"body_metrics_visibility"?: Database["public"]['Enums']["visibility"],"created_at"?: string,"default_post_visibility"?: Database["public"]['Enums']["visibility"],"discoverable"?: boolean,"locale"?: string | null,"messages_from"?: string,"push_preferences"?: NonNullable<Json>,"records_visibility"?: Database["public"]['Enums']["visibility"],"theme"?: string,"units"?: string,"updated_at"?: string,"user_id": string,"workouts_visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "allow_comparisons"?: boolean,"body_metrics_visibility"?: Database["public"]['Enums']["visibility"],"created_at"?: string,"default_post_visibility"?: Database["public"]['Enums']["visibility"],"discoverable"?: boolean,"locale"?: string | null,"messages_from"?: string,"push_preferences"?: NonNullable<Json>,"records_visibility"?: Database["public"]['Enums']["visibility"],"theme"?: string,"units"?: string,"updated_at"?: string,"user_id"?: string,"workouts_visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_settings_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"video_comments": {
                  Row: {
                    "annotation": Json | null,"author_id": string,"body": string,"created_at": string,"edited_at": string | null,"id": string,"submission_id": string,"timestamp_ms": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "annotation"?: Json | null,"author_id": string,"body": string,"created_at"?: string,"edited_at"?: string | null,"id"?: string,"submission_id": string,"timestamp_ms"?: number | null
                  }
                  Update: {
                    "annotation"?: Json | null,"author_id"?: string,"body"?: string,"created_at"?: string,"edited_at"?: string | null,"id"?: string,"submission_id"?: string,"timestamp_ms"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "video_comments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "video_comments_submission_id_fkey"
      columns: ["submission_id"]
isOneToOne: false
      referencedRelation: "video_submissions"
      referencedColumns: ["id"]
    }
                  ]
                },"video_submissions": {
                  Row: {
                    "coach_id": string,"coach_summary": string | null,"created_at": string,"exercise_id": string | null,"id": string,"media_id": string,"relationship_id": string,"reviewed_at": string | null,"status": Database["public"]['Enums']["submission_status"],"student_id": string,"student_note": string | null,"title": string,"updated_at": string,"workout_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "coach_id": string,"coach_summary"?: string | null,"created_at"?: string,"exercise_id"?: string | null,"id"?: string,"media_id": string,"relationship_id": string,"reviewed_at"?: string | null,"status"?: Database["public"]['Enums']["submission_status"],"student_id": string,"student_note"?: string | null,"title": string,"updated_at"?: string,"workout_id"?: string | null
                  }
                  Update: {
                    "coach_id"?: string,"coach_summary"?: string | null,"created_at"?: string,"exercise_id"?: string | null,"id"?: string,"media_id"?: string,"relationship_id"?: string,"reviewed_at"?: string | null,"status"?: Database["public"]['Enums']["submission_status"],"student_id"?: string,"student_note"?: string | null,"title"?: string,"updated_at"?: string,"workout_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "video_submissions_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "video_submissions_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "video_submissions_media_id_fkey"
      columns: ["media_id"]
isOneToOne: true
      referencedRelation: "media_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "video_submissions_relationship_id_fkey"
      columns: ["relationship_id"]
isOneToOne: false
      referencedRelation: "coaching_relationships"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "video_submissions_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "video_submissions_workout_id_fkey"
      columns: ["workout_id"]
isOneToOne: false
      referencedRelation: "workouts"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_exercises": {
                  Row: {
                    "best_set": Json | null,"exercise_id": string,"id": string,"is_warmup": boolean,"notes": string | null,"position": number,"rest_seconds": number | null,"set_count": number,"user_id": string,"workout_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "best_set"?: Json | null,"exercise_id": string,"id"?: string,"is_warmup"?: boolean,"notes"?: string | null,"position": number,"rest_seconds"?: number | null,"set_count"?: number,"user_id": string,"workout_id": string
                  }
                  Update: {
                    "best_set"?: Json | null,"exercise_id"?: string,"id"?: string,"is_warmup"?: boolean,"notes"?: string | null,"position"?: number,"rest_seconds"?: number | null,"set_count"?: number,"user_id"?: string,"workout_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_exercises_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_exercises_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_exercises_workout_id_fkey"
      columns: ["workout_id"]
isOneToOne: false
      referencedRelation: "workouts"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_sets": {
                  Row: {
                    "completed_at": string,"duration_seconds": number | null,"exercise_id": string,"id": string,"position": number,"reps": number | null,"rpe": number | null,"set_type": Database["public"]['Enums']["set_type"],"user_id": string,"weight_kg": number | null,"workout_exercise_id": string,"workout_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at": string,"duration_seconds"?: number | null,"exercise_id": string,"id"?: string,"position": number,"reps"?: number | null,"rpe"?: number | null,"set_type"?: Database["public"]['Enums']["set_type"],"user_id": string,"weight_kg"?: number | null,"workout_exercise_id": string,"workout_id": string
                  }
                  Update: {
                    "completed_at"?: string,"duration_seconds"?: number | null,"exercise_id"?: string,"id"?: string,"position"?: number,"reps"?: number | null,"rpe"?: number | null,"set_type"?: Database["public"]['Enums']["set_type"],"user_id"?: string,"weight_kg"?: number | null,"workout_exercise_id"?: string,"workout_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_sets_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_sets_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_sets_workout_exercise_id_fkey"
      columns: ["workout_exercise_id"]
isOneToOne: false
      referencedRelation: "workout_exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_sets_workout_id_fkey"
      columns: ["workout_id"]
isOneToOne: false
      referencedRelation: "workouts"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_templates": {
                  Row: {
                    "created_at": string,"id": string,"last_used_at": string | null,"name": string,"notes": string | null,"owner_id": string,"position": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"last_used_at"?: string | null,"name": string,"notes"?: string | null,"owner_id": string,"position"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"last_used_at"?: string | null,"name"?: string,"notes"?: string | null,"owner_id"?: string,"position"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_templates_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"workouts": {
                  Row: {
                    "client_created_at": string | null,"created_at": string,"duration_seconds": number | null,"ended_at": string,"exercise_count": number,"id": string,"muscle_groups": (Database["public"]['Enums']["muscle_group"])[],"notes": string | null,"paused_seconds": number,"program_day_id": string | null,"program_id": string | null,"started_at": string,"template_id": string | null,"timezone": string,"title": string,"total_reps": number,"total_sets": number,"total_volume_kg": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_created_at"?: string | null,"created_at"?: string,"duration_seconds"?: never,"ended_at": string,"exercise_count"?: number,"id"?: string,"muscle_groups"?: (Database["public"]['Enums']["muscle_group"])[],"notes"?: string | null,"paused_seconds"?: number,"program_day_id"?: string | null,"program_id"?: string | null,"started_at": string,"template_id"?: string | null,"timezone"?: string,"title": string,"total_reps"?: number,"total_sets"?: number,"total_volume_kg"?: number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "client_created_at"?: string | null,"created_at"?: string,"duration_seconds"?: never,"ended_at"?: string,"exercise_count"?: number,"id"?: string,"muscle_groups"?: (Database["public"]['Enums']["muscle_group"])[],"notes"?: string | null,"paused_seconds"?: number,"program_day_id"?: string | null,"program_id"?: string | null,"started_at"?: string,"template_id"?: string | null,"timezone"?: string,"title"?: string,"total_reps"?: number,"total_sets"?: number,"total_volume_kg"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workouts_program_day_id_fkey"
      columns: ["program_day_id"]
isOneToOne: false
      referencedRelation: "program_days"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workouts_program_id_fkey"
      columns: ["program_id"]
isOneToOne: false
      referencedRelation: "training_programs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workouts_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "workout_templates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workouts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "assign_program":
{ Args: { "p_program_id": string,"p_start_date"?: string,"p_student_id": string }; Returns: string
                           },
"can_message_user":
{ Args: { "p_user_id": string }; Returns: boolean
                           },
"compare_with_user":
{ Args: { "p_other": string }; Returns: Json
                           },
"create_challenge":
{ Args: { "p_challenge": Json }; Returns: string
                           },
"create_post":
{ Args: { "p_post": Json }; Returns: string
                           },
"create_program_for_student":
{ Args: { "p_program": Json,"p_student_id": string }; Returns: string
                           },
"create_video_submission":
{ Args: { "p_exercise_id"?: string,"p_id"?: string,"p_media_id": string,"p_note"?: string,"p_relationship_id": string,"p_title": string,"p_workout_id"?: string }; Returns: string
                           },
"delete_coach_profile":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"delete_video_submission":
{ Args: { "p_submission_id": string }; Returns: Json
                           },
"dismiss_report":
{ Args: { "p_note"?: string,"p_report_id": string }; Returns: undefined
                           },
"end_coaching":
{ Args: { "p_relationship_id": string }; Returns: undefined
                           },
"export_my_data":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_challenge_leaderboard":
{ Args: { "p_challenge_id": string,"p_limit"?: number,"p_offset"?: number }; Returns: {
              "avatar_path": string,"completed_at": string,"display_name": string,"is_me": boolean,"progress": number,"rank": number,"user_id": string,"username": string
            }[]
                           },
"get_exercise_progress":
{ Args: { "p_exercise_id": string,"p_since"?: string,"p_user_id"?: string }; Returns: {
              "best_e1rm_kg": number,"max_duration_seconds": number,"max_reps": number,"max_weight_kg": number,"performed_at": string,"set_count": number,"total_reps": number,"total_volume_kg": number,"workout_id": string
            }[]
                           },
"get_explore_popular":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_type"?: Database["public"]['Enums']["post_type"],"p_window_days"?: number }; Returns: {
              "author_id": string,
"body": string | null,
"challenge_id": string | null,
"comment_count": number,
"created_at": string,
"edited_at": string | null,
"id": string,
"like_count": number,
"metadata": NonNullable<Json>,
"moderation_status": Database["public"]['Enums']["moderation_status"],
"search_vector": unknown,
"type": Database["public"]['Enums']["post_type"],
"updated_at": string,
"visibility": Database["public"]['Enums']["visibility"],
"workout_id": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "posts"
        isOneToOne: false
        isSetofReturn: true
      } },
"get_explore_recent":
{ Args: { "p_cursor_created_at"?: string,"p_cursor_id"?: string,"p_limit"?: number,"p_type"?: Database["public"]['Enums']["post_type"] }; Returns: {
              "author_id": string,
"body": string | null,
"challenge_id": string | null,
"comment_count": number,
"created_at": string,
"edited_at": string | null,
"id": string,
"like_count": number,
"metadata": NonNullable<Json>,
"moderation_status": Database["public"]['Enums']["moderation_status"],
"search_vector": unknown,
"type": Database["public"]['Enums']["post_type"],
"updated_at": string,
"visibility": Database["public"]['Enums']["visibility"],
"workout_id": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "posts"
        isOneToOne: false
        isSetofReturn: true
      } },
"get_follow_suggestions":
{ Args: { "p_limit"?: number }; Returns: {
              "avatar_path": string | null,
"banner_path": string | null,
"bio": string | null,
"created_at": string,
"display_name": string,
"followers_count": number,
"following_count": number,
"id": string,
"is_coach": boolean,
"is_private": boolean,
"onboarded_at": string | null,
"posts_count": number,
"updated_at": string,
"username": string,
"workouts_count": number
            }[]
                          SetofOptions: {
        from: "*"
        to: "profiles"
        isOneToOne: false
        isSetofReturn: true
      } },
"get_home_feed":
{ Args: { "p_cursor_created_at"?: string,"p_cursor_id"?: string,"p_limit"?: number }; Returns: {
              "author_id": string,
"body": string | null,
"challenge_id": string | null,
"comment_count": number,
"created_at": string,
"edited_at": string | null,
"id": string,
"like_count": number,
"metadata": NonNullable<Json>,
"moderation_status": Database["public"]['Enums']["moderation_status"],
"search_vector": unknown,
"type": Database["public"]['Enums']["post_type"],
"updated_at": string,
"visibility": Database["public"]['Enums']["visibility"],
"workout_id": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "posts"
        isOneToOne: false
        isSetofReturn: true
      } },
"get_last_performance":
{ Args: { "p_exercise_ids": (string)[] }; Returns: {
              "exercise_id": string,"performed_at": string,"sets": Json,"workout_id": string
            }[]
                           },
"get_leaderboard":
{ Args: { "p_days"?: number,"p_limit"?: number,"p_metric"?: string,"p_scope"?: string }; Returns: {
              "avatar_path": string,"display_name": string,"is_me": boolean,"rank": number,"user_id": string,"username": string,"value": number
            }[]
                           },
"get_profile":
{ Args: { "p_username": string }; Returns: Json
                           },
"get_profile_stats":
{ Args: { "p_user_id": string }; Returns: Json
                           },
"get_profiles_list":
{ Args: { "p_kind": string,"p_limit"?: number,"p_offset"?: number }; Returns: {
              "avatar_path": string | null,
"banner_path": string | null,
"bio": string | null,
"created_at": string,
"display_name": string,
"followers_count": number,
"following_count": number,
"id": string,
"is_coach": boolean,
"is_private": boolean,
"onboarded_at": string | null,
"posts_count": number,
"updated_at": string,
"username": string,
"workouts_count": number
            }[]
                          SetofOptions: {
        from: "*"
        to: "profiles"
        isOneToOne: false
        isSetofReturn: true
      } },
"get_saved_posts":
{ Args: { "p_cursor_created_at"?: string,"p_limit"?: number }; Returns: {
              "author_id": string,
"body": string | null,
"challenge_id": string | null,
"comment_count": number,
"created_at": string,
"edited_at": string | null,
"id": string,
"like_count": number,
"metadata": NonNullable<Json>,
"moderation_status": Database["public"]['Enums']["moderation_status"],
"search_vector": unknown,
"type": Database["public"]['Enums']["post_type"],
"updated_at": string,
"visibility": Database["public"]['Enums']["visibility"],
"workout_id": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "posts"
        isOneToOne: false
        isSetofReturn: true
      } },
"get_training_stats":
{ Args: { "p_timezone"?: string,"p_weeks"?: number }; Returns: Json
                           },
"get_user_posts":
{ Args: { "p_cursor_created_at"?: string,"p_cursor_id"?: string,"p_limit"?: number,"p_type"?: Database["public"]['Enums']["post_type"],"p_user_id": string }; Returns: {
              "author_id": string,
"body": string | null,
"challenge_id": string | null,
"comment_count": number,
"created_at": string,
"edited_at": string | null,
"id": string,
"like_count": number,
"metadata": NonNullable<Json>,
"moderation_status": Database["public"]['Enums']["moderation_status"],
"search_vector": unknown,
"type": Database["public"]['Enums']["post_type"],
"updated_at": string,
"visibility": Database["public"]['Enums']["visibility"],
"workout_id": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "posts"
        isOneToOne: false
        isSetofReturn: true
      } },
"invite_student":
{ Args: { "p_message"?: string,"p_student_id": string }; Returns: string
                           },
"invite_to_challenge":
{ Args: { "p_challenge_id": string,"p_user_ids": (string)[] }; Returns: number
                           },
"is_username_available":
{ Args: { "p_username": string }; Returns: boolean
                           },
"join_challenge":
{ Args: { "p_challenge_id": string }; Returns: undefined
                           },
"leave_challenge":
{ Args: { "p_challenge_id": string }; Returns: undefined
                           },
"liked_by_me":
{ Args: { "": Database["public"]['Tables']["posts"]['Row'] }; Returns: { error: true } & "the function public.liked_by_me with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache"
                           },
"mark_conversation_read":
{ Args: { "p_conversation_id": string }; Returns: undefined
                           },
"mark_notifications_read":
{ Args: { "p_ids"?: (string)[] }; Returns: number
                           },
"moderate_content":
{ Args: { "p_note"?: string,"p_status": Database["public"]['Enums']["moderation_status"],"p_target_id": string,"p_target_type": Database["public"]['Enums']["report_target"] }; Returns: undefined
                           },
"my_entitlements":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"record_consent":
{ Args: { "p_document": string,"p_version": string }; Returns: undefined
                           },
"register_media":
{ Args: { "p_bucket": string,"p_duration_ms"?: number,"p_height"?: number,"p_kind": Database["public"]['Enums']["media_kind"],"p_object_path": string,"p_provider"?: string,"p_thumbnail_path"?: string,"p_width"?: number }; Returns: string
                           },
"register_push_token":
{ Args: { "p_app_version"?: string,"p_device_name"?: string,"p_platform": string,"p_token": string }; Returns: undefined
                           },
"request_coaching":
{ Args: { "p_coach_id": string,"p_message"?: string }; Returns: string
                           },
"respond_coaching_request":
{ Args: { "p_accept": boolean,"p_relationship_id": string }; Returns: undefined
                           },
"respond_follow_request":
{ Args: { "p_accept": boolean,"p_follower_id": string }; Returns: undefined
                           },
"review_video_submission":
{ Args: { "p_status": Database["public"]['Enums']["submission_status"],"p_submission_id": string,"p_summary"?: string }; Returns: undefined
                           },
"save_program":
{ Args: { "p_program": Json }; Returns: string
                           },
"save_template":
{ Args: { "p_template": Json }; Returns: string
                           },
"save_workout":
{ Args: { "p_workout": Json }; Returns: Json
                           },
"saved_by_me":
{ Args: { "": Database["public"]['Tables']["posts"]['Row'] }; Returns: { error: true } & "the function public.saved_by_me with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache"
                           },
"search_posts":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_query": string }; Returns: {
              "author_id": string,
"body": string | null,
"challenge_id": string | null,
"comment_count": number,
"created_at": string,
"edited_at": string | null,
"id": string,
"like_count": number,
"metadata": NonNullable<Json>,
"moderation_status": Database["public"]['Enums']["moderation_status"],
"search_vector": unknown,
"type": Database["public"]['Enums']["post_type"],
"updated_at": string,
"visibility": Database["public"]['Enums']["visibility"],
"workout_id": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "posts"
        isOneToOne: false
        isSetofReturn: true
      } },
"search_profiles":
{ Args: { "p_coaches_only"?: boolean,"p_limit"?: number,"p_offset"?: number,"p_query": string }; Returns: {
              "avatar_path": string | null,
"banner_path": string | null,
"bio": string | null,
"created_at": string,
"display_name": string,
"followers_count": number,
"following_count": number,
"id": string,
"is_coach": boolean,
"is_private": boolean,
"onboarded_at": string | null,
"posts_count": number,
"updated_at": string,
"username": string,
"workouts_count": number
            }[]
                          SetofOptions: {
        from: "*"
        to: "profiles"
        isOneToOne: false
        isSetofReturn: true
      } },
"set_program_status":
{ Args: { "p_program_id": string,"p_status": Database["public"]['Enums']["program_status"] }; Returns: undefined
                           },
"start_conversation":
{ Args: { "p_user_id": string }; Returns: string
                           },
"unread_notifications_count":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"unregister_push_token":
{ Args: { "p_token": string }; Returns: undefined
                           },
"update_coaching_sharing":
{ Args: { "p_relationship_id": string,"p_share_body_metrics": boolean,"p_share_records": boolean,"p_share_workouts": boolean }; Returns: undefined
                           }
          }
          Enums: {
            "app_role": "admin"|"moderator","challenge_metric": "workout_count"|"total_volume_kg"|"exercise_reps"|"weekly_consistency"|"exercise_e1rm_gain","challenge_scope": "community"|"friends"|"individual","coaching_status": "pending"|"active"|"declined"|"ended","equipment_type": "barbell"|"dumbbell"|"machine"|"cable"|"bodyweight"|"kettlebell"|"band"|"smith_machine"|"ez_bar"|"trap_bar"|"plate"|"other","follow_status": "pending"|"accepted","media_kind": "image"|"video","media_status": "pending"|"processing"|"ready"|"failed","moderation_status": "visible"|"hidden"|"removed","muscle_group": "chest"|"back"|"shoulders"|"biceps"|"triceps"|"forearms"|"quadriceps"|"hamstrings"|"glutes"|"calves"|"abs"|"traps"|"lower_back"|"adductors"|"full_body"|"cardio","notification_type": "follow"|"follow_request"|"follow_accepted"|"like"|"comment"|"comment_reply"|"coach_request"|"coach_invite"|"coach_accepted"|"program_assigned"|"program_updated"|"video_submitted"|"video_feedback"|"video_reviewed"|"challenge_invite"|"challenge_started"|"challenge_completed"|"friend_record"|"achievement_unlocked"|"system","participant_status": "invited"|"joined"|"left","post_type": "workout"|"personal_record"|"photo"|"video"|"progress"|"challenge_completed"|"text","program_status": "draft"|"active"|"completed"|"archived","record_type": "max_weight"|"estimated_1rm"|"max_reps"|"max_set_volume"|"max_duration","report_reason": "spam"|"harassment"|"hate"|"nudity"|"violence"|"self_harm"|"dangerous_advice"|"impersonation"|"intellectual_property"|"other","report_status": "open"|"reviewing"|"resolved"|"dismissed","report_target": "post"|"comment"|"profile"|"video_comment","set_type": "normal"|"warmup"|"dropset"|"failure","submission_status": "pending_review"|"reviewed"|"needs_resubmission"|"approved","tracking_type": "weight_reps"|"reps_only"|"weighted_bodyweight"|"assisted_bodyweight"|"duration","verification_status": "unverified"|"pending"|"verified"|"rejected","visibility": "public"|"followers"|"private"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "app_role": ["admin", "moderator"],"challenge_metric": ["workout_count", "total_volume_kg", "exercise_reps", "weekly_consistency", "exercise_e1rm_gain"],"challenge_scope": ["community", "friends", "individual"],"coaching_status": ["pending", "active", "declined", "ended"],"equipment_type": ["barbell", "dumbbell", "machine", "cable", "bodyweight", "kettlebell", "band", "smith_machine", "ez_bar", "trap_bar", "plate", "other"],"follow_status": ["pending", "accepted"],"media_kind": ["image", "video"],"media_status": ["pending", "processing", "ready", "failed"],"moderation_status": ["visible", "hidden", "removed"],"muscle_group": ["chest", "back", "shoulders", "biceps", "triceps", "forearms", "quadriceps", "hamstrings", "glutes", "calves", "abs", "traps", "lower_back", "adductors", "full_body", "cardio"],"notification_type": ["follow", "follow_request", "follow_accepted", "like", "comment", "comment_reply", "coach_request", "coach_invite", "coach_accepted", "program_assigned", "program_updated", "video_submitted", "video_feedback", "video_reviewed", "challenge_invite", "challenge_started", "challenge_completed", "friend_record", "achievement_unlocked", "system"],"participant_status": ["invited", "joined", "left"],"post_type": ["workout", "personal_record", "photo", "video", "progress", "challenge_completed", "text"],"program_status": ["draft", "active", "completed", "archived"],"record_type": ["max_weight", "estimated_1rm", "max_reps", "max_set_volume", "max_duration"],"report_reason": ["spam", "harassment", "hate", "nudity", "violence", "self_harm", "dangerous_advice", "impersonation", "intellectual_property", "other"],"report_status": ["open", "reviewing", "resolved", "dismissed"],"report_target": ["post", "comment", "profile", "video_comment"],"set_type": ["normal", "warmup", "dropset", "failure"],"submission_status": ["pending_review", "reviewed", "needs_resubmission", "approved"],"tracking_type": ["weight_reps", "reps_only", "weighted_bodyweight", "assisted_bodyweight", "duration"],"verification_status": ["unverified", "pending", "verified", "rejected"],"visibility": ["public", "followers", "private"]
          }
        }
} as const
