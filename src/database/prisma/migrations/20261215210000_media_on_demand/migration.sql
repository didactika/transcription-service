-- AlterEnum
ALTER TYPE "transcription"."RequestStatus" ADD VALUE IF NOT EXISTS 'AWAITING_MEDIA' AFTER 'QUEUED';

-- AlterTable
ALTER TABLE "transcription"."request" ADD COLUMN "media_requested_at" TIMESTAMPTZ(3),
ADD COLUMN "media_requests" INTEGER NOT NULL DEFAULT 0;
