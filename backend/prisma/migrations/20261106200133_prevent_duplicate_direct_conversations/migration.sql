/*
  Warnings:

  - A unique constraint covering the columns `[direct_key]` on the table `conversations` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "conversations" ADD COLUMN     "direct_key" TEXT;

-- Backfill existing direct conversations using the two sorted participant IDs.
UPDATE "conversations" AS conversation
SET "direct_key" = participant_pairs."direct_key"
FROM (
    SELECT
        member."conversation_id",
        string_agg(
            member."user_id"::text,
            ':'
            ORDER BY member."user_id"::text
        ) AS "direct_key"
    FROM "conversation_members" AS member
    INNER JOIN "conversations" AS existing_conversation
        ON existing_conversation."id" = member."conversation_id"
    WHERE existing_conversation."type" = 'DIRECT'
    GROUP BY member."conversation_id"
    HAVING COUNT(*) = 2
) AS participant_pairs
WHERE conversation."id" = participant_pairs."conversation_id";

-- CreateIndex
CREATE UNIQUE INDEX "conversations_direct_key_key" ON "conversations"("direct_key");
