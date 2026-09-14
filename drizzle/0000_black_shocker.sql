CREATE TABLE "cadence_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" text NOT NULL,
	"queue" text DEFAULT 'default' NOT NULL,
	"payload" jsonb NOT NULL,
	"payload_version" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"priority" integer DEFAULT 0 NOT NULL,
	"run_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone,
	"recurrence" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 3 NOT NULL,
	"locked_by" text,
	"locked_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cadence_jobs_status" CHECK ("cadence_jobs"."status" in ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
	CONSTRAINT "cadence_jobs_recurrence" CHECK ("cadence_jobs"."recurrence" in ('daily', 'weekly', 'biweekly', 'monthly')),
	CONSTRAINT "cadence_jobs_attempts" CHECK ("cadence_jobs"."attempts" >= 0 and "cadence_jobs"."max_attempts" between 1 and 100),
	CONSTRAINT "cadence_jobs_priority" CHECK ("cadence_jobs"."priority" between 0 and 100),
	CONSTRAINT "cadence_jobs_expiry" CHECK ("cadence_jobs"."expires_at" is null or "cadence_jobs"."expires_at" > "cadence_jobs"."run_at"),
	CONSTRAINT "cadence_jobs_payload_object" CHECK (jsonb_typeof("cadence_jobs"."payload") = 'object')
);
--> statement-breakpoint
CREATE TABLE "cadence_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"input_token_address" text NOT NULL,
	"input_token_symbol" text NOT NULL,
	"output_token_address" text NOT NULL,
	"output_token_symbol" text NOT NULL,
	"frequency" text NOT NULL,
	"input_amount_base_units" text NOT NULL,
	"input_token_decimals" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cadence_plans_distinct_tokens" CHECK ("cadence_plans"."input_token_address" <> "cadence_plans"."output_token_address")
);
--> statement-breakpoint
CREATE INDEX "cadence_jobs_poll_idx" ON "cadence_jobs" USING btree ("queue","status","run_at","priority");--> statement-breakpoint
CREATE INDEX "cadence_jobs_created_idx" ON "cadence_jobs" USING btree ("created_at","id");