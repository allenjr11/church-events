
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "attachments": {
                  Row: {
                    "church_id": string,"created_at": string,"entity_id": string,"entity_type": string,"event_id": string | null,"file_name": string,"id": string,"mime_type": string | null,"size_bytes": number | null,"storage_path": string,"uploaded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"created_at"?: string,"entity_id": string,"entity_type": string,"event_id"?: string | null,"file_name": string,"id"?: string,"mime_type"?: string | null,"size_bytes"?: number | null,"storage_path": string,"uploaded_by"?: string | null
                  }
                  Update: {
                    "church_id"?: string,"created_at"?: string,"entity_id"?: string,"entity_type"?: string,"event_id"?: string | null,"file_name"?: string,"id"?: string,"mime_type"?: string | null,"size_bytes"?: number | null,"storage_path"?: string,"uploaded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "attachments_church_id_fkey"
      columns: ["church_id"]
isOneToOne: false
      referencedRelation: "churches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attachments_event_id_church_id_fkey"
      columns: ["event_id","church_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "attachments_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"budget_approvals": {
                  Row: {
                    "amount": number,"church_id": string,"contingency_pct": number | null,"created_at": string,"currency": string | null,"decided_at": string | null,"decided_by": string | null,"decision_notes": string | null,"event_id": string,"id": string,"item_count": number | null,"notes": string | null,"requested_at": string,"requested_by": string | null,"snapshot": NonNullable<Json>,"status": Database["public"]['Enums']["approval_status"],"subtotal": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"church_id": string,"contingency_pct"?: number | null,"created_at"?: string,"currency"?: string | null,"decided_at"?: string | null,"decided_by"?: string | null,"decision_notes"?: string | null,"event_id": string,"id"?: string,"item_count"?: number | null,"notes"?: string | null,"requested_at"?: string,"requested_by"?: string | null,"snapshot"?: NonNullable<Json>,"status"?: Database["public"]['Enums']["approval_status"],"subtotal"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"church_id"?: string,"contingency_pct"?: number | null,"created_at"?: string,"currency"?: string | null,"decided_at"?: string | null,"decided_by"?: string | null,"decision_notes"?: string | null,"event_id"?: string,"id"?: string,"item_count"?: number | null,"notes"?: string | null,"requested_at"?: string,"requested_by"?: string | null,"snapshot"?: NonNullable<Json>,"status"?: Database["public"]['Enums']["approval_status"],"subtotal"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "budget_approvals_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "budget_approvals_event_id_church_id_fkey"
      columns: ["event_id","church_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "budget_approvals_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"budget_categories": {
                  Row: {
                    "church_id": string,"created_at": string,"description": string | null,"id": string,"is_active": boolean,"key": string | null,"name": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"key"?: string | null,"name": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "church_id"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"key"?: string | null,"name"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "budget_categories_church_id_fkey"
      columns: ["church_id"]
isOneToOne: false
      referencedRelation: "churches"
      referencedColumns: ["id"]
    }
                  ]
                },"budget_items": {
                  Row: {
                    "assumption_note": string | null,"calc_inputs": Json | null,"calculator": string | null,"catalog_item_id": string | null,"category_id": string | null,"church_id": string,"created_at": string,"created_by": string | null,"description": string | null,"event_id": string,"id": string,"name": string,"notes": string | null,"price_source": Database["public"]['Enums']["price_source"],"priced_at": string | null,"quantity": number,"quantity_source": string,"requirement_key": string | null,"sort_order": number,"status": Database["public"]['Enums']["budget_item_status"],"supplier_id": string | null,"total": number | null,"unit": string | null,"unit_price": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assumption_note"?: string | null,"calc_inputs"?: Json | null,"calculator"?: string | null,"catalog_item_id"?: string | null,"category_id"?: string | null,"church_id": string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"event_id": string,"id"?: string,"name": string,"notes"?: string | null,"price_source"?: Database["public"]['Enums']["price_source"],"priced_at"?: string | null,"quantity"?: number,"quantity_source"?: string,"requirement_key"?: string | null,"sort_order"?: number,"status"?: Database["public"]['Enums']["budget_item_status"],"supplier_id"?: string | null,"total"?: never,"unit"?: string | null,"unit_price"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "assumption_note"?: string | null,"calc_inputs"?: Json | null,"calculator"?: string | null,"catalog_item_id"?: string | null,"category_id"?: string | null,"church_id"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"event_id"?: string,"id"?: string,"name"?: string,"notes"?: string | null,"price_source"?: Database["public"]['Enums']["price_source"],"priced_at"?: string | null,"quantity"?: number,"quantity_source"?: string,"requirement_key"?: string | null,"sort_order"?: number,"status"?: Database["public"]['Enums']["budget_item_status"],"supplier_id"?: string | null,"total"?: never,"unit"?: string | null,"unit_price"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "budget_items_catalog_item_id_church_id_fkey"
      columns: ["catalog_item_id","church_id"]
isOneToOne: false
      referencedRelation: "price_catalog"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "budget_items_category_id_church_id_fkey"
      columns: ["category_id","church_id"]
isOneToOne: false
      referencedRelation: "budget_categories"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "budget_items_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "budget_items_event_id_church_id_fkey"
      columns: ["event_id","church_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "budget_items_supplier_id_church_id_fkey"
      columns: ["supplier_id","church_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id","church_id"]
    }
                  ]
                },"church_members": {
                  Row: {
                    "church_id": string,"created_at": string,"id": string,"invited_by": string | null,"invited_email": string | null,"joined_at": string | null,"role_id": string,"status": Database["public"]['Enums']["member_status"],"title": string | null,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"created_at"?: string,"id"?: string,"invited_by"?: string | null,"invited_email"?: string | null,"joined_at"?: string | null,"role_id": string,"status"?: Database["public"]['Enums']["member_status"],"title"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "church_id"?: string,"created_at"?: string,"id"?: string,"invited_by"?: string | null,"invited_email"?: string | null,"joined_at"?: string | null,"role_id"?: string,"status"?: Database["public"]['Enums']["member_status"],"title"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "church_members_church_id_fkey"
      columns: ["church_id"]
isOneToOne: false
      referencedRelation: "churches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "church_members_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "church_members_role_id_church_id_fkey"
      columns: ["role_id","church_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "church_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"churches": {
                  Row: {
                    "address": string | null,"allow_budget_self_approval": boolean,"contact_email": string | null,"contact_phone": string | null,"created_at": string,"created_by": string | null,"currency": string,"default_contingency_pct": number,"default_reserve_pct": number,"id": string,"location": string | null,"logo_url": string | null,"name": string,"price_stale_days": number,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"allow_budget_self_approval"?: boolean,"contact_email"?: string | null,"contact_phone"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"default_contingency_pct"?: number,"default_reserve_pct"?: number,"id"?: string,"location"?: string | null,"logo_url"?: string | null,"name": string,"price_stale_days"?: number,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"allow_budget_self_approval"?: boolean,"contact_email"?: string | null,"contact_phone"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"default_contingency_pct"?: number,"default_reserve_pct"?: number,"id"?: string,"location"?: string | null,"logo_url"?: string | null,"name"?: string,"price_stale_days"?: number,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"custom_event_types": {
                  Row: {
                    "church_id": string,"created_at": string,"created_by": string | null,"description": string | null,"id": string,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "church_id"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "custom_event_types_church_id_fkey"
      columns: ["church_id"]
isOneToOne: false
      referencedRelation: "churches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "custom_event_types_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"department_members": {
                  Row: {
                    "church_id": string,"created_at": string,"department_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"created_at"?: string,"department_id": string,"user_id": string
                  }
                  Update: {
                    "church_id"?: string,"created_at"?: string,"department_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "department_members_church_id_fkey"
      columns: ["church_id"]
isOneToOne: false
      referencedRelation: "churches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "department_members_department_id_church_id_fkey"
      columns: ["department_id","church_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "department_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"departments": {
                  Row: {
                    "church_id": string,"color": string | null,"created_at": string,"description": string | null,"id": string,"is_active": boolean,"leader_id": string | null,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"color"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"leader_id"?: string | null,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "church_id"?: string,"color"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"leader_id"?: string | null,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "departments_church_id_fkey"
      columns: ["church_id"]
isOneToOne: false
      referencedRelation: "churches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "departments_leader_id_fkey"
      columns: ["leader_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"event_activities": {
                  Row: {
                    "action": string,"actor_id": string | null,"church_id": string,"created_at": string,"entity_id": string | null,"entity_type": string,"event_id": string | null,"id": string,"metadata": NonNullable<Json>,"summary": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"church_id": string,"created_at"?: string,"entity_id"?: string | null,"entity_type": string,"event_id"?: string | null,"id"?: string,"metadata"?: NonNullable<Json>,"summary": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"church_id"?: string,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string,"event_id"?: string | null,"id"?: string,"metadata"?: NonNullable<Json>,"summary"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_activities_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_activities_church_id_fkey"
      columns: ["church_id"]
isOneToOne: false
      referencedRelation: "churches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_activities_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_attendance": {
                  Row: {
                    "adults": number,"children": number,"church_id": string,"created_at": string,"event_id": string,"guests": number,"id": string,"notes": string | null,"recorded_by": string | null,"session_date": string,"updated_at": string,"vips": number
                  }
                  ComputedFields: never
                  Insert: {
                    "adults"?: number,"children"?: number,"church_id": string,"created_at"?: string,"event_id": string,"guests"?: number,"id"?: string,"notes"?: string | null,"recorded_by"?: string | null,"session_date": string,"updated_at"?: string,"vips"?: number
                  }
                  Update: {
                    "adults"?: number,"children"?: number,"church_id"?: string,"created_at"?: string,"event_id"?: string,"guests"?: number,"id"?: string,"notes"?: string | null,"recorded_by"?: string | null,"session_date"?: string,"updated_at"?: string,"vips"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_attendance_event_id_church_id_fkey"
      columns: ["event_id","church_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "event_attendance_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"event_budget_categories": {
                  Row: {
                    "category_id": string,"church_id": string,"created_at": string,"event_id": string,"id": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": string,"church_id": string,"created_at"?: string,"event_id": string,"id"?: string,"sort_order"?: number
                  }
                  Update: {
                    "category_id"?: string,"church_id"?: string,"created_at"?: string,"event_id"?: string,"id"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_budget_categories_category_id_church_id_fkey"
      columns: ["category_id","church_id"]
isOneToOne: false
      referencedRelation: "budget_categories"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "event_budget_categories_event_id_church_id_fkey"
      columns: ["event_id","church_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id","church_id"]
    }
                  ]
                },"event_requirements": {
                  Row: {
                    "calculation": string | null,"church_id": string,"created_at": string,"event_id": string,"id": string,"is_custom": boolean,"key": string,"label": string,"notes": string | null,"quantity": number | null,"quantity_source": string,"sort_order": number,"unit": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "calculation"?: string | null,"church_id": string,"created_at"?: string,"event_id": string,"id"?: string,"is_custom"?: boolean,"key": string,"label": string,"notes"?: string | null,"quantity"?: number | null,"quantity_source"?: string,"sort_order"?: number,"unit"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "calculation"?: string | null,"church_id"?: string,"created_at"?: string,"event_id"?: string,"id"?: string,"is_custom"?: boolean,"key"?: string,"label"?: string,"notes"?: string | null,"quantity"?: number | null,"quantity_source"?: string,"sort_order"?: number,"unit"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_requirements_event_id_church_id_fkey"
      columns: ["event_id","church_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id","church_id"]
    }
                  ]
                },"event_templates": {
                  Row: {
                    "church_id": string | null,"config": NonNullable<Json>,"created_at": string,"created_by": string | null,"description": string | null,"event_type": Database["public"]['Enums']["event_type"],"id": string,"is_system": boolean,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id"?: string | null,"config"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"event_type": Database["public"]['Enums']["event_type"],"id"?: string,"is_system"?: boolean,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "church_id"?: string | null,"config"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"event_type"?: Database["public"]['Enums']["event_type"],"id"?: string,"is_system"?: boolean,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_templates_church_id_fkey"
      columns: ["church_id"]
isOneToOne: false
      referencedRelation: "churches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_templates_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "approved_budget": number | null,"assumptions": NonNullable<Json>,"children_count": number,"church_id": string,"contingency_pct": number | null,"created_at": string,"created_by": string | null,"currency": string | null,"custom_type_label": string | null,"department_id": string | null,"description": string | null,"duration_days": number | null,"end_date": string,"end_time": string | null,"event_type": Database["public"]['Enums']["event_type"],"expected_attendees": number,"id": string,"invited_guests": number,"location": string | null,"name": string,"organizer_id": string | null,"priority": Database["public"]['Enums']["priority_level"],"speakers_count": number,"start_date": string,"start_time": string | null,"status": Database["public"]['Enums']["event_status"],"template_id": string | null,"theme": string | null,"updated_at": string,"vip_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_budget"?: number | null,"assumptions"?: NonNullable<Json>,"children_count"?: number,"church_id": string,"contingency_pct"?: number | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string | null,"custom_type_label"?: string | null,"department_id"?: string | null,"description"?: string | null,"duration_days"?: never,"end_date": string,"end_time"?: string | null,"event_type": Database["public"]['Enums']["event_type"],"expected_attendees"?: number,"id"?: string,"invited_guests"?: number,"location"?: string | null,"name": string,"organizer_id"?: string | null,"priority"?: Database["public"]['Enums']["priority_level"],"speakers_count"?: number,"start_date": string,"start_time"?: string | null,"status"?: Database["public"]['Enums']["event_status"],"template_id"?: string | null,"theme"?: string | null,"updated_at"?: string,"vip_count"?: number
                  }
                  Update: {
                    "approved_budget"?: number | null,"assumptions"?: NonNullable<Json>,"children_count"?: number,"church_id"?: string,"contingency_pct"?: number | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string | null,"custom_type_label"?: string | null,"department_id"?: string | null,"description"?: string | null,"duration_days"?: never,"end_date"?: string,"end_time"?: string | null,"event_type"?: Database["public"]['Enums']["event_type"],"expected_attendees"?: number,"id"?: string,"invited_guests"?: number,"location"?: string | null,"name"?: string,"organizer_id"?: string | null,"priority"?: Database["public"]['Enums']["priority_level"],"speakers_count"?: number,"start_date"?: string,"start_time"?: string | null,"status"?: Database["public"]['Enums']["event_status"],"template_id"?: string | null,"theme"?: string | null,"updated_at"?: string,"vip_count"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_church_id_fkey"
      columns: ["church_id"]
isOneToOne: false
      referencedRelation: "churches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_department_id_church_id_fkey"
      columns: ["department_id","church_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "events_organizer_id_fkey"
      columns: ["organizer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "event_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"expenses": {
                  Row: {
                    "amount": number,"approval_status": Database["public"]['Enums']["approval_status"],"approved_at": string | null,"approved_by": string | null,"budget_item_id": string | null,"category_id": string | null,"church_id": string,"created_at": string,"currency": string | null,"description": string | null,"event_id": string | null,"expense_date": string,"id": string,"item": string,"paid_by": string | null,"payment_method": string,"procurement_item_id": string | null,"receipt_number": string | null,"recorded_by": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"approval_status"?: Database["public"]['Enums']["approval_status"],"approved_at"?: string | null,"approved_by"?: string | null,"budget_item_id"?: string | null,"category_id"?: string | null,"church_id": string,"created_at"?: string,"currency"?: string | null,"description"?: string | null,"event_id"?: string | null,"expense_date"?: string,"id"?: string,"item": string,"paid_by"?: string | null,"payment_method"?: string,"procurement_item_id"?: string | null,"receipt_number"?: string | null,"recorded_by"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"approval_status"?: Database["public"]['Enums']["approval_status"],"approved_at"?: string | null,"approved_by"?: string | null,"budget_item_id"?: string | null,"category_id"?: string | null,"church_id"?: string,"created_at"?: string,"currency"?: string | null,"description"?: string | null,"event_id"?: string | null,"expense_date"?: string,"id"?: string,"item"?: string,"paid_by"?: string | null,"payment_method"?: string,"procurement_item_id"?: string | null,"receipt_number"?: string | null,"recorded_by"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_budget_item_id_church_id_fkey"
      columns: ["budget_item_id","church_id"]
isOneToOne: false
      referencedRelation: "budget_items"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "expenses_category_id_church_id_fkey"
      columns: ["category_id","church_id"]
isOneToOne: false
      referencedRelation: "budget_categories"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "expenses_church_id_fkey"
      columns: ["church_id"]
isOneToOne: false
      referencedRelation: "churches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_event_id_church_id_fkey"
      columns: ["event_id","church_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "expenses_procurement_item_id_church_id_fkey"
      columns: ["procurement_item_id","church_id"]
isOneToOne: false
      referencedRelation: "procurement_items"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "expenses_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"church_id": string,"created_at": string,"entity_id": string | null,"entity_type": string | null,"id": string,"link": string | null,"read_at": string | null,"title": string,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"church_id": string,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string | null,"id"?: string,"link"?: string | null,"read_at"?: string | null,"title": string,"type": string,"user_id": string
                  }
                  Update: {
                    "body"?: string | null,"church_id"?: string,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string | null,"id"?: string,"link"?: string | null,"read_at"?: string | null,"title"?: string,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_church_id_fkey"
      columns: ["church_id"]
isOneToOne: false
      referencedRelation: "churches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"price_catalog": {
                  Row: {
                    "category_id": string | null,"church_id": string,"created_at": string,"currency": string | null,"id": string,"item_name": string,"notes": string | null,"price_updated_at": string,"supplier_id": string | null,"unit": string,"unit_price": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id"?: string | null,"church_id": string,"created_at"?: string,"currency"?: string | null,"id"?: string,"item_name": string,"notes"?: string | null,"price_updated_at"?: string,"supplier_id"?: string | null,"unit": string,"unit_price": number,"updated_at"?: string
                  }
                  Update: {
                    "category_id"?: string | null,"church_id"?: string,"created_at"?: string,"currency"?: string | null,"id"?: string,"item_name"?: string,"notes"?: string | null,"price_updated_at"?: string,"supplier_id"?: string | null,"unit"?: string,"unit_price"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "price_catalog_category_id_church_id_fkey"
      columns: ["category_id","church_id"]
isOneToOne: false
      referencedRelation: "budget_categories"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "price_catalog_church_id_fkey"
      columns: ["church_id"]
isOneToOne: false
      referencedRelation: "churches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "price_catalog_supplier_id_church_id_fkey"
      columns: ["supplier_id","church_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id","church_id"]
    }
                  ]
                },"procurement_items": {
                  Row: {
                    "actual_unit_price": number | null,"budget_item_id": string | null,"church_id": string,"created_at": string,"event_id": string,"id": string,"name": string,"notes": string | null,"owner_id": string | null,"planned_unit_price": number | null,"purchase_date": string | null,"quantity_purchased": number,"quantity_required": number,"status": Database["public"]['Enums']["procurement_status"],"supplier_id": string | null,"unit": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actual_unit_price"?: number | null,"budget_item_id"?: string | null,"church_id": string,"created_at"?: string,"event_id": string,"id"?: string,"name": string,"notes"?: string | null,"owner_id"?: string | null,"planned_unit_price"?: number | null,"purchase_date"?: string | null,"quantity_purchased"?: number,"quantity_required"?: number,"status"?: Database["public"]['Enums']["procurement_status"],"supplier_id"?: string | null,"unit"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "actual_unit_price"?: number | null,"budget_item_id"?: string | null,"church_id"?: string,"created_at"?: string,"event_id"?: string,"id"?: string,"name"?: string,"notes"?: string | null,"owner_id"?: string | null,"planned_unit_price"?: number | null,"purchase_date"?: string | null,"quantity_purchased"?: number,"quantity_required"?: number,"status"?: Database["public"]['Enums']["procurement_status"],"supplier_id"?: string | null,"unit"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "procurement_items_budget_item_id_church_id_fkey"
      columns: ["budget_item_id","church_id"]
isOneToOne: false
      referencedRelation: "budget_items"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "procurement_items_event_id_church_id_fkey"
      columns: ["event_id","church_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "procurement_items_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "procurement_items_supplier_id_church_id_fkey"
      columns: ["supplier_id","church_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id","church_id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "active_church_id": string | null,"avatar_url": string | null,"created_at": string,"email": string,"full_name": string,"id": string,"is_super_admin": boolean,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active_church_id"?: string | null,"avatar_url"?: string | null,"created_at"?: string,"email": string,"full_name"?: string,"id": string,"is_super_admin"?: boolean,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "active_church_id"?: string | null,"avatar_url"?: string | null,"created_at"?: string,"email"?: string,"full_name"?: string,"id"?: string,"is_super_admin"?: boolean,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_active_church_id_fkey"
      columns: ["active_church_id"]
isOneToOne: false
      referencedRelation: "churches"
      referencedColumns: ["id"]
    }
                  ]
                },"roles": {
                  Row: {
                    "church_id": string,"created_at": string,"description": string | null,"id": string,"is_system": boolean,"key": string,"name": string,"permissions": (string)[],"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"created_at"?: string,"description"?: string | null,"id"?: string,"is_system"?: boolean,"key": string,"name": string,"permissions"?: (string)[],"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "church_id"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"is_system"?: boolean,"key"?: string,"name"?: string,"permissions"?: (string)[],"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "roles_church_id_fkey"
      columns: ["church_id"]
isOneToOne: false
      referencedRelation: "churches"
      referencedColumns: ["id"]
    }
                  ]
                },"suppliers": {
                  Row: {
                    "address": string | null,"church_id": string,"contact_person": string | null,"created_at": string,"email": string | null,"id": string,"is_active": boolean,"name": string,"notes": string | null,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"church_id": string,"contact_person"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"notes"?: string | null,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"church_id"?: string,"contact_person"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"notes"?: string | null,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "suppliers_church_id_fkey"
      columns: ["church_id"]
isOneToOne: false
      referencedRelation: "churches"
      referencedColumns: ["id"]
    }
                  ]
                },"task_assignments": {
                  Row: {
                    "assigned_by": string | null,"church_id": string,"created_at": string,"task_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_by"?: string | null,"church_id": string,"created_at"?: string,"task_id": string,"user_id": string
                  }
                  Update: {
                    "assigned_by"?: string | null,"church_id"?: string,"created_at"?: string,"task_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_assignments_assigned_by_fkey"
      columns: ["assigned_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_assignments_task_id_church_id_fkey"
      columns: ["task_id","church_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "task_assignments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"task_dependencies": {
                  Row: {
                    "church_id": string,"created_at": string,"depends_on_task_id": string,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"created_at"?: string,"depends_on_task_id": string,"task_id": string
                  }
                  Update: {
                    "church_id"?: string,"created_at"?: string,"depends_on_task_id"?: string,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_dependencies_depends_on_task_id_church_id_fkey"
      columns: ["depends_on_task_id","church_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "task_dependencies_task_id_church_id_fkey"
      columns: ["task_id","church_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id","church_id"]
    }
                  ]
                },"tasks": {
                  Row: {
                    "church_id": string,"completed_at": string | null,"created_at": string,"created_by": string | null,"department_id": string | null,"description": string | null,"due_date": string | null,"event_id": string | null,"id": string,"notes": string | null,"offset_days": number | null,"owner_id": string | null,"priority": Database["public"]['Enums']["priority_level"],"sort_order": number,"start_date": string | null,"status": Database["public"]['Enums']["task_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"department_id"?: string | null,"description"?: string | null,"due_date"?: string | null,"event_id"?: string | null,"id"?: string,"notes"?: string | null,"offset_days"?: number | null,"owner_id"?: string | null,"priority"?: Database["public"]['Enums']["priority_level"],"sort_order"?: number,"start_date"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "church_id"?: string,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"department_id"?: string | null,"description"?: string | null,"due_date"?: string | null,"event_id"?: string | null,"id"?: string,"notes"?: string | null,"offset_days"?: number | null,"owner_id"?: string | null,"priority"?: Database["public"]['Enums']["priority_level"],"sort_order"?: number,"start_date"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_church_id_fkey"
      columns: ["church_id"]
isOneToOne: false
      referencedRelation: "churches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_department_id_church_id_fkey"
      columns: ["department_id","church_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "tasks_event_id_church_id_fkey"
      columns: ["event_id","church_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id","church_id"]
    },{
      foreignKeyName: "tasks_owner_id_fkey"
      columns: ["owner_id"]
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
            "apply_template_budget_categories":
{ Args: { "p_event_id": string,"p_template_id": string }; Returns: number
                           },
"apply_template_categories_internal":
{ Args: { "p_event_id": string,"p_template_id": string }; Returns: number
                           },
"budget_is_locked":
{ Args: { "p_event_id": string }; Returns: boolean
                           },
"claim_invitations":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"create_church":
{ Args: { "p_contact_email"?: string,"p_contact_phone"?: string,"p_currency"?: string,"p_location"?: string,"p_name": string }; Returns: string
                           },
"dashboard_summary":
{ Args: { "p_church_id": string,"p_from": string,"p_to": string }; Returns: Json
                           },
"decide_budget_approval":
{ Args: { "p_approval_id": string,"p_notes"?: string,"p_status": string }; Returns: undefined
                           },
"format_amount":
{ Args: { "p_amount": number,"p_church_id": string }; Returns: string
                           },
"has_church_permission":
{ Args: { "p_church_id": string,"p_permission": string }; Returns: boolean
                           },
"invite_member":
{ Args: { "p_church_id": string,"p_email": string,"p_role_key": string }; Returns: {
              "church_id": string,
"created_at": string,
"id": string,
"invited_by": string | null,
"invited_email": string | null,
"joined_at": string | null,
"role_id": string,
"status": Database["public"]['Enums']["member_status"],
"title": string | null,
"updated_at": string,
"user_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "church_members"
        isOneToOne: true
        isSetofReturn: false
      } },
"is_church_member":
{ Args: { "p_church_id": string }; Returns: boolean
                           },
"is_super_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"reorder_budget_categories":
{ Args: { "p_category_ids": (string)[],"p_church_id": string }; Returns: undefined
                           },
"reorder_budget_items":
{ Args: { "p_event_id": string,"p_item_ids": (string)[] }; Returns: undefined
                           },
"reorder_event_budget_categories":
{ Args: { "p_category_ids": (string)[],"p_event_id": string }; Returns: undefined
                           },
"request_budget_approval":
{ Args: { "p_event_id": string,"p_notes"?: string }; Returns: string
                           },
"save_event":
{ Args: { "p_church_id": string,"p_event": Json,"p_event_id"?: string,"p_requirements"?: Json }; Returns: string
                           },
"set_event_budget_settings":
{ Args: { "p_contingency_pct": number,"p_currency": string,"p_event_id": string }; Returns: undefined
                           },
"shares_church_with":
{ Args: { "p_user_id": string }; Returns: boolean
                           }
          }
          Enums: {
            "approval_status": "pending"|"approved"|"rejected","budget_item_status": "draft"|"proposed"|"approved"|"rejected","event_status": "draft"|"planning"|"awaiting_approval"|"approved"|"in_progress"|"completed"|"cancelled","event_type": "sunday_service"|"conference"|"seminar"|"crusade"|"youth_event"|"choir_event"|"wedding"|"funeral"|"retreat"|"prayer_meeting"|"overnight_prayer"|"anniversary"|"mission_trip"|"outreach"|"baptism"|"fundraising"|"custom","member_status": "invited"|"active"|"disabled","price_source": "user_entered"|"catalog"|"estimate","priority_level": "low"|"medium"|"high"|"critical","procurement_status": "not_purchased"|"requested"|"awaiting_approval"|"approved"|"purchased"|"delivered"|"cancelled","task_status": "not_started"|"in_progress"|"waiting"|"completed"|"cancelled"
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
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "approval_status": ["pending", "approved", "rejected"],"budget_item_status": ["draft", "proposed", "approved", "rejected"],"event_status": ["draft", "planning", "awaiting_approval", "approved", "in_progress", "completed", "cancelled"],"event_type": ["sunday_service", "conference", "seminar", "crusade", "youth_event", "choir_event", "wedding", "funeral", "retreat", "prayer_meeting", "overnight_prayer", "anniversary", "mission_trip", "outreach", "baptism", "fundraising", "custom"],"member_status": ["invited", "active", "disabled"],"price_source": ["user_entered", "catalog", "estimate"],"priority_level": ["low", "medium", "high", "critical"],"procurement_status": ["not_purchased", "requested", "awaiting_approval", "approved", "purchased", "delivered", "cancelled"],"task_status": ["not_started", "in_progress", "waiting", "completed", "cancelled"]
          }
        }
} as const
