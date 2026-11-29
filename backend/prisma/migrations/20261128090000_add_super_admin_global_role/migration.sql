-- SUPER_ADMIN is the platform-wide administrator. Existing ADMIN accounts
-- keep their team-administration permissions but no longer receive access to
-- the platform Admin Console.
ALTER TABLE "users"
  ALTER COLUMN "global_role" DROP DEFAULT;

ALTER TYPE "GlobalRole" RENAME TO "GlobalRole_old";

CREATE TYPE "GlobalRole" AS ENUM (
  'SUPER_ADMIN',
  'ADMIN',
  'USER',
  'MODERATOR',
  'GUEST'
);

ALTER TABLE "users"
  ALTER COLUMN "global_role" TYPE "GlobalRole"
  USING (
    CASE
      WHEN "id" = '66666666-6666-4666-8666-666666666666'::uuid
        AND "global_role"::text = 'ADMIN'
      THEN 'SUPER_ADMIN'
      ELSE "global_role"::text
    END
  )::"GlobalRole";

ALTER TABLE "users"
  ALTER COLUMN "global_role" SET DEFAULT 'USER';

DROP TYPE "GlobalRole_old";
