CREATE TABLE "audit" (
	"id" text PRIMARY KEY NOT NULL,
	"actor_id" text NOT NULL,
	"action" text NOT NULL,
	"target" text NOT NULL,
	"detail" jsonb NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "disputes" (
	"id" text PRIMARY KEY NOT NULL,
	"job_id" text NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"body" text NOT NULL,
	"photos" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" text NOT NULL,
	"resolution" text,
	"amount" integer DEFAULT 0 NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "drivers" (
	"user_id" text PRIMARY KEY NOT NULL,
	"status" text NOT NULL,
	"van_size" text NOT NULL,
	"van_model" text NOT NULL,
	"plate" text NOT NULL,
	"van_color" text NOT NULL,
	"capacity_m3" real NOT NULL,
	"online" boolean DEFAULT false NOT NULL,
	"location" geometry(Point,4326) NOT NULL,
	"heading" real DEFAULT 0 NOT NULL,
	"location_at" bigint DEFAULT 0 NOT NULL,
	"home" jsonb NOT NULL,
	"jobs_done" integer DEFAULT 0 NOT NULL,
	"acceptance" real DEFAULT 0.95 NOT NULL,
	"cash_owed" integer DEFAULT 0 NOT NULL,
	"balance" integer DEFAULT 0 NOT NULL,
	"docs" jsonb NOT NULL,
	"sim" boolean DEFAULT false NOT NULL,
	"corridors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"intercity" boolean DEFAULT false NOT NULL,
	"push_token" text,
	"created_at" bigint NOT NULL,
	CONSTRAINT "drivers_balance_nonneg" CHECK ("drivers"."cash_owed" >= 0)
);
--> statement-breakpoint
CREATE TABLE "incidents" (
	"id" text PRIMARY KEY NOT NULL,
	"job_id" text,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"lat" real,
	"lng" real,
	"status" text NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"customer_id" text NOT NULL,
	"driver_id" text,
	"mode" text NOT NULL,
	"status" text NOT NULL,
	"van_size" text NOT NULL,
	"helpers" integer NOT NULL,
	"category" text NOT NULL,
	"items" jsonb NOT NULL,
	"photos" jsonb NOT NULL,
	"pickup" jsonb NOT NULL,
	"dropoff" jsonb NOT NULL,
	"pickup_point" geometry(Point,4326) NOT NULL,
	"dropoff_point" geometry(Point,4326) NOT NULL,
	"stops" jsonb NOT NULL,
	"scheduled_at" bigint,
	"window_start" bigint,
	"window_end" bigint,
	"price" jsonb NOT NULL,
	"total" integer NOT NULL,
	"payment" text NOT NULL,
	"payment_status" text DEFAULT 'not_required' NOT NULL,
	"promo" text,
	"status_log" jsonb NOT NULL,
	"pin" text NOT NULL,
	"proof" jsonb NOT NULL,
	"rating" integer,
	"rating_tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"tip" integer DEFAULT 0 NOT NULL,
	"driver_rating_of_customer" integer,
	"offer" jsonb,
	"offer_driver_id" text,
	"chain_id" text,
	"route_id" text,
	"share_token" text NOT NULL,
	"extras" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"waiting_started_at" bigint,
	"cancel_reason" text,
	"volume_m3" real DEFAULT 0 NOT NULL,
	"intercity" boolean DEFAULT false NOT NULL,
	"start_pos" jsonb,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" text PRIMARY KEY NOT NULL,
	"job_id" text NOT NULL,
	"sender_id" text NOT NULL,
	"body" text NOT NULL,
	"image" text,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"link" text,
	"read" boolean DEFAULT false NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" text PRIMARY KEY NOT NULL,
	"purpose" text NOT NULL,
	"job_id" text,
	"user_id" text NOT NULL,
	"provider" text NOT NULL,
	"provider_ref" text,
	"method" text NOT NULL,
	"amount" integer NOT NULL,
	"status" text NOT NULL,
	"checkout_url" text,
	"raw" jsonb,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payouts" (
	"id" text PRIMARY KEY NOT NULL,
	"driver_id" text NOT NULL,
	"amount" integer NOT NULL,
	"method" text NOT NULL,
	"status" text NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "routes" (
	"id" text PRIMARY KEY NOT NULL,
	"driver_id" text NOT NULL,
	"from_stop" jsonb NOT NULL,
	"to_stop" jsonb NOT NULL,
	"from_point" geometry(Point,4326) NOT NULL,
	"to_point" geometry(Point,4326) NOT NULL,
	"depart_at" bigint NOT NULL,
	"free_m3" real NOT NULL,
	"status" text NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"token_hash" text NOT NULL,
	"user_id" text NOT NULL,
	"client" text NOT NULL,
	"user_agent" text,
	"created_at" bigint NOT NULL,
	"last_seen_at" bigint NOT NULL,
	"expires_at" bigint NOT NULL,
	"revoked_at" bigint
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"phone" text NOT NULL,
	"name" text NOT NULL,
	"role" text NOT NULL,
	"lang" text DEFAULT 'en' NOT NULL,
	"avatar" text DEFAULT '' NOT NULL,
	"rating" real DEFAULT 5 NOT NULL,
	"rating_count" integer DEFAULT 0 NOT NULL,
	"company" text,
	"saved_places" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"wallet" integer DEFAULT 0 NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "webhook_events" (
	"id" text PRIMARY KEY NOT NULL,
	"provider" text NOT NULL,
	"received_at" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_driver_id_users_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_driver_id_users_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routes" ADD CONSTRAINT "routes_driver_id_users_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_created_idx" ON "audit" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "drivers_location_gist" ON "drivers" USING gist ("location");--> statement-breakpoint
CREATE INDEX "drivers_dispatch_idx" ON "drivers" USING btree ("status","online");--> statement-breakpoint
CREATE INDEX "jobs_customer_idx" ON "jobs" USING btree ("customer_id","created_at");--> statement-breakpoint
CREATE INDEX "jobs_driver_idx" ON "jobs" USING btree ("driver_id","status");--> statement-breakpoint
CREATE INDEX "jobs_status_idx" ON "jobs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "jobs_offer_driver_idx" ON "jobs" USING btree ("offer_driver_id");--> statement-breakpoint
CREATE UNIQUE INDEX "jobs_share_key" ON "jobs" USING btree ("share_token");--> statement-breakpoint
CREATE UNIQUE INDEX "jobs_code_key" ON "jobs" USING btree ("code");--> statement-breakpoint
CREATE INDEX "jobs_pickup_gist" ON "jobs" USING gist ("pickup_point");--> statement-breakpoint
CREATE INDEX "jobs_dropoff_gist" ON "jobs" USING gist ("dropoff_point");--> statement-breakpoint
CREATE UNIQUE INDEX "jobs_one_active_per_driver" ON "jobs" USING btree ("driver_id") WHERE "jobs"."status" in ('accepted','arriving','arrived','loading','in_transit','unloading');--> statement-breakpoint
CREATE INDEX "messages_job_idx" ON "messages" USING btree ("job_id","created_at");--> statement-breakpoint
CREATE INDEX "notifications_user_idx" ON "notifications" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "payments_job_idx" ON "payments" USING btree ("job_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_provider_ref_key" ON "payments" USING btree ("provider","provider_ref");--> statement-breakpoint
CREATE INDEX "routes_status_idx" ON "routes" USING btree ("status","depart_at");--> statement-breakpoint
CREATE INDEX "routes_from_gist" ON "routes" USING gist ("from_point");--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_token_key" ON "sessions" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_phone_key" ON "users" USING btree ("phone");--> statement-breakpoint
CREATE INDEX "users_role_idx" ON "users" USING btree ("role");