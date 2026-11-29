-- CreateEnum
CREATE TYPE "TeamMembershipEndReason" AS ENUM ('LEFT', 'REMOVED');

-- CreateTable
CREATE TABLE "team_membership_history" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "previous_role" "TeamRole" NOT NULL,
    "joined_at" TIMESTAMPTZ(6) NOT NULL,
    "ended_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_reason" "TeamMembershipEndReason" NOT NULL,
    "ended_by_id" UUID,

    CONSTRAINT "team_membership_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "team_membership_history_user_id_ended_at_idx" ON "team_membership_history"("user_id", "ended_at");

-- CreateIndex
CREATE INDEX "team_membership_history_team_id_idx" ON "team_membership_history"("team_id");

-- CreateIndex
CREATE INDEX "team_membership_history_ended_by_id_idx" ON "team_membership_history"("ended_by_id");

-- AddForeignKey
ALTER TABLE "team_membership_history" ADD CONSTRAINT "team_membership_history_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_membership_history" ADD CONSTRAINT "team_membership_history_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_membership_history" ADD CONSTRAINT "team_membership_history_ended_by_id_fkey" FOREIGN KEY ("ended_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
