BEGIN;

ALTER TABLE "users" ALTER COLUMN "global_role" DROP DEFAULT;

ALTER TYPE "GlobalRole" RENAME TO "GlobalRole_old";
CREATE TYPE "GlobalRole" AS ENUM ('SUPER_ADMIN', 'ADMIN', 'USER');

ALTER TABLE "users"
  ALTER COLUMN "global_role" TYPE "GlobalRole"
  USING (
    CASE
      WHEN "global_role"::text IN ('MODERATOR', 'GUEST') THEN 'USER'
      ELSE "global_role"::text
    END
  )::"GlobalRole";

ALTER TABLE "users" ALTER COLUMN "global_role" SET DEFAULT 'USER';
DROP TYPE "GlobalRole_old";

COMMIT;
