-- CreateEnum
CREATE TYPE "AdminAccessRequestStatus" AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED',
    'CANCELLED'
);

-- CreateTable
CREATE TABLE "admin_access_requests" (
    "id" UUID NOT NULL,
    "requester_id" UUID NOT NULL,
    "status" "AdminAccessRequestStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT NOT NULL,
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "review_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "admin_access_requests_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "admin_access_requests_reviewed_at_status_check" CHECK (
        ("status" IN ('PENDING', 'CANCELLED') AND "reviewed_at" IS NULL)
        OR
        ("status" IN ('APPROVED', 'REJECTED') AND "reviewed_at" IS NOT NULL)
    )
);

-- Support the current user's request history and status lookup.
CREATE INDEX "admin_access_requests_requester_id_status_created_at_idx"
ON "admin_access_requests"("requester_id", "status", "created_at");

-- Support the system-admin review queue.
CREATE INDEX "admin_access_requests_status_created_at_idx"
ON "admin_access_requests"("status", "created_at");

CREATE INDEX "admin_access_requests_reviewed_by_id_idx"
ON "admin_access_requests"("reviewed_by_id");

-- A user can keep historical requests, but can have only one active request.
CREATE UNIQUE INDEX "admin_access_requests_one_pending_per_requester_idx"
ON "admin_access_requests"("requester_id")
WHERE "status" = 'PENDING';

-- AddForeignKey
ALTER TABLE "admin_access_requests"
ADD CONSTRAINT "admin_access_requests_requester_id_fkey"
FOREIGN KEY ("requester_id") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_access_requests"
ADD CONSTRAINT "admin_access_requests_reviewed_by_id_fkey"
FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
