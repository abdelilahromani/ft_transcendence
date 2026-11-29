BEGIN;

-- Add the controlling system-admin reference as nullable while existing rows
-- are checked and backfilled. It becomes required later in this migration.
ALTER TABLE "teams" ADD COLUMN "admin_id" UUID;

-- Every existing team must have exactly one legacy OWNER membership. Under the
-- new account-role contract, legacy owners become system ADMIN users so they
-- keep control of the teams they created before OWNER is removed.
DO $$
DECLARE
    invalid_owner_count INTEGER;
BEGIN
    SELECT COUNT(*)
    INTO invalid_owner_count
    FROM (
        SELECT t."id"
        FROM "teams" AS t
        LEFT JOIN "team_members" AS tm
            ON tm."team_id" = t."id"
            AND tm."role" = 'OWNER'
        GROUP BY t."id"
        HAVING COUNT(tm."user_id") <> 1
    ) AS invalid_teams;

    IF invalid_owner_count > 0 THEN
        RAISE EXCEPTION
            'Cannot migrate team admins: % team(s) do not have exactly one OWNER',
            invalid_owner_count;
    END IF;
END $$;

-- Preserve the authority of every legacy owner by promoting the account before
-- connecting it to the new system-admin-only team relation. Existing ADMIN
-- accounts remain unchanged.
UPDATE "users" AS u
SET "global_role" = 'ADMIN'
FROM "team_members" AS tm
WHERE tm."user_id" = u."id"
  AND tm."role" = 'OWNER'
  AND u."global_role" <> 'ADMIN';

-- The verified and promoted OWNER becomes the team's controlling system admin.
UPDATE "teams" AS t
SET "admin_id" = tm."user_id"
FROM "team_members" AS tm
WHERE tm."team_id" = t."id"
  AND tm."role" = 'OWNER';

-- The system admin is represented by teams.admin_id, not by TeamMember.
DELETE FROM "team_members"
WHERE "role" = 'OWNER';

ALTER TABLE "teams" ALTER COLUMN "admin_id" SET NOT NULL;

CREATE INDEX "teams_admin_id_idx" ON "teams"("admin_id");

ALTER TABLE "teams"
ADD CONSTRAINT "teams_admin_id_fkey"
FOREIGN KEY ("admin_id") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- PostgreSQL cannot remove an enum value directly. Rebuild TeamRole only
-- after all OWNER rows have been migrated and removed.
ALTER TABLE "team_members" ALTER COLUMN "role" DROP DEFAULT;

CREATE TYPE "TeamRole_new" AS ENUM ('MANAGER', 'MEMBER');

ALTER TABLE "team_members"
ALTER COLUMN "role" TYPE "TeamRole_new"
USING ("role"::text::"TeamRole_new");

DROP TYPE "TeamRole";
ALTER TYPE "TeamRole_new" RENAME TO "TeamRole";

ALTER TABLE "team_members"
ALTER COLUMN "role" SET DEFAULT 'MEMBER';

COMMIT;
