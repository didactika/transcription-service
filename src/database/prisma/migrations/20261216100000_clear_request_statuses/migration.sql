-- AlterEnum
ALTER TYPE "transcription"."RequestStatus" RENAME VALUE 'PLANNING' TO 'PREPARING';
ALTER TYPE "transcription"."RequestStatus" ADD VALUE IF NOT EXISTS 'PREPARED' AFTER 'PREPARING';
ALTER TYPE "transcription"."RequestStatus" ADD VALUE IF NOT EXISTS 'REJECTED' AFTER 'COMPLETED';
ALTER TYPE "transcription"."WindowStatus" ADD VALUE IF NOT EXISTS 'RUNNING' AFTER 'PENDING';

-- CreateEnum
CREATE TYPE "transcription"."RequestStage" AS ENUM ('waiting_lane', 'reading', 'reading_again', 'retrying');
CREATE TYPE "transcription"."RequestWait" AS ENUM ('pipeline', 'requester', 'engine_lane', 'engine_busy', 'engine_outage', 'operator', 'window_slot');

-- AlterTable
ALTER TABLE "transcription"."request" ADD COLUMN "stage" "transcription"."RequestStage",
ADD COLUMN "waiting_for" "transcription"."RequestWait",
ADD COLUMN "media_attempt" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "windows_running" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "transcription"."request_tombstone" (
    "uuid" UUID NOT NULL,
    "owner" VARCHAR(255) NOT NULL,
    "status" "transcription"."RequestStatus" NOT NULL,
    "finished_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "request_tombstone_pkey" PRIMARY KEY ("uuid")
);

-- CreateIndex
CREATE INDEX "request_status_media_requested_at_idx" ON "transcription"."request"("status", "media_requested_at");
CREATE INDEX "request_tombstone_created_at_idx" ON "transcription"."request_tombstone"("created_at");

-- Describe what the requests in flight wait for
UPDATE "transcription"."request" SET "waiting_for" = 'pipeline' WHERE "status" = 'QUEUED' AND NOT ("source" = 'order' AND "media_requests" > 0 AND "media_url" IS NOT NULL);
UPDATE "transcription"."request" SET "status" = 'PREPARING', "stage" = 'waiting_lane', "waiting_for" = 'engine_lane' WHERE "status" = 'QUEUED' AND "source" = 'order' AND "media_requests" > 0 AND "media_url" IS NOT NULL;
UPDATE "transcription"."request" SET "waiting_for" = 'requester' WHERE "status" = 'AWAITING_MEDIA' OR ("status" = 'TRANSCRIBING' AND "media_url" IS NULL);
