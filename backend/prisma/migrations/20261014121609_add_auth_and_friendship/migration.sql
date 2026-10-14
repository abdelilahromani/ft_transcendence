/*
  Warnings:

  - A unique constraint covering the columns `[intra_id]` on the table `users` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('WAITING', 'ACCEPTED');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "intra_id" TEXT,
ADD COLUMN     "password_hash" TEXT;

-- CreateTable
CREATE TABLE "friendships" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "RequestStatus" NOT NULL DEFAULT 'WAITING',
    "requestor_id" UUID NOT NULL,
    "receiver_id" UUID NOT NULL,

    CONSTRAINT "friendships_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "friendships_requestor_id_receiver_id_key" ON "friendships"("requestor_id", "receiver_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_intra_id_key" ON "users"("intra_id");

-- AddForeignKey
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_requestor_id_fkey" FOREIGN KEY ("requestor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_receiver_id_fkey" FOREIGN KEY ("receiver_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
