export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      article_comments: {
        Row: {
          article_id: string;
          body: string;
          created_at: string;
          display_name: string;
          hidden_at: string | null;
          hidden_by: string | null;
          hide_reason: string | null;
          id: string;
          is_seed: boolean;
          user_id: string | null;
        };
        Insert: {
          article_id: string;
          body: string;
          created_at?: string;
          display_name: string;
          hidden_at?: string | null;
          hidden_by?: string | null;
          hide_reason?: string | null;
          id?: string;
          is_seed?: boolean;
          user_id?: string | null;
        };
        Update: {
          article_id?: string;
          body?: string;
          created_at?: string;
          display_name?: string;
          hidden_at?: string | null;
          hidden_by?: string | null;
          hide_reason?: string | null;
          id?: string;
          is_seed?: boolean;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "article_comments_article_id_fkey";
            columns: ["article_id"];
            isOneToOne: false;
            referencedRelation: "articles";
            referencedColumns: ["id"];
          },
        ];
      };
      team_notification_reads: {
        Row: { notification_id: string; read_at: string; user_id: string };
        Insert: { notification_id: string; read_at?: string; user_id: string };
        Update: { notification_id?: string; read_at?: string; user_id?: string };
        Relationships: [
          {
            foreignKeyName: "team_notification_reads_notification_id_fkey";
            columns: ["notification_id"];
            isOneToOne: false;
            referencedRelation: "team_notifications";
            referencedColumns: ["id"];
          },
        ];
      };
      billing_accounts: {
        Row: {
          amount_text: string;
          beneficiary: string;
          id: string;
          name: string;
          payment_kind: string;
          payment_note: string;
          payment_url: string | null;
          position: number;
          provider: string;
          schedule_text: string;
          slug: string;
          status: string;
          status_reason: string | null;
          updated_at: string;
          updated_by: string | null;
          recur_kind: string | null;
          recur_n: number | null;
          anchor_date: string | null;
        };
        Insert: {
          recur_kind?: string | null;
          recur_n?: number | null;
          anchor_date?: string | null;
          amount_text?: string;
          beneficiary?: string;
          id?: string;
          name: string;
          payment_kind?: string;
          payment_note?: string;
          payment_url?: string | null;
          position?: number;
          provider: string;
          schedule_text?: string;
          slug: string;
          status?: string;
          status_reason?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          recur_kind?: string | null;
          recur_n?: number | null;
          anchor_date?: string | null;
          amount_text?: string;
          beneficiary?: string;
          id?: string;
          name?: string;
          payment_kind?: string;
          payment_note?: string;
          payment_url?: string | null;
          position?: number;
          provider?: string;
          schedule_text?: string;
          slug?: string;
          status?: string;
          status_reason?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      billing_payments: {
        Row: {
          account_id: string;
          amount_cents: number | null;
          created_at: string;
          currency: string;
          id: string;
          item_name: string | null;
          provider: string;
          provider_payment_id: string;
          status: string;
        };
        Insert: {
          account_id: string;
          amount_cents?: number | null;
          created_at?: string;
          currency?: string;
          id?: string;
          item_name?: string | null;
          provider?: string;
          provider_payment_id: string;
          status: string;
        };
        Update: {
          account_id?: string;
          amount_cents?: number | null;
          created_at?: string;
          currency?: string;
          id?: string;
          item_name?: string | null;
          provider?: string;
          provider_payment_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "billing_payments_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "billing_accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      commerce_suspensions: {
        Row: {
          billing_account_id: string | null;
          id: string;
          reason: string;
          resumed_at: string | null;
          resumed_by: string | null;
          resumed_payment_id: string | null;
          resumed_via: string | null;
          suspended_at: string;
          suspended_by: string | null;
        };
        Insert: {
          billing_account_id?: string | null;
          id?: string;
          reason: string;
          resumed_at?: string | null;
          resumed_by?: string | null;
          resumed_payment_id?: string | null;
          resumed_via?: string | null;
          suspended_at?: string;
          suspended_by?: string | null;
        };
        Update: {
          billing_account_id?: string | null;
          id?: string;
          reason?: string;
          resumed_at?: string | null;
          resumed_by?: string | null;
          resumed_payment_id?: string | null;
          resumed_via?: string | null;
          suspended_at?: string;
          suspended_by?: string | null;
        };
        Relationships: [];
      };
      team_notifications: {
        Row: {
          store_id: string | null;
          body: string;
          change_at: string | null;
          change_body: string | null;
          change_title: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          kind: string;
          min_role: string;
          pinned: boolean;
          published_at: string | null;
          source_key: string | null;
          alert_count: number | null;
          status: string;
          title: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          store_id?: string | null;
          body: string;
          change_at?: string | null;
          change_body?: string | null;
          change_title?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: string;
          min_role?: string;
          pinned?: boolean;
          published_at?: string | null;
          source_key?: string | null;
          alert_count?: number | null;
          status?: string;
          title: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          store_id?: string | null;
          body?: string;
          change_at?: string | null;
          change_body?: string | null;
          change_title?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: string;
          min_role?: string;
          pinned?: boolean;
          published_at?: string | null;
          source_key?: string | null;
          alert_count?: number | null;
          status?: string;
          title?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      article_likes: {
        Row: {
          article_id: string;
          created_at: string;
          liked: boolean;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          article_id: string;
          created_at?: string;
          liked?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          article_id?: string;
          created_at?: string;
          liked?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "article_likes_article_id_fkey";
            columns: ["article_id"];
            isOneToOne: false;
            referencedRelation: "articles";
            referencedColumns: ["id"];
          },
        ];
      };
      articles: {
        Row: {
          author_name: string | null;
          cover_alt: string | null;
          featured: boolean;
          image_queries: Json;
          inline_images: Json;
          keywords: string[];
          updated_at: string | null;
          body_md: string;
          category: string;
          cover_credit_name: string | null;
          cover_credit_url: string | null;
          cover_image_url: string | null;
          created_at: string;
          excerpt: string;
          id: string;
          published_at: string;
          reading_minutes: number;
          slug: string;
          sources: Json;
          title: string;
        };
        Insert: {
          author_name?: string | null;
          cover_alt?: string | null;
          featured?: boolean;
          image_queries?: Json;
          inline_images?: Json;
          keywords?: string[];
          updated_at?: string | null;
          body_md: string;
          category?: string;
          cover_credit_name?: string | null;
          cover_credit_url?: string | null;
          cover_image_url?: string | null;
          created_at?: string;
          excerpt: string;
          id?: string;
          published_at?: string;
          reading_minutes?: number;
          slug: string;
          sources?: Json;
          title: string;
        };
        Update: {
          author_name?: string | null;
          cover_alt?: string | null;
          featured?: boolean;
          image_queries?: Json;
          inline_images?: Json;
          keywords?: string[];
          updated_at?: string | null;
          body_md?: string;
          category?: string;
          cover_credit_name?: string | null;
          cover_credit_url?: string | null;
          cover_image_url?: string | null;
          created_at?: string;
          excerpt?: string;
          id?: string;
          published_at?: string;
          reading_minutes?: number;
          slug?: string;
          sources?: Json;
          title?: string;
        };
        Relationships: [];
      };
      audit_log: {
        Row: {
          store_id: string | null;
          action: string;
          actor_user_id: string | null;
          created_at: string;
          entity_id: string | null;
          entity_type: string;
          id: number;
          metadata: Json;
          target_user_id: string | null;
        };
        Insert: {
          store_id?: string | null;
          action: string;
          actor_user_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type: string;
          id?: never;
          metadata?: Json;
          target_user_id?: string | null;
        };
        Update: {
          store_id?: string | null;
          action?: string;
          actor_user_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: string;
          id?: never;
          metadata?: Json;
          target_user_id?: string | null;
        };
        Relationships: [];
      };
      catalogue_imports: {
        Row: {
          actor_user_id: string;
          created_at: string;
          file_sha256: string;
          id: string;
          source: string;
          summary: Json;
        };
        Insert: {
          actor_user_id: string;
          created_at?: string;
          file_sha256: string;
          id?: string;
          source: string;
          summary: Json;
        };
        Update: {
          actor_user_id?: string;
          created_at?: string;
          file_sha256?: string;
          id?: string;
          source?: string;
          summary?: Json;
        };
        Relationships: [];
      };
      receipt_settings: {
        Row: {
          address: string;
          default_paper: string;
          email: string | null;
          footer_message: string | null;
          id: boolean;
          legal_name: string;
          licence_lines: string[];
          phone: string | null;
          registration_number: string | null;
          returns_policy: string | null;
          trading_name: string;
          updated_at: string;
          updated_by: string | null;
          vat_number: string | null;
          vat_rate: number;
          vat_registered: boolean;
        };
        Insert: {
          address: string;
          default_paper?: string;
          email?: string | null;
          footer_message?: string | null;
          id?: boolean;
          legal_name: string;
          licence_lines?: string[];
          phone?: string | null;
          registration_number?: string | null;
          returns_policy?: string | null;
          trading_name: string;
          updated_at?: string;
          updated_by?: string | null;
          vat_number?: string | null;
          vat_rate?: number;
          vat_registered?: boolean;
        };
        Update: {
          address?: string;
          default_paper?: string;
          email?: string | null;
          footer_message?: string | null;
          id?: boolean;
          legal_name?: string;
          licence_lines?: string[];
          phone?: string | null;
          registration_number?: string | null;
          returns_policy?: string | null;
          trading_name?: string;
          updated_at?: string;
          updated_by?: string | null;
          vat_number?: string | null;
          vat_rate?: number;
          vat_registered?: boolean;
        };
        Relationships: [];
      };
      pos_receipt_meta: {
        Row: {
          cash_received: number | null;
          created_at: string;
          created_by: string;
          sale_id: string;
        };
        Insert: {
          cash_received?: number | null;
          created_at?: string;
          created_by: string;
          sale_id: string;
        };
        Update: {
          cash_received?: number | null;
          created_at?: string;
          created_by?: string;
          sale_id?: string;
        };
        Relationships: [];
      };
      pos_receipt_sends: {
        Row: {
          actor_user_id: string;
          created_at: string;
          email: string;
          id: string;
          provider_message_id: string | null;
          sale_id: string;
        };
        Insert: {
          actor_user_id: string;
          created_at?: string;
          email: string;
          id?: string;
          provider_message_id?: string | null;
          sale_id: string;
        };
        Update: {
          actor_user_id?: string;
          created_at?: string;
          email?: string;
          id?: string;
          provider_message_id?: string | null;
          sale_id?: string;
        };
        Relationships: [];
      };
      chat_rate_limits: {
        Row: {
          request_count: number;
          session_id: string;
          total_count: number;
          updated_at: string;
          window_start: string;
        };
        Insert: {
          request_count?: number;
          session_id: string;
          total_count?: number;
          updated_at?: string;
          window_start?: string;
        };
        Update: {
          request_count?: number;
          session_id?: string;
          total_count?: number;
          updated_at?: string;
          window_start?: string;
        };
        Relationships: [];
      };
      newsroom_job_state: {
        Row: {
          id: string;
          last_error: string | null;
          last_run_at: string | null;
          lease_until: string | null;
          paused_at: string | null;
          paused_reason: string | null;
        };
        Insert: {
          id: string;
          last_error?: string | null;
          last_run_at?: string | null;
          lease_until?: string | null;
          paused_at?: string | null;
          paused_reason?: string | null;
        };
        Update: {
          id?: string;
          last_error?: string | null;
          last_run_at?: string | null;
          lease_until?: string | null;
          paused_at?: string | null;
          paused_reason?: string | null;
        };
        Relationships: [];
      };
      inventory_batches: {
        Row: {
          qty_on_hand: number;
          qty_held: number;
          batch_code: string;
          created_at: string;
          created_by: string | null;
          expires_at: string | null;
          id: string;
          notes: string | null;
          product_id: string;
          received_at: string;
          store_id: string;
          unit_cost_rand: number | null;
        };
        Insert: {
          qty_on_hand?: number;
          qty_held?: number;
          batch_code: string;
          created_at?: string;
          created_by?: string | null;
          expires_at?: string | null;
          id?: string;
          notes?: string | null;
          product_id: string;
          received_at?: string;
          store_id?: string;
          unit_cost_rand?: number | null;
        };
        Update: {
          qty_on_hand?: number;
          qty_held?: number;
          batch_code?: string;
          created_at?: string;
          created_by?: string | null;
          expires_at?: string | null;
          id?: string;
          notes?: string | null;
          product_id?: string;
          received_at?: string;
          store_id?: string;
          unit_cost_rand?: number | null;
        };
        Relationships: [];
      };
      inventory_ledger: {
        Row: {
          movement_type: string;
          actor_user_id: string | null;
          batch_id: string;
          created_at: string;
          id: string;
          product_id: string;
          quantity_delta: number;
          reason: string;
          reference_id: string | null;
          reference_type: string | null;
        };
        Insert: {
          movement_type: string;
          actor_user_id?: string | null;
          batch_id: string;
          created_at?: string;
          id?: string;
          product_id: string;
          quantity_delta: number;
          reason: string;
          reference_id?: string | null;
          reference_type?: string | null;
        };
        Update: {
          movement_type?: string;
          actor_user_id?: string | null;
          batch_id?: string;
          created_at?: string;
          id?: string;
          product_id?: string;
          quantity_delta?: number;
          reason?: string;
          reference_id?: string | null;
          reference_type?: string | null;
        };
        Relationships: [];
      };
      order_status_history: {
        Row: {
          actor_user_id: string | null;
          created_at: string;
          from_status: string | null;
          id: string;
          note: string | null;
          order_id: string;
          to_status: string;
        };
        Insert: {
          actor_user_id?: string | null;
          created_at?: string;
          from_status?: string | null;
          id?: string;
          note?: string | null;
          order_id: string;
          to_status: string;
        };
        Update: {
          actor_user_id?: string | null;
          created_at?: string;
          from_status?: string | null;
          id?: string;
          note?: string | null;
          order_id?: string;
          to_status?: string;
        };
        Relationships: [];
      };
      product_price_history: {
        Row: {
          changed_by: string | null;
          created_at: string;
          effective_from: string;
          effective_to: string | null;
          id: string;
          price_rand: number;
          product_id: string;
        };
        Insert: {
          changed_by?: string | null;
          created_at?: string;
          effective_from?: string;
          effective_to?: string | null;
          id?: string;
          price_rand: number;
          product_id: string;
        };
        Update: {
          changed_by?: string | null;
          created_at?: string;
          effective_from?: string;
          effective_to?: string | null;
          id?: string;
          price_rand?: number;
          product_id?: string;
        };
        Relationships: [];
      };
      // <m3-tables>
      stores: {
        Row: {
          address: string | null;
          code: string;
          created_at: string;
          hours: string | null;
          id: string;
          is_active: boolean;
          is_default: boolean;
          name: string;
          phone: string | null;
          sort_order: number;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          address?: string | null;
          code: string;
          hours?: string | null;
          id?: string;
          is_active?: boolean;
          is_default?: boolean;
          name: string;
          phone?: string | null;
          sort_order?: number;
        };
        Update: {
          address?: string | null;
          code?: string;
          hours?: string | null;
          is_active?: boolean;
          name?: string;
          phone?: string | null;
          sort_order?: number;
        };
        Relationships: [];
      };
      cash_drawers: {
        Row: {
          store_id: string;
          created_at: string;
          id: string;
          is_active: boolean;
          location: string | null;
          name: string;
        };
        Insert: {
          store_id?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          location?: string | null;
          name: string;
        };
        Update: {
          store_id?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          location?: string | null;
          name?: string;
        };
        Relationships: [];
      };
      loyalty_ledger: {
        Row: {
          created_at: string;
          id: string;
          points: number;
          sale_id: string | null;
          source_id: string;
          source_type: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          points: number;
          sale_id?: string | null;
          source_id: string;
          source_type: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          points?: number;
          sale_id?: string | null;
          source_id?: string;
          source_type?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      operation_idempotency: {
        Row: {
          created_at: string;
          key: string;
          request_hash: string;
          response: Json | null;
          scope: string;
        };
        Insert: {
          created_at?: string;
          key: string;
          request_hash: string;
          response?: Json | null;
          scope: string;
        };
        Update: {
          created_at?: string;
          key?: string;
          request_hash?: string;
          response?: Json | null;
          scope?: string;
        };
        Relationships: [];
      };
      payment_events: {
        Row: {
          amount: number | null;
          created_at: string;
          id: string;
          order_id: string | null;
          outcome: string;
          provider: string;
          provider_event_id: string;
        };
        Insert: {
          amount?: number | null;
          created_at?: string;
          id?: string;
          order_id?: string | null;
          outcome: string;
          provider: string;
          provider_event_id: string;
        };
        Update: {
          amount?: number | null;
          created_at?: string;
          id?: string;
          order_id?: string | null;
          outcome?: string;
          provider?: string;
          provider_event_id?: string;
        };
        Relationships: [];
      };
      pos_refund_items: {
        Row: {
          id: string;
          quantity: number;
          refund_id: string;
          sale_item_id: string;
        };
        Insert: {
          id?: string;
          quantity: number;
          refund_id: string;
          sale_item_id: string;
        };
        Update: {
          id?: string;
          quantity?: number;
          refund_id?: string;
          sale_item_id?: string;
        };
        Relationships: [];
      };
      pos_refund_payouts: {
        Row: {
          amount: number;
          id: string;
          method: string;
          reference: string | null;
          refund_id: string;
        };
        Insert: {
          amount: number;
          id?: string;
          method: string;
          reference?: string | null;
          refund_id: string;
        };
        Update: {
          amount?: number;
          id?: string;
          method?: string;
          reference?: string | null;
          refund_id?: string;
        };
        Relationships: [];
      };
      pos_refunds: {
        Row: {
          actor_user_id: string;
          amount: number;
          created_at: string;
          id: string;
          idempotency_key: string;
          reason: string;
          restocked: boolean;
          sale_id: string;
          session_id: string;
        };
        Insert: {
          actor_user_id: string;
          amount: number;
          created_at?: string;
          id?: string;
          idempotency_key: string;
          reason: string;
          restocked: boolean;
          sale_id: string;
          session_id: string;
        };
        Update: {
          actor_user_id?: string;
          amount?: number;
          created_at?: string;
          id?: string;
          idempotency_key?: string;
          reason?: string;
          restocked?: boolean;
          sale_id?: string;
          session_id?: string;
        };
        Relationships: [];
      };
      pos_sale_items: {
        Row: {
          is_custom: boolean;
          id: string;
          line_discount_rand: number;
          order_discount_rand: number;
          line_total: number;
          product_id: string;
          product_name: string;
          quantity: number;
          refunded_quantity: number;
          sale_id: string;
          unit_price_rand: number;
        };
        Insert: {
          is_custom?: boolean;
          id?: string;
          line_discount_rand?: number;
          order_discount_rand?: number;
          line_total: number;
          product_id: string;
          product_name: string;
          quantity: number;
          refunded_quantity?: number;
          sale_id: string;
          unit_price_rand: number;
        };
        Update: {
          is_custom?: boolean;
          id?: string;
          line_discount_rand?: number;
          order_discount_rand?: number;
          line_total?: number;
          product_id?: string;
          product_name?: string;
          quantity?: number;
          refunded_quantity?: number;
          sale_id?: string;
          unit_price_rand?: number;
        };
        Relationships: [];
      };
      pos_sales: {
        Row: {
          store_id: string;
          cashier_id: string;
          created_at: string;
          customer_id: string | null;
          discount_reason: string | null;
          discount_rand: number;
          id: string;
          idempotency_key: string;
          receipt_number: string;
          session_id: string;
          status: string;
          subtotal: number;
          total: number;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
          staff_discount_rand: number;
          staff_purchase: boolean;
        };
        Insert: {
          store_id?: string;
          cashier_id: string;
          created_at?: string;
          customer_id?: string | null;
          discount_reason?: string | null;
          discount_rand?: number;
          id?: string;
          idempotency_key: string;
          receipt_number: string;
          session_id: string;
          status?: string;
          subtotal: number;
          total: number;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
          staff_discount_rand?: number;
          staff_purchase?: boolean;
        };
        Update: {
          store_id?: string;
          cashier_id?: string;
          created_at?: string;
          customer_id?: string | null;
          discount_reason?: string | null;
          discount_rand?: number;
          id?: string;
          idempotency_key?: string;
          receipt_number?: string;
          session_id?: string;
          status?: string;
          subtotal?: number;
          total?: number;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
          staff_discount_rand?: number;
          staff_purchase?: boolean;
        };
        Relationships: [];
      };
      pos_session_expenses: {
        Row: {
          amount: number;
          category: string;
          created_at: string;
          created_by: string;
          description: string;
          id: string;
          session_id: string;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        Insert: {
          amount: number;
          category: string;
          created_at?: string;
          created_by: string;
          description: string;
          id?: string;
          session_id: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Update: {
          amount?: number;
          category?: string;
          created_at?: string;
          created_by?: string;
          description?: string;
          id?: string;
          session_id?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "pos_session_expenses_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "pos_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      pos_sessions: {
        Row: {
          actual_cash: number | null;
          approval_note: string | null;
          approval_status: string;
          cash_deposited: number | null;
          cash_refunds: number | null;
          cash_sales: number | null;
          discounts_total: number | null;
          expenses_total: number | null;
          float_carried: number | null;
          approved_at: string | null;
          approved_by: string | null;
          close_note: string | null;
          closed_at: string | null;
          closed_by: string | null;
          drawer_id: string;
          expected_cash: number | null;
          id: string;
          opened_at: string;
          opened_by: string;
          opening_float: number;
          sales_count: number | null;
          status: string;
          tender_totals: Json | null;
          variance: number | null;
        };
        Insert: {
          actual_cash?: number | null;
          approval_note?: string | null;
          approval_status?: string;
          cash_deposited?: number | null;
          cash_refunds?: number | null;
          cash_sales?: number | null;
          discounts_total?: number | null;
          expenses_total?: number | null;
          float_carried?: number | null;
          approved_at?: string | null;
          approved_by?: string | null;
          close_note?: string | null;
          closed_at?: string | null;
          closed_by?: string | null;
          drawer_id: string;
          expected_cash?: number | null;
          id?: string;
          opened_at?: string;
          opened_by: string;
          opening_float: number;
          sales_count?: number | null;
          status?: string;
          tender_totals?: Json | null;
          variance?: number | null;
        };
        Update: {
          actual_cash?: number | null;
          approval_note?: string | null;
          approval_status?: string;
          cash_deposited?: number | null;
          cash_refunds?: number | null;
          cash_sales?: number | null;
          discounts_total?: number | null;
          expenses_total?: number | null;
          float_carried?: number | null;
          approved_at?: string | null;
          approved_by?: string | null;
          close_note?: string | null;
          closed_at?: string | null;
          closed_by?: string | null;
          drawer_id?: string;
          expected_cash?: number | null;
          id?: string;
          opened_at?: string;
          opened_by?: string;
          opening_float?: number;
          sales_count?: number | null;
          status?: string;
          tender_totals?: Json | null;
          variance?: number | null;
        };
        Relationships: [];
      };
      pos_tenders: {
        Row: {
          amount: number;
          created_at: string;
          id: string;
          method: string;
          reference: string | null;
          sale_id: string;
        };
        Insert: {
          amount: number;
          created_at?: string;
          id?: string;
          method: string;
          reference?: string | null;
          sale_id: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          id?: string;
          method?: string;
          reference?: string | null;
          sale_id?: string;
        };
        Relationships: [];
      };
      stock_reservations: {
        Row: {
          batch_id: string;
          created_at: string;
          expires_at: string;
          id: string;
          order_id: string;
          order_item_id: string;
          product_id: string;
          quantity: number;
          resolved_at: string | null;
          status: string;
        };
        Insert: {
          batch_id: string;
          created_at?: string;
          expires_at: string;
          id?: string;
          order_id: string;
          order_item_id: string;
          product_id: string;
          quantity: number;
          resolved_at?: string | null;
          status?: string;
        };
        Update: {
          batch_id?: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          order_id?: string;
          order_item_id?: string;
          product_id?: string;
          quantity?: number;
          resolved_at?: string | null;
          status?: string;
        };
        Relationships: [];
      };
      product_store_prices: {
        Row: {
          price_rand: number;
          product_id: string;
          store_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          price_rand: number;
          product_id: string;
          store_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          price_rand?: number;
          product_id?: string;
          store_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      stock_takes: {
        Row: {
          category: string | null;
          closed_at: string | null;
          closed_by: string | null;
          id: string;
          note: string | null;
          started_at: string;
          started_by: string;
          status: string;
          store_id: string;
        };
        Insert: {
          category?: string | null;
          closed_at?: string | null;
          closed_by?: string | null;
          id?: string;
          note?: string | null;
          started_at?: string;
          started_by: string;
          status?: string;
          store_id: string;
        };
        Update: {
          category?: string | null;
          closed_at?: string | null;
          closed_by?: string | null;
          id?: string;
          note?: string | null;
          started_at?: string;
          started_by?: string;
          status?: string;
          store_id?: string;
        };
        Relationships: [];
      };
      stock_take_lines: {
        Row: {
          counted_at: string;
          counted_by: string;
          counted_qty: number;
          expected_at_count: number;
          posted_delta: number | null;
          product_id: string;
          stock_take_id: string;
        };
        Insert: {
          counted_at?: string;
          counted_by: string;
          counted_qty: number;
          expected_at_count: number;
          posted_delta?: number | null;
          product_id: string;
          stock_take_id: string;
        };
        Update: {
          counted_at?: string;
          counted_by?: string;
          counted_qty?: number;
          expected_at_count?: number;
          posted_delta?: number | null;
          product_id?: string;
          stock_take_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stock_take_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_take_lines_stock_take_id_fkey";
            columns: ["stock_take_id"];
            isOneToOne: false;
            referencedRelation: "stock_takes";
            referencedColumns: ["id"];
          },
        ];
      };
      // </m3-tables>
      // <m5-tables>
      ai_usage_counters: {
        Row: {
          bucket: string;
          count: number;
          expires_at: string;
          updated_at: string;
        };
        Insert: {
          bucket: string;
          count?: number;
          expires_at: string;
          updated_at?: string;
        };
        Update: {
          bucket?: string;
          count?: number;
          expires_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      contact_submissions: {
        Row: {
          created_at: string;
          email: string;
          id: string;
          ip_hash: string | null;
          message: string;
          name: string;
          status: string;
          subject: string;
        };
        Insert: {
          created_at?: string;
          email: string;
          id?: string;
          ip_hash?: string | null;
          message: string;
          name: string;
          status?: string;
          subject: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          id?: string;
          ip_hash?: string | null;
          message?: string;
          name?: string;
          status?: string;
          subject?: string;
        };
        Relationships: [];
      };
      newsletter_subscribers: {
        Row: {
          consent_at: string;
          consent_source: string;
          created_at: string;
          email: string;
          id: string;
          ip_hash: string | null;
          unsubscribe_token: string;
          unsubscribed_at: string | null;
        };
        Insert: {
          consent_at?: string;
          consent_source?: string;
          created_at?: string;
          email: string;
          id?: string;
          ip_hash?: string | null;
          unsubscribe_token?: string;
          unsubscribed_at?: string | null;
        };
        Update: {
          consent_at?: string;
          consent_source?: string;
          created_at?: string;
          email?: string;
          id?: string;
          ip_hash?: string | null;
          unsubscribe_token?: string;
          unsubscribed_at?: string | null;
        };
        Relationships: [];
      };
      fx_rates: {
        Row: {
          base_currency: string;
          created_at: string;
          id: string;
          quote_currency: string;
          rate: number;
          set_by: string | null;
          source: string;
          valid_until: string;
        };
        Insert: {
          base_currency: string;
          created_at?: string;
          id?: string;
          quote_currency: string;
          rate: number;
          set_by?: string | null;
          source: string;
          valid_until: string;
        };
        Update: {
          base_currency?: string;
          created_at?: string;
          id?: string;
          quote_currency?: string;
          rate?: number;
          set_by?: string | null;
          source?: string;
          valid_until?: string;
        };
        Relationships: [];
      };
      notification_events: {
        Row: {
          attempts: number;
          category: string;
          channel: string;
          created_at: string;
          data: Json;
          dedupe_key: string;
          id: string;
          last_error: string | null;
          locked_until: string | null;
          max_attempts: number;
          next_attempt_at: string;
          priority: number;
          provider_message_id: string | null;
          recipient: string;
          recipient_user_id: string | null;
          sent_at: string | null;
          status: string;
          template: string;
        };
        Insert: {
          attempts?: number;
          category?: string;
          channel: string;
          created_at?: string;
          data?: Json;
          dedupe_key: string;
          id?: string;
          last_error?: string | null;
          locked_until?: string | null;
          max_attempts?: number;
          next_attempt_at?: string;
          priority?: number;
          provider_message_id?: string | null;
          recipient: string;
          recipient_user_id?: string | null;
          sent_at?: string | null;
          status?: string;
          template: string;
        };
        Update: {
          attempts?: number;
          category?: string;
          channel?: string;
          created_at?: string;
          data?: Json;
          dedupe_key?: string;
          id?: string;
          last_error?: string | null;
          locked_until?: string | null;
          max_attempts?: number;
          next_attempt_at?: string;
          priority?: number;
          provider_message_id?: string | null;
          recipient?: string;
          recipient_user_id?: string | null;
          sent_at?: string | null;
          status?: string;
          template?: string;
        };
        Relationships: [];
      };
      payment_settings: {
        Row: {
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: Json;
        };
        Insert: {
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value: Json;
        };
        Update: {
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: Json;
        };
        Relationships: [];
      };
      payment_transactions: {
        Row: {
          approved_by: string | null;
          completed_at: string | null;
          created_at: string;
          created_by: string | null;
          expected_amount: number;
          expected_currency: string;
          expected_merchant_id: string | null;
          expires_at: string;
          failure_reason: string | null;
          fx_rate: number | null;
          id: string;
          idempotency_key: string | null;
          meta: Json;
          mode: string;
          order_id: string;
          order_total_rand: number;
          provider: string;
          provider_payment_id: string | null;
          provider_ref: string | null;
          received_amount: number | null;
          received_currency: string | null;
          redirect_url: string | null;
          status: string;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          approved_by?: string | null;
          completed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          expected_amount: number;
          expected_currency: string;
          expected_merchant_id?: string | null;
          expires_at?: string;
          failure_reason?: string | null;
          fx_rate?: number | null;
          id?: string;
          idempotency_key?: string | null;
          meta?: Json;
          mode?: string;
          order_id: string;
          order_total_rand: number;
          provider: string;
          provider_payment_id?: string | null;
          provider_ref?: string | null;
          received_amount?: number | null;
          received_currency?: string | null;
          redirect_url?: string | null;
          status?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          approved_by?: string | null;
          completed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          expected_amount?: number;
          expected_currency?: string;
          expected_merchant_id?: string | null;
          expires_at?: string;
          failure_reason?: string | null;
          fx_rate?: number | null;
          id?: string;
          idempotency_key?: string | null;
          meta?: Json;
          mode?: string;
          order_id?: string;
          order_total_rand?: number;
          provider?: string;
          provider_payment_id?: string | null;
          provider_ref?: string | null;
          received_amount?: number | null;
          received_currency?: string | null;
          redirect_url?: string | null;
          status?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "payment_transactions_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      webhook_events: {
        Row: {
          event_key: string;
          event_type: string;
          id: string;
          mode: string | null;
          outcome: string | null;
          payload: Json;
          processed_at: string | null;
          provider: string;
          received_at: string;
          status: string;
          transaction_id: string | null;
        };
        Insert: {
          event_key: string;
          event_type: string;
          id?: string;
          mode?: string | null;
          outcome?: string | null;
          payload: Json;
          processed_at?: string | null;
          provider: string;
          received_at?: string;
          status?: string;
          transaction_id?: string | null;
        };
        Update: {
          event_key?: string;
          event_type?: string;
          id?: string;
          mode?: string | null;
          outcome?: string | null;
          payload?: Json;
          processed_at?: string | null;
          provider?: string;
          received_at?: string;
          status?: string;
          transaction_id?: string | null;
        };
        Relationships: [];
      };
      webhook_rejections: {
        Row: {
          event_key_hint: string | null;
          id: number;
          provider: string;
          reason: string;
          received_at: string;
          source_ip_hash: string | null;
        };
        Insert: {
          event_key_hint?: string | null;
          id?: number;
          provider: string;
          reason: string;
          received_at?: string;
          source_ip_hash?: string | null;
        };
        Update: {
          event_key_hint?: string | null;
          id?: number;
          provider?: string;
          reason?: string;
          received_at?: string;
          source_ip_hash?: string | null;
        };
        Relationships: [];
      };
      // </m5-tables>
      // <m4-tables>
      addresses: {
        Row: {
          city: string | null;
          country: string;
          created_at: string;
          delivery_notes: string | null;
          id: string;
          is_default: boolean;
          label: string;
          line1: string;
          line2: string | null;
          phone: string | null;
          postal_code: string | null;
          province: string | null;
          recipient_name: string | null;
          suburb: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          city?: string | null;
          country?: string;
          created_at?: string;
          delivery_notes?: string | null;
          id?: string;
          is_default?: boolean;
          label?: string;
          line1: string;
          line2?: string | null;
          phone?: string | null;
          postal_code?: string | null;
          province?: string | null;
          recipient_name?: string | null;
          suburb?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          city?: string | null;
          country?: string;
          created_at?: string;
          delivery_notes?: string | null;
          id?: string;
          is_default?: boolean;
          label?: string;
          line1?: string;
          line2?: string | null;
          phone?: string | null;
          postal_code?: string | null;
          province?: string | null;
          recipient_name?: string | null;
          suburb?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      back_in_stock_subscriptions: {
        Row: {
          created_at: string;
          id: string;
          notified_at: string | null;
          product_id: string;
          status: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          notified_at?: string | null;
          product_id: string;
          status?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          notified_at?: string | null;
          product_id?: string;
          status?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      customer_verification: {
        Row: {
          attempt_count: number;
          created_at: string;
          declared_dob: string | null;
          document_expires_on: string | null;
          document_path: string | null;
          document_type: string | null;
          metadata: Json;
          method: string | null;
          provider_reference: string | null;
          rejection_code: string | null;
          rejection_note: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: string;
          submitted_at: string | null;
          updated_at: string;
          user_id: string;
          verified_at: string | null;
          verified_by: string | null;
        };
        Insert: {
          attempt_count?: number;
          created_at?: string;
          declared_dob?: string | null;
          document_expires_on?: string | null;
          document_path?: string | null;
          document_type?: string | null;
          metadata?: Json;
          method?: string | null;
          provider_reference?: string | null;
          rejection_code?: string | null;
          rejection_note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          submitted_at?: string | null;
          updated_at?: string;
          user_id: string;
          verified_at?: string | null;
          verified_by?: string | null;
        };
        Update: {
          attempt_count?: number;
          created_at?: string;
          declared_dob?: string | null;
          document_expires_on?: string | null;
          document_path?: string | null;
          document_type?: string | null;
          metadata?: Json;
          method?: string | null;
          provider_reference?: string | null;
          rejection_code?: string | null;
          rejection_note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          submitted_at?: string | null;
          updated_at?: string;
          user_id?: string;
          verified_at?: string | null;
          verified_by?: string | null;
        };
        Relationships: [];
      };
      email_campaigns: {
        Row: {
          body: string;
          created_at: string;
          created_by: string;
          cta_label: string | null;
          cta_url: string | null;
          headline: string;
          id: string;
          preheader: string | null;
          recipient_count: number | null;
          sent_at: string | null;
          sent_by: string | null;
          status: string;
          subject: string;
          updated_at: string;
          updated_by: string;
        };
        Insert: {
          body: string;
          created_at?: string;
          created_by: string;
          cta_label?: string | null;
          cta_url?: string | null;
          headline: string;
          id?: string;
          preheader?: string | null;
          recipient_count?: number | null;
          sent_at?: string | null;
          sent_by?: string | null;
          status?: string;
          subject: string;
          updated_at?: string;
          updated_by: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          created_by?: string;
          cta_label?: string | null;
          cta_url?: string | null;
          headline?: string;
          id?: string;
          preheader?: string | null;
          recipient_count?: number | null;
          sent_at?: string | null;
          sent_by?: string | null;
          status?: string;
          subject?: string;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [];
      };
      delivery_options: {
        Row: {
          code: string;
          description: string | null;
          fee_rand: number;
          is_active: boolean;
          is_pickup: boolean;
          label: string;
          pickup_address: string | null;
          sort_order: number;
        };
        Insert: {
          code: string;
          description?: string | null;
          fee_rand: number;
          is_active?: boolean;
          is_pickup?: boolean;
          label: string;
          pickup_address?: string | null;
          sort_order?: number;
        };
        Update: {
          code?: string;
          description?: string | null;
          fee_rand?: number;
          is_active?: boolean;
          is_pickup?: boolean;
          label?: string;
          pickup_address?: string | null;
          sort_order?: number;
        };
        Relationships: [];
      };
      loyalty_accounts: {
        Row: {
          created_at: string;
          lifetime_points: number;
          points_balance: number;
          tier_id: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          lifetime_points?: number;
          points_balance?: number;
          tier_id?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          lifetime_points?: number;
          points_balance?: number;
          tier_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      loyalty_rules: {
        Row: {
          code: string;
          description: string;
          updated_at: string;
          value: number;
        };
        Insert: {
          code: string;
          description: string;
          updated_at?: string;
          value: number;
        };
        Update: {
          code?: string;
          description?: string;
          updated_at?: string;
          value?: number;
        };
        Relationships: [];
      };
      loyalty_tiers: {
        Row: {
          code: string;
          id: string;
          is_active: boolean;
          min_lifetime_points: number;
          name: string;
          perks: string[];
          sort_order: number;
        };
        Insert: {
          code: string;
          id?: string;
          is_active?: boolean;
          min_lifetime_points: number;
          name: string;
          perks?: string[];
          sort_order?: number;
        };
        Update: {
          code?: string;
          id?: string;
          is_active?: boolean;
          min_lifetime_points?: number;
          name?: string;
          perks?: string[];
          sort_order?: number;
        };
        Relationships: [];
      };
      loyalty_transactions: {
        Row: {
          balance_after: number;
          created_at: string;
          id: string;
          order_id: string | null;
          points: number;
          pos_sale_id: string | null;
          source_id: string;
          source_type: string;
          txn_type: string;
          user_id: string;
        };
        Insert: {
          balance_after: number;
          created_at?: string;
          id?: string;
          order_id?: string | null;
          points: number;
          pos_sale_id?: string | null;
          source_id: string;
          source_type: string;
          txn_type: string;
          user_id: string;
        };
        Update: {
          balance_after?: number;
          created_at?: string;
          id?: string;
          order_id?: string | null;
          points?: number;
          pos_sale_id?: string | null;
          source_id?: string;
          source_type?: string;
          txn_type?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      wishlist_items: {
        Row: {
          created_at: string;
          product_id: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          product_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          product_id?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      // </m4-tables>
      // <clinical-tables>
      clinical_retention_policy: {
        Row: {
          basis: string;
          confirmed_at: string | null;
          confirmed_by: string | null;
          proposed_min_years: number;
          purge_enabled: boolean;
          record_class: string;
          status: string;
        };
        Insert: {
          basis: string;
          confirmed_at?: string | null;
          confirmed_by?: string | null;
          proposed_min_years: number;
          purge_enabled?: boolean;
          record_class: string;
          status?: string;
        };
        Update: {
          basis?: string;
          confirmed_at?: string | null;
          confirmed_by?: string | null;
          proposed_min_years?: number;
          purge_enabled?: boolean;
          record_class?: string;
          status?: string;
        };
        Relationships: [];
      };
      doctor_patient_assignments: {
        Row: {
          assigned_by: string | null;
          created_at: string;
          doctor_id: string;
          ended_at: string | null;
          ended_by: string | null;
          id: string;
          member_id: string;
          status: string;
        };
        Insert: {
          assigned_by?: string | null;
          created_at?: string;
          doctor_id: string;
          ended_at?: string | null;
          ended_by?: string | null;
          id?: string;
          member_id: string;
          status?: string;
        };
        Update: {
          assigned_by?: string | null;
          created_at?: string;
          doctor_id?: string;
          ended_at?: string | null;
          ended_by?: string | null;
          id?: string;
          member_id?: string;
          status?: string;
        };
        Relationships: [];
      };
      doctor_profiles: {
        Row: {
          created_at: string;
          first_name: string;
          hpcsa_number: string | null;
          id: string;
          is_active: boolean;
          last_name: string;
          practice_address: string | null;
          practice_email: string | null;
          practice_name: string | null;
          practice_number: string | null;
          practice_phone: string | null;
          prescribing_authorised: boolean;
          qualification: string | null;
          signature_provider: string | null;
          signature_provider_ref: string | null;
          signature_status: string;
          speciality: string | null;
          title: string;
          updated_at: string;
          user_id: string;
          verification_note: string | null;
          verification_status: string;
          verified_at: string | null;
          verified_by: string | null;
        };
        Insert: {
          created_at?: string;
          first_name: string;
          hpcsa_number?: string | null;
          id?: string;
          is_active?: boolean;
          last_name: string;
          practice_address?: string | null;
          practice_email?: string | null;
          practice_name?: string | null;
          practice_number?: string | null;
          practice_phone?: string | null;
          prescribing_authorised?: boolean;
          qualification?: string | null;
          signature_provider?: string | null;
          signature_provider_ref?: string | null;
          signature_status?: string;
          speciality?: string | null;
          title?: string;
          updated_at?: string;
          user_id: string;
          verification_note?: string | null;
          verification_status?: string;
          verified_at?: string | null;
          verified_by?: string | null;
        };
        Update: {
          created_at?: string;
          first_name?: string;
          hpcsa_number?: string | null;
          id?: string;
          is_active?: boolean;
          last_name?: string;
          practice_address?: string | null;
          practice_email?: string | null;
          practice_name?: string | null;
          practice_number?: string | null;
          practice_phone?: string | null;
          prescribing_authorised?: boolean;
          qualification?: string | null;
          signature_provider?: string | null;
          signature_provider_ref?: string | null;
          signature_status?: string;
          speciality?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string;
          verification_note?: string | null;
          verification_status?: string;
          verified_at?: string | null;
          verified_by?: string | null;
        };
        Relationships: [];
      };
      document_counters: {
        Row: {
          document_type: string;
          last_value: number;
          year: number;
        };
        Insert: {
          document_type: string;
          last_value?: number;
          year: number;
        };
        Update: {
          document_type?: string;
          last_value?: number;
          year?: number;
        };
        Relationships: [];
      };
      document_events: {
        Row: {
          actor_role: string;
          actor_user_id: string | null;
          created_at: string;
          document_id: string;
          event_type: string;
          id: number;
          ip_address: string | null;
          metadata: Json;
          user_agent: string | null;
        };
        Insert: {
          actor_role: string;
          actor_user_id?: string | null;
          created_at?: string;
          document_id: string;
          event_type: string;
          id?: number;
          ip_address?: string | null;
          metadata?: Json;
          user_agent?: string | null;
        };
        Update: {
          actor_role?: string;
          actor_user_id?: string | null;
          created_at?: string;
          document_id?: string;
          event_type?: string;
          id?: number;
          ip_address?: string | null;
          metadata?: Json;
          user_agent?: string | null;
        };
        Relationships: [];
      };
      document_requests: {
        Row: {
          admin_reference: string | null;
          assigned_at: string | null;
          assigned_by: string | null;
          created_at: string;
          created_by: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_reason: string | null;
          doctor_id: string | null;
          document_id: string | null;
          document_type: string;
          fulfilled_at: string | null;
          id: string;
          member_id: string;
          member_note: string | null;
          source: string;
          status: string;
          updated_at: string;
        };
        Insert: {
          admin_reference?: string | null;
          assigned_at?: string | null;
          assigned_by?: string | null;
          created_at?: string;
          created_by: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_reason?: string | null;
          doctor_id?: string | null;
          document_id?: string | null;
          document_type: string;
          fulfilled_at?: string | null;
          id?: string;
          member_id: string;
          member_note?: string | null;
          source?: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          admin_reference?: string | null;
          assigned_at?: string | null;
          assigned_by?: string | null;
          created_at?: string;
          created_by?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_reason?: string | null;
          doctor_id?: string | null;
          document_id?: string | null;
          document_type?: string;
          fulfilled_at?: string | null;
          id?: string;
          member_id?: string;
          member_note?: string | null;
          source?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      document_signature_policy: {
        Row: {
          confirmation_note: string | null;
          confirmed_at: string | null;
          confirmed_by: string | null;
          document_type: string;
          required_assurance: string;
          updated_at: string;
        };
        Insert: {
          confirmation_note?: string | null;
          confirmed_at?: string | null;
          confirmed_by?: string | null;
          document_type: string;
          required_assurance: string;
          updated_at?: string;
        };
        Update: {
          confirmation_note?: string | null;
          confirmed_at?: string | null;
          confirmed_by?: string | null;
          document_type?: string;
          required_assurance?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      document_signatures: {
        Row: {
          assurance_level: string;
          certificate_issuer: string | null;
          certificate_serial: string | null;
          certificate_subject: string | null;
          created_at: string;
          doctor_id: string;
          document_hash_after_signature: string | null;
          document_hash_before_signature: string;
          document_id: string;
          failure_code: string | null;
          id: string;
          provider_request_id: string | null;
          signature_metadata: Json;
          signature_method: string;
          signature_provider: string;
          signature_reference: string | null;
          signed_at: string | null;
          status: string;
        };
        Insert: {
          assurance_level: string;
          certificate_issuer?: string | null;
          certificate_serial?: string | null;
          certificate_subject?: string | null;
          created_at?: string;
          doctor_id: string;
          document_hash_after_signature?: string | null;
          document_hash_before_signature: string;
          document_id: string;
          failure_code?: string | null;
          id?: string;
          provider_request_id?: string | null;
          signature_metadata?: Json;
          signature_method: string;
          signature_provider: string;
          signature_reference?: string | null;
          signed_at?: string | null;
          status?: string;
        };
        Update: {
          assurance_level?: string;
          certificate_issuer?: string | null;
          certificate_serial?: string | null;
          certificate_subject?: string | null;
          created_at?: string;
          doctor_id?: string;
          document_hash_after_signature?: string | null;
          document_hash_before_signature?: string;
          document_id?: string;
          failure_code?: string | null;
          id?: string;
          provider_request_id?: string | null;
          signature_metadata?: Json;
          signature_method?: string;
          signature_provider?: string;
          signature_reference?: string | null;
          signed_at?: string | null;
          status?: string;
        };
        Relationships: [];
      };
      document_templates: {
        Row: {
          approved_at: string | null;
          approved_by: string | null;
          change_note: string | null;
          created_at: string;
          created_by: string | null;
          document_type: string;
          effective_from: string | null;
          effective_until: string | null;
          id: string;
          name: string;
          review_note: string | null;
          status: string;
          template_content: string;
          template_schema: Json;
          updated_at: string;
          version: number;
        };
        Insert: {
          approved_at?: string | null;
          approved_by?: string | null;
          change_note?: string | null;
          created_at?: string;
          created_by?: string | null;
          document_type: string;
          effective_from?: string | null;
          effective_until?: string | null;
          id?: string;
          name: string;
          review_note?: string | null;
          status?: string;
          template_content: string;
          template_schema: Json;
          updated_at?: string;
          version: number;
        };
        Update: {
          approved_at?: string | null;
          approved_by?: string | null;
          change_note?: string | null;
          created_at?: string;
          created_by?: string | null;
          document_type?: string;
          effective_from?: string | null;
          effective_until?: string | null;
          id?: string;
          name?: string;
          review_note?: string | null;
          status?: string;
          template_content?: string;
          template_schema?: Json;
          updated_at?: string;
          version?: number;
        };
        Relationships: [];
      };
      document_verifications: {
        Row: {
          created_at: string;
          document_hash: string | null;
          document_id: string;
          id: string;
          requester_hash: string | null;
          verification_status: string;
          verification_token: string;
          verified_at: string;
        };
        Insert: {
          created_at?: string;
          document_hash?: string | null;
          document_id: string;
          id?: string;
          requester_hash?: string | null;
          verification_status: string;
          verification_token: string;
          verified_at?: string;
        };
        Update: {
          created_at?: string;
          document_hash?: string | null;
          document_id?: string;
          id?: string;
          requester_hash?: string | null;
          verification_status?: string;
          verification_token?: string;
          verified_at?: string;
        };
        Relationships: [];
      };
      document_verify_attempts: {
        Row: {
          attempts: number;
          bucket: string;
          window_start: string;
        };
        Insert: {
          attempts?: number;
          bucket: string;
          window_start: string;
        };
        Update: {
          attempts?: number;
          bucket?: string;
          window_start?: string;
        };
        Relationships: [];
      };
      medical_documents: {
        Row: {
          approved_at: string | null;
          approved_by: string | null;
          created_at: string;
          created_by: string;
          doctor_id: string;
          document_hash: string | null;
          document_id: string;
          document_type: string;
          document_version: number;
          expires_at: string | null;
          id: string;
          issued_at: string | null;
          member_id: string;
          pdf_storage_path: string | null;
          rendered_content: string | null;
          review_note: string | null;
          review_started_at: string | null;
          revocation_reason: string | null;
          revoked_at: string | null;
          revoked_by: string | null;
          source_data_snapshot: Json;
          status: string;
          supersedes_document_id: string | null;
          template_id: string;
          template_version: number;
          updated_at: string;
          verification_token: string;
          voided_at: string | null;
        };
        Insert: {
          approved_at?: string | null;
          approved_by?: string | null;
          created_at?: string;
          created_by: string;
          doctor_id: string;
          document_hash?: string | null;
          document_id: string;
          document_type: string;
          document_version?: number;
          expires_at?: string | null;
          id?: string;
          issued_at?: string | null;
          member_id: string;
          pdf_storage_path?: string | null;
          rendered_content?: string | null;
          review_note?: string | null;
          review_started_at?: string | null;
          revocation_reason?: string | null;
          revoked_at?: string | null;
          revoked_by?: string | null;
          source_data_snapshot?: Json;
          status?: string;
          supersedes_document_id?: string | null;
          template_id: string;
          template_version: number;
          updated_at?: string;
          verification_token: string;
          voided_at?: string | null;
        };
        Update: {
          approved_at?: string | null;
          approved_by?: string | null;
          created_at?: string;
          created_by?: string;
          doctor_id?: string;
          document_hash?: string | null;
          document_id?: string;
          document_type?: string;
          document_version?: number;
          expires_at?: string | null;
          id?: string;
          issued_at?: string | null;
          member_id?: string;
          pdf_storage_path?: string | null;
          rendered_content?: string | null;
          review_note?: string | null;
          review_started_at?: string | null;
          revocation_reason?: string | null;
          revoked_at?: string | null;
          revoked_by?: string | null;
          source_data_snapshot?: Json;
          status?: string;
          supersedes_document_id?: string | null;
          template_id?: string;
          template_version?: number;
          updated_at?: string;
          verification_token?: string;
          voided_at?: string | null;
        };
        Relationships: [];
      };
      prescription_orders: {
        Row: {
          created_at: string;
          directions: string | null;
          document_id: string;
          dosage_form: string | null;
          duration: string | null;
          frequency: string | null;
          generic_name: string | null;
          id: string;
          indication: string | null;
          issue_date: string | null;
          medicine_name: string | null;
          member_id: string;
          prescriber_id: string;
          quantity_numeric: number | null;
          quantity_words: string | null;
          repeats: number | null;
          route: string | null;
          special_instructions: string | null;
          status: string;
          strength: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          directions?: string | null;
          document_id: string;
          dosage_form?: string | null;
          duration?: string | null;
          frequency?: string | null;
          generic_name?: string | null;
          id?: string;
          indication?: string | null;
          issue_date?: string | null;
          medicine_name?: string | null;
          member_id: string;
          prescriber_id: string;
          quantity_numeric?: number | null;
          quantity_words?: string | null;
          repeats?: number | null;
          route?: string | null;
          special_instructions?: string | null;
          status?: string;
          strength?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          directions?: string | null;
          document_id?: string;
          dosage_form?: string | null;
          duration?: string | null;
          frequency?: string | null;
          generic_name?: string | null;
          id?: string;
          indication?: string | null;
          issue_date?: string | null;
          medicine_name?: string | null;
          member_id?: string;
          prescriber_id?: string;
          quantity_numeric?: number | null;
          quantity_words?: string | null;
          repeats?: number | null;
          route?: string | null;
          special_instructions?: string | null;
          status?: string;
          strength?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      signature_providers: {
        Row: {
          assurance_level: string;
          confirmation_note: string | null;
          confirmed_at: string | null;
          confirmed_by: string | null;
          display_name: string;
          enabled: boolean;
          provider: string;
          signature_method: string;
          updated_at: string;
        };
        Insert: {
          assurance_level?: string;
          confirmation_note?: string | null;
          confirmed_at?: string | null;
          confirmed_by?: string | null;
          display_name: string;
          enabled?: boolean;
          provider: string;
          signature_method: string;
          updated_at?: string;
        };
        Update: {
          assurance_level?: string;
          confirmation_note?: string | null;
          confirmed_at?: string | null;
          confirmed_by?: string | null;
          display_name?: string;
          enabled?: boolean;
          provider?: string;
          signature_method?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      // </clinical-tables>
      order_items: {
        Row: {
          id: string;
          order_id: string;
          product_id: string | null;
          product_name: string;
          quantity: number;
          unit_price_rand: number;
        };
        Insert: {
          id?: string;
          order_id: string;
          product_id?: string | null;
          product_name: string;
          quantity: number;
          unit_price_rand: number;
        };
        Update: {
          id?: string;
          order_id?: string;
          product_id?: string | null;
          product_name?: string;
          quantity?: number;
          unit_price_rand?: number;
        };
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      orders: {
        Row: {
          store_id: string;
          payment_method: string | null;
          archived_at: string | null;
          archived_by: string | null;
          archive_reason: string | null;
          delivery_method: string | null;
          delivery_fee_rand: number;
          delivery_address: Json | null;
          loyalty_points_redeemed: number;
          loyalty_discount_rand: number;
          contact_name: string | null;
          contact_phone: string | null;
          created_at: string;
          id: string;
          notes: string | null;
          order_number: string;
          status: string;
          total_rand: number;
          user_id: string;
          staff_discount_rand: number;
          staff_purchase: boolean;
        };
        Insert: {
          store_id?: string;
          payment_method?: string | null;
          archived_at?: string | null;
          archived_by?: string | null;
          archive_reason?: string | null;
          delivery_method?: string | null;
          delivery_fee_rand?: number;
          delivery_address?: Json | null;
          loyalty_points_redeemed?: number;
          loyalty_discount_rand?: number;
          contact_name?: string | null;
          contact_phone?: string | null;
          created_at?: string;
          id?: string;
          notes?: string | null;
          order_number?: string;
          status?: string;
          total_rand?: number;
          user_id: string;
          staff_discount_rand?: number;
          staff_purchase?: boolean;
        };
        Update: {
          store_id?: string;
          payment_method?: string | null;
          archived_at?: string | null;
          archived_by?: string | null;
          archive_reason?: string | null;
          delivery_method?: string | null;
          delivery_fee_rand?: number;
          delivery_address?: Json | null;
          loyalty_points_redeemed?: number;
          loyalty_discount_rand?: number;
          contact_name?: string | null;
          contact_phone?: string | null;
          created_at?: string;
          id?: string;
          notes?: string | null;
          order_number?: string;
          status?: string;
          total_rand?: number;
          user_id?: string;
          staff_discount_rand?: number;
          staff_purchase?: boolean;
        };
        Relationships: [];
      };
      purchase_limits: {
        Row: {
          category: string;
          daily_max: number;
          enabled: boolean;
          updated_at: string;
          updated_by: string;
        };
        Insert: {
          category: string;
          daily_max: number;
          enabled?: boolean;
          updated_at?: string;
          updated_by: string;
        };
        Update: {
          category?: string;
          daily_max?: number;
          enabled?: boolean;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [];
      };
      plug_settings: {
        Row: {
          id: boolean;
          buffer_default: number;
          buffer_fast: number;
          fast_seller_units_7d: number;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          buffer_default?: number;
          buffer_fast?: number;
          fast_seller_units_7d?: number;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: boolean;
          buffer_default?: number;
          buffer_fast?: number;
          fast_seller_units_7d?: number;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      plug_match_events: {
        Row: {
          id: string;
          created_at: string;
          kind: string;
          outcome: string;
          answers: Json;
          product_ids: string[];
        };
        Insert: {
          id?: string;
          created_at?: string;
          kind: string;
          outcome: string;
          answers?: Json;
          product_ids?: string[];
        };
        Update: {
          id?: string;
          created_at?: string;
          kind?: string;
          outcome?: string;
          answers?: Json;
          product_ids?: string[];
        };
        Relationships: [];
      };
      products: {
        Row: {
          archived_at: string | null;
          archived_by: string | null;
          badge: string | null;
          barcode: string | null;
          brand: string | null;
          category: string;
          created_at: string;
          cost_rand: number | null;
          description: string | null;
          id: string;
          image_path: string | null;
          is_active: boolean;
          is_featured: boolean;
          low_stock_threshold: number;
          name: string;
          price_rand: number;
          regular_price_rand: number | null;
          sale_ends_at: string | null;
          sale_online_only: boolean;
          sell_online: boolean;
          requires_recommendation: boolean;
          requires_waiver: boolean;
          sku: string | null;
          slug: string;
          sold_by_weight: boolean;
          sort_order: number;
          strain_type: string | null;
          subcategory: string | null;
          track_stock: boolean;
          unit: string | null;
          weight_step_g: number;
        };
        Insert: {
          archived_at?: string | null;
          archived_by?: string | null;
          badge?: string | null;
          barcode?: string | null;
          brand?: string | null;
          category: string;
          created_at?: string;
          cost_rand?: number | null;
          description?: string | null;
          id?: string;
          image_path?: string | null;
          is_active?: boolean;
          is_featured?: boolean;
          low_stock_threshold?: number;
          name: string;
          price_rand: number;
          regular_price_rand?: number | null;
          sale_ends_at?: string | null;
          sale_online_only?: boolean;
          sell_online?: boolean;
          requires_recommendation?: boolean;
          requires_waiver?: boolean;
          sku?: string | null;
          slug: string;
          sold_by_weight?: boolean;
          sort_order?: number;
          strain_type?: string | null;
          subcategory?: string | null;
          track_stock?: boolean;
          unit?: string | null;
          weight_step_g?: number;
        };
        Update: {
          archived_at?: string | null;
          archived_by?: string | null;
          badge?: string | null;
          barcode?: string | null;
          brand?: string | null;
          category?: string;
          created_at?: string;
          cost_rand?: number | null;
          description?: string | null;
          id?: string;
          image_path?: string | null;
          is_active?: boolean;
          is_featured?: boolean;
          low_stock_threshold?: number;
          name?: string;
          price_rand?: number;
          regular_price_rand?: number | null;
          sale_ends_at?: string | null;
          sale_online_only?: boolean;
          sell_online?: boolean;
          requires_recommendation?: boolean;
          requires_waiver?: boolean;
          sku?: string | null;
          slug?: string;
          sold_by_weight?: boolean;
          sort_order?: number;
          strain_type?: string | null;
          subcategory?: string | null;
          track_stock?: boolean;
          unit?: string | null;
          weight_step_g?: number;
        };
        Relationships: [];
      };
      member_feature_seen: {
        Row: {
          action: string;
          feature: string;
          seen_at: string;
          user_id: string;
        };
        Insert: {
          action: string;
          feature: string;
          seen_at?: string;
          user_id: string;
        };
        Update: {
          action?: string;
          feature?: string;
          seen_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      member_signup_details: {
        Row: {
          created_at: string;
          id_number: string | null;
          referral_code: string | null;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id_number?: string | null;
          referral_code?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id_number?: string | null;
          referral_code?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      loyalty_rewards: {
        Row: {
          categories: string[];
          code: string;
          description: string;
          grade: string;
          is_active: boolean;
          name: string;
          points_cost: number;
          sort_order: number;
        };
        Insert: {
          categories: string[];
          code: string;
          description: string;
          grade: string;
          is_active?: boolean;
          name: string;
          points_cost: number;
          sort_order?: number;
        };
        Update: {
          categories?: string[];
          code?: string;
          description?: string;
          grade?: string;
          is_active?: boolean;
          name?: string;
          points_cost?: number;
          sort_order?: number;
        };
        Relationships: [];
      };
      referrals: {
        Row: {
          code: string;
          created_at: string;
          id: string;
          qualified_at: string | null;
          referee_id: string;
          referrer_id: string;
          spend_rand: number | null;
          status: string;
        };
        Insert: {
          code: string;
          created_at?: string;
          id?: string;
          qualified_at?: string | null;
          referee_id: string;
          referrer_id: string;
          spend_rand?: number | null;
          status?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          id?: string;
          qualified_at?: string | null;
          referee_id?: string;
          referrer_id?: string;
          spend_rand?: number | null;
          status?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          signup_store_id: string;
          address: string | null;
          created_at: string;
          date_of_birth: string | null;
          deactivated_at: string | null;
          deleted_at: string | null;
          deletion_requested_at: string | null;
          first_name: string | null;
          full_name: string | null;
          id: string;
          last_name: string | null;
          phone: string | null;
          updated_at: string;
          username: string | null;
          username_auto: boolean;
        };
        Insert: {
          signup_store_id?: string;
          address?: string | null;
          created_at?: string;
          date_of_birth?: string | null;
          deactivated_at?: string | null;
          deleted_at?: string | null;
          deletion_requested_at?: string | null;
          first_name?: string | null;
          full_name?: string | null;
          id: string;
          last_name?: string | null;
          phone?: string | null;
          updated_at?: string;
          username?: string | null;
          username_auto?: boolean;
        };
        Update: {
          signup_store_id?: string;
          address?: string | null;
          created_at?: string;
          date_of_birth?: string | null;
          deactivated_at?: string | null;
          deleted_at?: string | null;
          deletion_requested_at?: string | null;
          first_name?: string | null;
          full_name?: string | null;
          id?: string;
          last_name?: string | null;
          phone?: string | null;
          updated_at?: string;
          username?: string | null;
          username_auto?: boolean;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      // <m3-views>
      inventory_availability: {
        Row: {
          available: number | null;
          batches: number | null;
          consumed: number | null;
          expired: number | null;
          held: number | null;
          on_hand: number | null;
          product_id: string | null;
        };
        Relationships: [];
      };
      stock_movements: {
        Row: {
          actor_user_id: string | null;
          batch_id: string | null;
          created_at: string | null;
          id: string | null;
          movement_type: string | null;
          product_id: string | null;
          quantity_delta: number | null;
          reason: string | null;
          reference_id: string | null;
          reference_type: string | null;
        };
        Relationships: [];
      };
      // </m3-views>
    };
    Functions: {
      end_expired_sales: { Args: Record<PropertyKey, never>; Returns: number };
      payment_set_eft_details: {
        Args: { p_actor: string; p_details: Json; p_idempotency_key: string };
        Returns: Json;
      };
      import_catalogue: {
        Args: {
          p_actor: string;
          p_deactivate_missing: boolean;
          p_file_sha256: string;
          p_idempotency_key: string;
          p_rows: Json;
          p_source: string;
        };
        Returns: Json;
      };
      email_campaign_save: {
        Args: {
          p_actor: string;
          p_body: string;
          p_cta_label: string;
          p_cta_url: string;
          p_headline: string;
          p_id: string;
          p_idempotency_key: string;
          p_preheader: string;
          p_subject: string;
        };
        Returns: Json;
      };
      email_campaign_send: {
        Args: { p_actor: string; p_id: string; p_idempotency_key: string };
        Returns: Json;
      };
      email_campaign_test: {
        Args: { p_actor: string; p_id: string; p_idempotency_key: string };
        Returns: Json;
      };
      member_account_set_status: {
        Args: { p_action: string; p_idempotency_key: string; p_user: string };
        Returns: Json;
      };
      member_account_state: { Args: { p_user: string }; Returns: Json };
      member_newsletter_set: {
        Args: { p_idempotency_key: string; p_subscribe: boolean; p_user: string };
        Returns: Json;
      };
      member_newsletter_status: { Args: { p_user: string }; Returns: boolean };
      billing_record_manual_payment: {
        Args: {
          p_actor: string;
          p_slug: string;
          p_amount_cents: number;
          p_currency: string;
          p_paid_on: string;
          p_note: string;
          p_idempotency_key: string;
        };
        Returns: Json;
      };
      member_feature_mark_seen: {
        Args: { p_actor: string; p_feature: string; p_action: string; p_idempotency_key: string };
        Returns: Json;
      };
      member_features_seen: { Args: { p_actor: string }; Returns: string[] };
      plug_match_candidates: {
        Args: { p_categories?: string[] | null };
        Returns: {
          id: string;
          name: string;
          category: string;
          subcategory: string | null;
          strain_type: string | null;
          price_rand: number;
          regular_price_rand: number | null;
          unit: string | null;
          image_path: string | null;
          is_featured: boolean;
          sort_order: number;
          available: number;
          units_7d: number;
          fast_seller: boolean;
          buffer: number;
        }[];
      };
      plug_settings_set: {
        Args: {
          p_actor: string;
          p_buffer_default: number;
          p_buffer_fast: number;
          p_fast_units: number;
          p_idempotency_key: string;
        };
        Returns: Json;
      };
      plug_match_log: {
        Args: { p_kind: string; p_outcome: string; p_answers: Json; p_product_ids: string[] };
        Returns: undefined;
      };
      admin_search: {
        Args: { p_actor: string; p_limit?: number; p_query: string };
        Returns: Json;
      };
      pos_custom_item_product_id: { Args: never; Returns: string };
      product_delete: {
        Args: { p_actor: string; p_idempotency_key: string; p_product_id: string };
        Returns: Json;
      };
      product_restore: {
        Args: { p_actor: string; p_idempotency_key: string; p_product_id: string };
        Returns: Json;
      };
      purchase_limit_set: {
        Args: {
          p_actor: string;
          p_category: string;
          p_daily_max: number;
          p_enabled: boolean;
          p_idempotency_key: string;
        };
        Returns: Json;
      };
      verification_reset_attempts: {
        Args: { p_actor: string; p_idempotency_key: string; p_member: string; p_reason: string };
        Returns: Json;
      };
      bulk_upsert_products: {
        Args: {
          p_actor: string;
          p_file_sha256: string;
          p_idempotency_key: string;
          p_rows: Json;
        };
        Returns: Json;
      };
      // <m5-functions>
      email_automations_run: { Args: { p_now?: string }; Returns: Json };
      ai_quota_purge: { Args: Record<PropertyKey, never>; Returns: number };
      ai_quota_take: {
        Args: { p_bucket: string; p_limit: number; p_ttl_seconds: number };
        Returns: boolean;
      };
      contact_submit: {
        Args: {
          p_email: string;
          p_inbox: string;
          p_ip_hash: string;
          p_message: string;
          p_name: string;
          p_subject: string;
        };
        Returns: Json;
      };
      newsletter_subscribe: {
        Args: { p_email: string; p_ip_hash: string; p_source?: string };
        Returns: Json;
      };
      newsletter_unsubscribe: { Args: { p_token: string }; Returns: Json };
      cart_save: { Args: { p_user_id: string; p_items: Json }; Returns: undefined };
      cart_get: { Args: { p_user_id: string }; Returns: Json };
      cart_unsubscribe: { Args: { p_token: string }; Returns: Json };
      eft_approve: {
        Args: { p_actor: string; p_idempotency_key: string; p_transaction_id: string };
        Returns: Json;
      };
      eft_reject: {
        Args: { p_actor: string; p_reason: string; p_transaction_id: string };
        Returns: Json;
      };
      eft_submit: {
        Args: {
          p_actor: string;
          p_amount: number;
          p_bank_reference: string;
          p_idempotency_key: string;
          p_note: string | null;
          p_order_id: string;
          p_received_on: string;
        };
        Returns: Json;
      };
      fx_record_live_rate: {
        Args: {
          p_base: string;
          p_quote: string;
          p_rate: number;
          p_source: string;
          p_valid_minutes: number;
        };
        Returns: Json;
      };
      fx_set_rate: {
        Args: {
          p_actor: string;
          p_base: string;
          p_quote: string;
          p_rate: number;
          p_source: string;
          p_valid_hours: number;
        };
        Returns: Json;
      };
      order_prescription_summaries: {
        Args: { p_actor: string; p_order_ids: string[] };
        Returns: Json;
      };
      notification_claim: {
        Args: { p_lease_seconds?: number; p_limit: number };
        Returns: Database["public"]["Tables"]["notification_events"]["Row"][];
      };
      notification_complete: {
        Args: {
          p_error: string | null;
          p_id: string;
          p_ok: boolean;
          p_permanent?: boolean;
          p_provider_message_id: string | null;
        };
        Returns: string;
      };
      notification_enqueue: {
        Args: {
          p_category: string;
          p_channel: string;
          p_data: Json;
          p_dedupe_key: string;
          p_delay_seconds?: number;
          p_recipient: string;
          p_template: string;
          p_user_id: string | null;
        };
        Returns: string;
      };
      notification_enqueue_staff: {
        Args: { p_data: Json; p_dedupe_key: string; p_min_role?: string; p_template: string };
        Returns: number;
      };
      payment_attach_session: {
        Args: { p_provider_ref: string; p_redirect_url: string; p_transaction_id: string };
        Returns: Json;
      };
      payment_initiate: {
        Args: {
          p_idempotency_key: string;
          p_merchant_id: string | null;
          p_mode: string;
          p_order_id: string;
          p_provider: string;
          p_user_id: string;
        };
        Returns: Json;
      };
      payment_mark_failed: {
        Args: { p_reason: string; p_transaction_id: string };
        Returns: undefined;
      };
      payments_apply_verified_event: {
        Args: {
          p_event_key: string;
          p_event_type: string;
          p_facts: Json;
          p_payload: Json;
          p_provider: string;
        };
        Returns: Json;
      };
      payments_expire_stale: { Args: Record<PropertyKey, never>; Returns: number };
      webhook_reject: {
        Args: {
          p_event_key_hint: string | null;
          p_ip_hash: string | null;
          p_provider: string;
          p_reason: string;
        };
        Returns: undefined;
      };
      // </m5-functions>
      // <clinical-functions>
      clinical_document_access: {
        Args: {
          p_actor: string | null;
          p_doc: string | null;
          p_ip?: string | null;
          p_kind: string | null;
          p_ua?: string | null;
        };
        Returns: Json;
      };
      clinical_document_admin_events: {
        Args: { p_actor: string | null; p_limit?: number };
        Returns: Json;
      };
      clinical_document_admin_list: {
        Args: { p_actor: string | null; p_limit?: number; p_status?: string | null };
        Returns: Json;
      };
      clinical_document_begin_signing: {
        Args: {
          p_actor: string | null;
          p_doc: string | null;
          p_expected_hash: string | null;
          p_ip?: string | null;
          p_provider: string | null;
          p_provider_request_id: string | null;
          p_ua?: string | null;
          p_unsigned_pdf_hash: string | null;
        };
        Returns: Json;
      };
      clinical_document_complete_signing: {
        Args: {
          p_actor: string | null;
          p_doc: string | null;
          p_ip?: string | null;
          p_sig: Json;
          p_ua?: string | null;
        };
        Returns: Json;
      };
      clinical_document_create: {
        Args: {
          p_actor: string | null;
          p_clinical: Json;
          p_expires_at: string | null;
          p_idempotency_key: string | null;
          p_ip?: string | null;
          p_member_id: string | null;
          p_prescription: Json;
          p_supersedes?: string | null;
          p_template_id: string | null;
          p_token: string | null;
          p_type: string | null;
          p_ua?: string | null;
        };
        Returns: Json;
      };
      clinical_document_decide: {
        Args: {
          p_actor: string | null;
          p_decision: string | null;
          p_doc: string | null;
          p_expected_hash: string | null;
          p_ip?: string | null;
          p_note: string | null;
          p_ua?: string | null;
        };
        Returns: Json;
      };
      clinical_document_doctor_events: {
        Args: { p_actor: string | null; p_limit?: number };
        Returns: Json;
      };
      clinical_document_doctor_view: {
        Args: {
          p_actor: string | null;
          p_doc: string | null;
          p_ip?: string | null;
          p_ua?: string | null;
        };
        Returns: Json;
      };
      clinical_document_expire_due: { Args: Record<PropertyKey, never>; Returns: number };
      clinical_document_issue: {
        Args: {
          p_actor: string | null;
          p_doc: string | null;
          p_ip?: string | null;
          p_pdf_path: string | null;
          p_ua?: string | null;
        };
        Returns: Json;
      };
      clinical_document_log_notification: {
        Args: { p_channel: string | null; p_doc: string | null; p_ok: boolean };
        Returns: undefined;
      };
      clinical_document_prepare: {
        Args: { p_actor: string | null; p_doc: string | null; p_issue_date: string | null };
        Returns: Json;
      };
      clinical_document_revoke: {
        Args: {
          p_actor: string | null;
          p_doc: string | null;
          p_ip?: string | null;
          p_reason: string | null;
          p_ua?: string | null;
        };
        Returns: Json;
      };
      clinical_document_set_provider_request: {
        Args: { p_actor: string | null; p_doc: string | null; p_request_id: string | null };
        Returns: Json;
      };
      clinical_document_signing_failed: {
        Args: {
          p_actor: string | null;
          p_cancelled?: boolean;
          p_code: string | null;
          p_doc: string | null;
          p_ip?: string | null;
          p_ua?: string | null;
        };
        Returns: Json;
      };
      clinical_document_submit: {
        Args: {
          p_actor: string | null;
          p_doc: string | null;
          p_ip?: string | null;
          p_rendered: string | null;
          p_snapshot_hash: string | null;
          p_ua?: string | null;
        };
        Returns: Json;
      };
      clinical_document_update_draft: {
        Args: {
          p_actor: string | null;
          p_clinical: Json;
          p_doc: string | null;
          p_expires_at: string | null;
          p_ip?: string | null;
          p_prescription: Json;
          p_set_expiry?: boolean;
          p_ua?: string | null;
        };
        Returns: Json;
      };
      clinical_document_void: {
        Args: {
          p_actor: string | null;
          p_doc: string | null;
          p_ip?: string | null;
          p_reason: string | null;
          p_ua?: string | null;
        };
        Returns: Json;
      };
      doctor_admin_set_status: {
        Args: {
          p_actor: string | null;
          p_doctor_id: string | null;
          p_note: string | null;
          p_prescribing_authorised?: boolean;
          p_signature_provider?: string | null;
          p_signature_provider_ref?: string | null;
          p_signature_status?: string | null;
          p_status: string | null;
        };
        Returns: Json;
      };
      doctor_admin_upsert: {
        Args: { p_actor: string | null; p_data: Json; p_user_id: string | null };
        Returns: Json;
      };
      doctor_assign_patient: {
        Args: {
          p_actor: string | null;
          p_assign: boolean;
          p_doctor_id: string | null;
          p_member_id: string | null;
        };
        Returns: Json;
      };
      doctor_list_documents: { Args: { p_actor: string | null }; Returns: Json };
      doctor_list_patients: { Args: { p_actor: string | null }; Returns: Json };
      doctor_update_own_profile: { Args: { p_actor: string | null; p_data: Json }; Returns: Json };
      document_verify_blocked: {
        Args: { p_bucket: string | null; p_limit: number; p_window_seconds: number };
        Returns: boolean;
      };
      document_verify_lookup: { Args: { p_token: string | null }; Returns: Json };
      document_verify_rate_check: {
        Args: { p_bucket: string | null; p_limit: number; p_window_seconds: number };
        Returns: boolean;
      };
      document_verify_record: {
        Args: {
          p_doc: string | null;
          p_observed_hash: string | null;
          p_requester_hash: string | null;
          p_status: string | null;
          p_token: string | null;
        };
        Returns: undefined;
      };
      document_verify_refund: {
        Args: { p_bucket: string | null; p_window_seconds: number };
        Returns: undefined;
      };
      member_list_documents: { Args: { p_user: string | null }; Returns: Json };
      request_admin_create: {
        Args: {
          p_actor: string | null;
          p_doctor: string | null;
          p_idempotency_key: string | null;
          p_member: string | null;
          p_reference: string | null;
          p_type: string | null;
        };
        Returns: Json;
      };
      request_assign: {
        Args: { p_actor: string | null; p_doctor: string | null; p_request: string | null };
        Returns: Json;
      };
      request_cancel: { Args: { p_actor: string | null; p_request: string | null }; Returns: Json };
      request_create: {
        Args: {
          p_actor: string | null;
          p_idempotency_key: string | null;
          p_note: string | null;
          p_type: string | null;
        };
        Returns: Json;
      };
      request_decline: {
        Args: { p_actor: string | null; p_reason: string | null; p_request: string | null };
        Returns: Json;
      };
      request_link_document: {
        Args: { p_actor: string | null; p_doc: string | null; p_request: string | null };
        Returns: Json;
      };
      request_list_admin: {
        Args: { p_actor: string | null; p_status?: string | null };
        Returns: Json;
      };
      request_list_doctor: { Args: { p_actor: string | null }; Returns: Json };
      request_list_member: { Args: { p_user: string | null }; Returns: Json };
      signature_policy_set: {
        Args: {
          p_actor: string | null;
          p_note: string | null;
          p_required: string | null;
          p_type: string | null;
        };
        Returns: Json;
      };
      signature_provider_set: {
        Args: {
          p_actor: string | null;
          p_assurance: string | null;
          p_enabled: boolean;
          p_note: string | null;
          p_provider: string | null;
        };
        Returns: Json;
      };
      template_create: {
        Args: {
          p_actor: string | null;
          p_content: string | null;
          p_name: string | null;
          p_note: string | null;
          p_schema: Json;
          p_type: string | null;
        };
        Returns: Json;
      };
      template_decide: {
        Args: {
          p_actor: string | null;
          p_approve: boolean;
          p_effective_until?: string | null;
          p_note: string | null;
          p_template_id: string | null;
        };
        Returns: Json;
      };
      template_list: { Args: { p_actor: string | null }; Returns: Json };
      template_new_version: {
        Args: {
          p_actor: string | null;
          p_content: string | null;
          p_note: string | null;
          p_schema: Json;
          p_template_id: string | null;
        };
        Returns: Json;
      };
      template_retire: {
        Args: {
          p_actor: string | null;
          p_note: string | null;
          p_revoke: boolean;
          p_template_id: string | null;
        };
        Returns: Json;
      };
      template_submit: {
        Args: { p_actor: string | null; p_template_id: string | null };
        Returns: Json;
      };
      template_update_draft: {
        Args: {
          p_actor: string | null;
          p_content: string | null;
          p_note: string | null;
          p_schema: Json;
          p_template_id: string | null;
        };
        Returns: Json;
      };
      // </clinical-functions>
      // <m4-functions>
      accrue_order_loyalty: { Args: { p_order_id: string }; Returns: Json };
      checkout_place_order: {
        Args: {
          p_address_id: string;
          p_contact_name: string;
          p_contact_phone: string;
          p_delivery_method: string;
          p_expected_total: number;
          p_idempotency_key: string;
          p_items: Json;
          p_notes: string | null;
          p_payment_method: string;
          p_store?: string | null;
          p_user_id: string;
        };
        Returns: Json;
      };
      checkout_quote: {
        Args: { p_delivery_method: string; p_items: Json; p_store?: string | null };
        Returns: Json;
      };
      username_check: { Args: { p_username: string }; Returns: string };
      username_check_signup: { Args: { p_email: string; p_username: string }; Returns: string };
      member_username_change_state: { Args: { p_user_id: string }; Returns: string };
      import_customers: {
        Args: {
          p_actor: string;
          p_batch: string;
          p_file_sha256: string;
          p_idempotency_key: string;
          p_rows: Json;
        };
        Returns: Json;
      };
      import_invites_run: { Args: { p_limit?: number; p_now?: string }; Returns: Json };
      referral_code_check: { Args: { p_code: string }; Returns: Json };
      member_set_username: {
        Args: { p_idempotency_key: string; p_user_id: string; p_username: string };
        Returns: Json;
      };
      admin_set_username: {
        Args: {
          p_actor: string;
          p_idempotency_key: string;
          p_reason: string;
          p_user_id: string;
          p_username: string;
        };
        Returns: Json;
      };
      bug_report_submit: {
        Args: {
          p_agent: string;
          p_email: string;
          p_idempotency_key: string;
          p_inboxes: string[];
          p_ip_hash: string;
          p_kind: string;
          p_message: string;
          p_name: string;
          p_page: string;
        };
        Returns: Json;
      };
      member_ensure_username: {
        Args: { p_user_id: string };
        Returns: Json;
      };
      member_rewards_summary: { Args: { p_user_id: string }; Returns: Json };
      pos_customer_rewards: { Args: { p_actor: string; p_customer: string }; Returns: Json };
      plug_back_summary: { Args: { p_actor: string; p_customer: string }; Returns: Json };
      plug_back_record_return: {
        Args: {
          p_actor: string;
          p_customer: string;
          p_idempotency_key: string;
          p_note: string;
          p_tubes: number;
        };
        Returns: Json;
      };
      plug_back_redeem: {
        Args: {
          p_actor: string;
          p_customer: string;
          p_idempotency_key: string;
          p_product: string;
          p_session_id: string;
        };
        Returns: Json;
      };
      checkout_quote_for: {
        Args: {
          p_delivery_method: string;
          p_items: Json;
          p_store?: string | null;
          p_user_id: string;
        };
        Returns: Json;
      };
      pos_customer_search: {
        Args: { p_actor: string; p_limit: number; p_search: string };
        Returns: Json;
      };
      claim_back_in_stock_notifications: { Args: { p_limit?: number }; Returns: Json };
      create_reorder: {
        Args: {
          p_expected_total: number;
          p_idempotency_key: string;
          p_source_order_id: string;
          p_user_id: string;
        };
        Returns: Json;
      };
      member_delete_address: { Args: { p_address_id: string; p_user_id: string }; Returns: Json };
      member_save_address: {
        Args: {
          p_address_id: string | null;
          p_data: Json;
          p_make_default?: boolean;
          p_user_id: string;
        };
        Returns: Json;
      };
      member_set_default_address: {
        Args: { p_address_id: string; p_user_id: string };
        Returns: Json;
      };
      redeem_loyalty_points: {
        Args: {
          p_idempotency_key: string;
          p_order_id: string;
          p_points: number;
          p_user_id: string;
        };
        Returns: Json;
      };
      reorder_check: { Args: { p_order_id: string; p_user_id: string }; Returns: Json };
      reverse_order_loyalty: { Args: { p_order_id: string }; Returns: Json };
      verification_log_document_view: {
        Args: { p_actor: string; p_user_id: string };
        Returns: Json;
      };
      verification_review: {
        Args: {
          p_actor: string;
          p_decision: string;
          p_idempotency_key: string;
          p_note: string | null;
          p_rejection_code: string | null;
          p_user_id: string;
        };
        Returns: Json;
      };
      verification_submit: {
        Args: {
          p_document_path: string;
          p_document_type: string;
          p_dob: string;
          p_expires_on: string | null;
          p_idempotency_key: string;
          p_user_id: string;
        };
        Returns: Json;
      };
      // </m4-functions>
      // <m3-functions>
      accrue_missing_pos_loyalty: { Args: { p_limit?: number }; Returns: number };
      accrue_pos_loyalty: { Args: { p_sale_id: string }; Returns: Json };
      adjust_stock: {
        Args: {
          p_actor: string;
          p_batch_id: string;
          p_delta: number;
          p_idempotency_key: string;
          p_reason: string;
        };
        Returns: Json;
      };
      confirm_order_payment: {
        Args: {
          p_amount: number;
          p_order_id: string;
          p_provider: string;
          p_provider_event_id: string;
        };
        Returns: Json;
      };
      order_take_in_store_payment: {
        Args: {
          p_actor: string;
          p_idempotency_key: string;
          p_order_id: string;
          p_tender: string;
        };
        Returns: Json;
      };
      create_online_order: {
        Args: {
          p_contact_name: string | null;
          p_contact_phone: string | null;
          p_hold_minutes?: number;
          p_idempotency_key: string;
          p_items: Json;
          p_notes: string | null;
          p_store?: string | null;
          p_user_id: string;
        };
        Returns: Json;
      };
      article_add_comment: {
        Args: { p_actor: string; p_article_id: string; p_body: string; p_idempotency_key: string };
        Returns: Json;
      };
      article_hide_comment: {
        Args: { p_actor: string; p_comment_id: string; p_reason: string };
        Returns: Json;
      };
      admin_overview: { Args: { p_actor: string; p_store?: string }; Returns: Json };
      admin_attention_counts: { Args: { p_actor: string; p_store?: string | null }; Returns: Json };
      admin_cart_recovery: { Args: { p_actor: string; p_days?: number }; Returns: Json };
      dab_waiver_create: { Args: { p_actor: string; p_payload: Json }; Returns: Json };
      dab_waiver_claim: {
        Args: { p_actor: string; p_waiver_id: string; p_key: string };
        Returns: Json;
      };
      dab_waiver_release: {
        Args: { p_actor: string; p_waiver_id: string; p_key: string };
        Returns: undefined;
      };
      dab_waiver_link_sale: {
        Args: { p_actor: string; p_waiver_id: string; p_key: string; p_sale_id: string };
        Returns: undefined;
      };
      dab_waiver_get: { Args: { p_actor: string; p_waiver_id: string }; Returns: Json };
      dab_waiver_list: {
        Args: { p_actor: string; p_limit?: number; p_before?: string; p_search?: string };
        Returns: Json;
      };
      dab_waiver_record_incident: {
        Args: {
          p_actor: string;
          p_waiver_id: string;
          p_text: string;
          p_emergency_services: boolean;
          p_emergency_contact: boolean;
          p_incident_time: string;
          p_notes: string;
        };
        Returns: undefined;
      };
      dab_waiver_purge_expired: { Args: Record<PropertyKey, never>; Returns: number };
      admin_account_delete: {
        Args: { p_actor: string; p_idempotency_key: string; p_reason: string; p_user: string };
        Returns: Json;
      };
      _default_store_id: { Args: Record<PropertyKey, never>; Returns: string };
      _resolve_stores: { Args: { p_actor: string; p_store: string | null }; Returns: string[] };
      staff_store_ids: { Args: { p_actor: string }; Returns: string[] };
      staff_my_stores: { Args: { p_actor: string }; Returns: Json };
      admin_staff_stores_list: { Args: { p_actor: string }; Returns: Json };
      admin_store_save: {
        Args: {
          p_actor: string;
          p_id: string | null;
          p_code: string;
          p_name: string;
          p_address: string | null;
          p_phone: string | null;
          p_hours: string | null;
          p_is_active: boolean;
          p_key: string;
        };
        Returns: Json;
      };
      admin_staff_store_set: {
        Args: { p_actor: string; p_user: string; p_store_ids: string[]; p_key: string };
        Returns: Json;
      };
      admin_set_customer_store: {
        Args: { p_actor: string; p_user: string; p_store: string; p_reason: string; p_key: string };
        Returns: Json;
      };
      order_set_collection_store: {
        Args: { p_user: string; p_order: string; p_store: string; p_key: string };
        Returns: Json;
      };
      admin_customers_page: {
        Args: {
          p_actor: string;
          p_search: string | null;
          p_limit: number;
          p_offset: number;
          p_store?: string | null;
        };
        Returns: Json;
      };
      admin_set_order_archived: {
        Args: {
          p_actor: string;
          p_order_id: string;
          p_archived: boolean;
          p_reason: string;
          p_idempotency_key: string;
        };
        Returns: Json;
      };
      team_alerts_refresh: { Args: Record<PropertyKey, never>; Returns: number };
      staff_directory: { Args: { p_actor: string }; Returns: Json };
      billing_paypal_sale: {
        Args: {
          p_event: string;
          p_subscription_id: string;
          p_payment_id: string;
          p_sale_id: string;
          p_amount_cents: number | null;
          p_currency: string;
        };
        Returns: Json;
      };
      billing_paypal_subscription_event: {
        Args: { p_subscription_id: string; p_event: string; p_event_id: string };
        Returns: Json;
      };
      commerce_suspension_status: { Args: Record<PropertyKey, never>; Returns: Json };
      commerce_suspend: {
        Args: { p_actor: string; p_slug: string; p_reason: string; p_idempotency_key: string };
        Returns: Json;
      };
      commerce_resume: {
        Args: { p_actor: string; p_reason: string; p_idempotency_key: string };
        Returns: Json;
      };
      billing_set_status: {
        Args: {
          p_actor: string;
          p_slug: string;
          p_status: string;
          p_reason: string | null;
          p_idempotency_key: string;
        };
        Returns: Json;
      };
      billing_set_payment_link: {
        Args: { p_actor: string; p_slug: string; p_url: string | null; p_idempotency_key: string };
        Returns: Json;
      };
      billing_record_payment: {
        Args: {
          p_slug: string;
          p_provider: string;
          p_provider_payment_id: string;
          p_status: string;
          p_amount_cents: number | null;
          p_currency: string;
          p_item_name: string | null;
        };
        Returns: Json;
      };
      staff_find_member: { Args: { p_actor: string; p_email: string }; Returns: Json };
      staff_set_role: {
        Args: { p_actor: string; p_target: string; p_role: string; p_idempotency_key: string };
        Returns: Json;
      };
      team_notification_save: {
        Args: {
          p_actor: string;
          p_id: string | null;
          p_title: string;
          p_body: string;
          p_kind: string;
          p_min_role: string;
          p_status: string;
          p_pinned: boolean;
          p_change_at: string | null;
          p_change_title: string | null;
          p_change_body: string | null;
          p_idempotency_key: string;
        };
        Returns: Json;
      };
      team_notification_mark_read: { Args: { p_actor: string; p_ids: string[] }; Returns: number };
      article_set_like: {
        Args: { p_actor: string; p_article_id: string; p_liked: boolean };
        Returns: Json;
      };
      pos_add_expense: {
        Args: {
          p_actor: string;
          p_amount: number;
          p_category: string;
          p_description: string;
          p_idempotency_key: string;
          p_session_id: string;
        };
        Returns: Json;
      };
      pos_close_session:
        | {
            Args: {
              p_actor: string;
              p_actual_cash: number;
              p_idempotency_key: string;
              p_note: string | null;
              p_session_id: string;
            };
            Returns: Json;
          }
        | {
            Args: {
              p_actor: string;
              p_actual_cash: number;
              p_cash_deposited: number;
              p_idempotency_key: string;
              p_note: string | null;
              p_session_id: string;
            };
            Returns: Json;
          };
      pos_void_expense: {
        Args: {
          p_actor: string;
          p_expense_id: string;
          p_idempotency_key: string;
          p_reason: string;
        };
        Returns: Json;
      };
      pos_complete_sale: {
        Args: {
          p_actor: string;
          p_customer_id: string | null;
          p_discount_reason?: string | null;
          p_idempotency_key: string;
          p_items: Json;
          p_order_discount?: Json | null;
          p_session_id: string;
          p_tenders: Json;
        };
        Returns: Json;
      };
      pos_open_session: {
        Args: {
          p_actor: string;
          p_drawer_id: string;
          p_idempotency_key: string;
          p_opening_float: number;
        };
        Returns: Json;
      };
      pos_refund_sale: {
        Args: {
          p_actor: string;
          p_idempotency_key: string;
          p_items: Json;
          p_payouts: Json;
          p_reason: string;
          p_restock: boolean;
          p_sale_id: string;
          p_session_id: string;
        };
        Returns: Json;
      };
      pos_review_session: {
        Args: { p_actor: string; p_approve: boolean; p_note: string; p_session_id: string };
        Returns: Json;
      };
      pos_upsert_drawer: {
        Args: {
          p_actor: string;
          p_drawer_id: string | null;
          p_is_active: boolean;
          p_location: string | null;
          p_name: string;
          p_store?: string | null;
        };
        Returns: Json;
      };
      products_end_expired_sales: {
        Args: { p_actor?: string | null };
        Returns: number;
      };
      products_start_due_sales: {
        Args: { p_actor?: string | null };
        Returns: number;
      };
      email_budget_status: { Args: Record<PropertyKey, never>; Returns: Json };
      sales_report: {
        Args: { p_actor: string; p_from: string; p_to: string; p_store?: string | null };
        Returns: Json;
      };
      sales_report_email: {
        Args: {
          p_actor: string;
          p_day: string;
          p_idempotency_key: string;
          p_store?: string | null;
        };
        Returns: Json;
      };
      id_credits_summary: { Args: { p_actor: string }; Returns: Json };
      id_credits_top_up: {
        Args: {
          p_actor: string;
          p_credits: number;
          p_note: string | null;
          p_idempotency_key: string;
        };
        Returns: Json;
      };
      id_credits_set_reserve: {
        Args: {
          p_actor: string;
          p_reserved: number;
          p_note: string | null;
          p_idempotency_key: string;
        };
        Returns: Json;
      };
      id_credits_open: { Args: Record<PropertyKey, never>; Returns: boolean };
      pos_void_sale: {
        Args: { p_actor: string; p_idempotency_key: string; p_reason: string; p_sale_id: string };
        Returns: Json;
      };
      stock_quick_adjust: {
        Args: {
          p_actor: string;
          p_delta: number;
          p_idempotency_key: string;
          p_product_id: string;
          p_reason: string;
          p_store?: string | null;
        };
        Returns: Json;
      };
      stock_receive_delivery: {
        Args: {
          p_actor: string;
          p_idempotency_key: string;
          p_lines: Json;
          p_reference: string | null;
          p_store?: string | null;
          p_supplier: string | null;
        };
        Returns: Json;
      };
      stock_take_cancel: {
        Args: { p_actor: string; p_idempotency_key: string; p_stock_take_id: string };
        Returns: Json;
      };
      stock_take_post: {
        Args: { p_actor: string; p_idempotency_key: string; p_stock_take_id: string };
        Returns: Json;
      };
      stock_take_record_count: {
        Args: {
          p_actor: string;
          p_counted: number;
          p_idempotency_key: string;
          p_product_id: string;
          p_stock_take_id: string;
        };
        Returns: Json;
      };
      stock_take_start: {
        Args: {
          p_actor: string;
          p_category: string | null;
          p_idempotency_key: string;
          p_note: string | null;
          p_store?: string | null;
        };
        Returns: Json;
      };
      receive_stock: {
        Args: {
          p_actor: string;
          p_batch_code: string;
          p_expires_at: string | null;
          p_idempotency_key: string;
          p_notes: string | null;
          p_product_id: string;
          p_quantity: number;
          p_store?: string | null;
          p_unit_cost: number | null;
        };
        Returns: Json;
      };
      inventory_availability_for: {
        Args: { p_stores: string[] };
        Returns: {
          available: number;
          batches: number;
          consumed: number;
          expired: number;
          held: number;
          on_hand: number;
          product_id: string;
        }[];
      };
      admin_store_price_set: {
        Args: {
          p_actor: string;
          p_idempotency_key: string;
          p_price: number | null;
          p_product: string;
          p_store: string;
        };
        Returns: Json;
      };
      admin_store_prices_list: {
        Args: { p_actor: string; p_store: string };
        Returns: Json;
      };
      purge_old_idempotency_keys: { Args: { p_retain?: string }; Returns: number };
      release_expired_reservations: { Args: never; Returns: number };
      reserve_order_stock: { Args: { p_order_id: string; p_ttl_minutes?: number }; Returns: Json };
      // </m3-functions>
      current_user_role: {
        Args: never;
        Returns: Database["public"]["Enums"]["app_role"];
      };
      has_at_least_role: {
        Args: { _required: Database["public"]["Enums"]["app_role"] };
        Returns: boolean;
      };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_staff: { Args: never; Returns: boolean };
      order_status_transition_allowed: {
        Args: { p_from: string; p_to: string };
        Returns: boolean;
      };
      transition_order_status: {
        Args: {
          p_actor_user_id: string;
          p_note?: string;
          p_order_id: string;
          p_to_status: string;
        };
        Returns: Database["public"]["Tables"]["orders"]["Row"];
      };
      role_level: {
        Args: { _role: Database["public"]["Enums"]["app_role"] };
        Returns: number;
      };
    };
    Enums: {
      app_role: "admin" | "user" | "customer" | "budtender" | "manager";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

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
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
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
  public: {
    Enums: {
      app_role: ["admin", "user", "customer", "budtender", "manager"],
    },
  },
} as const;
