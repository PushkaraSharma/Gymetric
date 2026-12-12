CREATE TABLE "payment_splits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payment_id" uuid NOT NULL,
	"method" text NOT NULL,
	"amount" double precision NOT NULL
);
--> statement-breakpoint
ALTER TABLE "members" ALTER COLUMN "phone_number" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "branch_settings" ADD COLUMN "require_client_phone" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "message_logs" ADD COLUMN "template_params" jsonb;--> statement-breakpoint
ALTER TABLE "message_logs" ADD COLUMN "header_text" text;--> statement-breakpoint
ALTER TABLE "message_logs" ADD COLUMN "payment_id" uuid;--> statement-breakpoint
ALTER TABLE "payment_splits" ADD CONSTRAINT "payment_splits_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payment_splits_payment" ON "payment_splits" USING btree ("payment_id");--> statement-breakpoint
ALTER TABLE "message_logs" ADD CONSTRAINT "message_logs_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "message_logs_payment" ON "message_logs" USING btree ("payment_id","sent_at");