BEGIN;

LOCK TABLE "users" IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "users"
    GROUP BY lower(btrim("email") COLLATE "C")
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Conflicting account emails differ only by case or surrounding spaces'
      USING HINT = 'Resolve the conflicting accounts before retrying this migration.';
  END IF;
END $$;

UPDATE "users"
SET "email" = lower(btrim("email") COLLATE "C")
WHERE "email" <> lower(btrim("email") COLLATE "C");

-- The existing unique index now applies to canonical addresses for every writer.
ALTER TABLE "users" ADD CONSTRAINT "users_email_normalized_check"
  CHECK ("email" = lower(btrim("email") COLLATE "C"));

COMMIT;
