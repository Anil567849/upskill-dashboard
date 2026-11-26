-- Hand-edited so it works on a DB that already has coaches:
-- existing rows get an unusable hash ('!' never verifies), so they must be given a password before they can log in.
ALTER TABLE "coaches" ADD COLUMN "password_hash" text;--> statement-breakpoint
UPDATE "coaches" SET "password_hash" = '!' WHERE "password_hash" IS NULL;--> statement-breakpoint
ALTER TABLE "coaches" ALTER COLUMN "password_hash" SET NOT NULL;
