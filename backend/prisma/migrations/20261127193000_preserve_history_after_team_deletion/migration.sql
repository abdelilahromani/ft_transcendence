-- Store the team display data on each historical membership so the record can
-- remain readable after the original team is deleted.
ALTER TABLE "team_membership_history"
ADD COLUMN "team_name" TEXT,
ADD COLUMN "team_description" TEXT;

UPDATE "team_membership_history" AS history
SET
  "team_name" = team."name",
  "team_description" = team."description"
FROM "teams" AS team
WHERE history."team_id" = team."id";

ALTER TABLE "team_membership_history"
ALTER COLUMN "team_name" SET NOT NULL;

-- team_id intentionally remains as the original team identifier, but is no
-- longer a foreign key because the historical snapshot outlives that team.
ALTER TABLE "team_membership_history"
DROP CONSTRAINT "team_membership_history_team_id_fkey";
