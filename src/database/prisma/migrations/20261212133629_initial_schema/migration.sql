-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "operations";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "resilientmq";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "transcription";

-- CreateEnum
CREATE TYPE "operations"."ProcessStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'RETRYING', 'CANCELED', 'SKIPPED', 'MISSING_INFORMATION');

-- CreateEnum
CREATE TYPE "operations"."ProcessType" AS ENUM ('TRANSCRIPTION_PLAN', 'TRANSCRIPTION_WINDOW', 'TRANSCRIPTION_ASSEMBLY', 'MEDIA_RELEASE', 'RETENTION_CLEANUP');

-- CreateEnum
CREATE TYPE "operations"."JobWebServiceStatus" AS ENUM ('started', 'completed', 'failed');

-- CreateEnum
CREATE TYPE "transcription"."RequestStatus" AS ENUM ('QUEUED', 'PLANNING', 'TRANSCRIBING', 'ASSEMBLING', 'COMPLETED', 'FAILED', 'CANCELED');

-- CreateEnum
CREATE TYPE "transcription"."RequestPriority" AS ENUM ('high', 'normal', 'low');

-- CreateEnum
CREATE TYPE "transcription"."RequestSource" AS ENUM ('api', 'order');

-- CreateEnum
CREATE TYPE "transcription"."WindowStatus" AS ENUM ('PENDING', 'DONE');

-- CreateTable
CREATE TABLE "operations"."process_queue" (
    "id" SERIAL NOT NULL,
    "type" "operations"."ProcessType" NOT NULL,
    "status" "operations"."ProcessStatus" NOT NULL,
    "details" JSONB NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 100,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "dedupe_key" VARCHAR(255),
    "available_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_by" VARCHAR(100),
    "locked_at" TIMESTAMPTZ(3),
    "last_error" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "process_queue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operations"."webservice_log" (
    "id" SERIAL NOT NULL,
    "webservice_name" TEXT NOT NULL,
    "status" "operations"."JobWebServiceStatus" NOT NULL DEFAULT 'started',
    "details" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webservice_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operations"."audit_log" (
    "id" BIGSERIAL NOT NULL,
    "subject" VARCHAR(255) NOT NULL,
    "action" VARCHAR(80) NOT NULL,
    "target" VARCHAR(255) NOT NULL,
    "target_uuid" UUID,
    "result" VARCHAR(40) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operations"."deleted_record" (
    "id" SERIAL NOT NULL,
    "model_name" VARCHAR(50) NOT NULL,
    "key" VARCHAR(1100) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deleted_record_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resilientmq"."inbox_events" (
    "id" TEXT NOT NULL,
    "namespace" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "type" TEXT,
    "payloadJson" JSONB NOT NULL,
    "routingKey" TEXT,
    "propertiesJson" JSONB,
    "status" TEXT NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "instanceId" TEXT,
    "fencingToken" TEXT,
    "leaseExpiresAt" TIMESTAMP(3),
    "lastAttemptAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "errorName" TEXT,
    "errorMessage" TEXT,
    "errorStack" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resilientmq"."outbox_events" (
    "id" TEXT NOT NULL,
    "namespace" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "type" TEXT,
    "payloadJson" JSONB NOT NULL,
    "routingKey" TEXT,
    "propertiesJson" JSONB,
    "status" TEXT NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "serviceId" TEXT,
    "instanceId" TEXT,
    "fencingToken" TEXT,
    "leaseExpiresAt" TIMESTAMP(3),
    "nextAttemptAt" TIMESTAMP(3),
    "lastAttemptAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "errorName" TEXT,
    "errorMessage" TEXT,
    "errorStack" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resilientmq"."metric_events" (
    "id" TEXT NOT NULL,
    "namespace" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL,
    "messageId" TEXT,
    "serviceId" TEXT,
    "instanceId" TEXT,
    "attempt" INTEGER,
    "durationMs" INTEGER,
    "errorName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "metric_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transcription"."request" (
    "uuid" UUID NOT NULL,
    "reference" VARCHAR(200),
    "priority" "transcription"."RequestPriority" NOT NULL DEFAULT 'normal',
    "source" "transcription"."RequestSource" NOT NULL,
    "owner" VARCHAR(255) NOT NULL,
    "media_url" TEXT,
    "media_host" VARCHAR(255) NOT NULL,
    "media_content_type" VARCHAR(255),
    "options" JSONB NOT NULL,
    "status" "transcription"."RequestStatus" NOT NULL,
    "history" JSONB NOT NULL,
    "language" VARCHAR(16),
    "languages" JSONB,
    "media_id" VARCHAR(64),
    "duration_ms" INTEGER,
    "speech_ms" INTEGER,
    "windows_total" INTEGER NOT NULL DEFAULT 0,
    "windows_done" INTEGER NOT NULL DEFAULT 0,
    "failure" JSONB,
    "started_at" TIMESTAMPTZ(3),
    "finished_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "request_pkey" PRIMARY KEY ("uuid")
);

-- CreateTable
CREATE TABLE "transcription"."media_window" (
    "request_uuid" UUID NOT NULL,
    "index" INTEGER NOT NULL,
    "start_ms" INTEGER NOT NULL,
    "end_ms" INTEGER NOT NULL,
    "regions" JSONB NOT NULL,
    "status" "transcription"."WindowStatus" NOT NULL DEFAULT 'PENDING',
    "words" JSONB,
    "models" JSONB,
    "compute_ms" INTEGER,
    "done_at" TIMESTAMPTZ(3),

    CONSTRAINT "media_window_pkey" PRIMARY KEY ("request_uuid","index")
);

-- CreateTable
CREATE TABLE "transcription"."transcript" (
    "request_uuid" UUID NOT NULL,
    "language" VARCHAR(16),
    "languages" JSONB NOT NULL,
    "duration_ms" INTEGER NOT NULL,
    "segments" JSONB NOT NULL,
    "words" JSONB,
    "segment_count" INTEGER NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "bytes" INTEGER NOT NULL,
    "models" JSONB NOT NULL,
    "compute_ms" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "transcript_pkey" PRIMARY KEY ("request_uuid")
);

-- CreateIndex
CREATE INDEX "process_queue_type_status_available_at_priority_idx" ON "operations"."process_queue"("type", "status", "available_at", "priority");

-- CreateIndex
CREATE INDEX "process_queue_status_locked_at_idx" ON "operations"."process_queue"("status", "locked_at");

-- CreateIndex
CREATE UNIQUE INDEX "process_queue_dedupe_key_key" ON "operations"."process_queue"("dedupe_key");

-- CreateIndex
CREATE INDEX "webservice_log_status_idx" ON "operations"."webservice_log"("status");

-- CreateIndex
CREATE INDEX "webservice_log_webservice_name_status_idx" ON "operations"."webservice_log"("webservice_name", "status");

-- CreateIndex
CREATE INDEX "webservice_log_created_at_idx" ON "operations"."webservice_log"("created_at");

-- CreateIndex
CREATE INDEX "audit_log_created_at_idx" ON "operations"."audit_log"("created_at");

-- CreateIndex
CREATE INDEX "audit_log_target_uuid_idx" ON "operations"."audit_log"("target_uuid");

-- CreateIndex
CREATE INDEX "deleted_record_expires_at_idx" ON "operations"."deleted_record"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "deleted_record_model_name_key_key" ON "operations"."deleted_record"("model_name", "key");

-- CreateIndex
CREATE INDEX "inbox_events_namespace_status_leaseExpiresAt_idx" ON "resilientmq"."inbox_events"("namespace", "status", "leaseExpiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "inbox_events_namespace_serviceId_messageId_key" ON "resilientmq"."inbox_events"("namespace", "serviceId", "messageId");

-- CreateIndex
CREATE INDEX "outbox_events_namespace_status_nextAttemptAt_leaseExpiresAt_idx" ON "resilientmq"."outbox_events"("namespace", "status", "nextAttemptAt", "leaseExpiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "outbox_events_namespace_messageId_key" ON "resilientmq"."outbox_events"("namespace", "messageId");

-- CreateIndex
CREATE INDEX "metric_events_namespace_timestamp_idx" ON "resilientmq"."metric_events"("namespace", "timestamp");

-- CreateIndex
CREATE INDEX "metric_events_namespace_name_timestamp_idx" ON "resilientmq"."metric_events"("namespace", "name", "timestamp");

-- CreateIndex
CREATE INDEX "request_owner_created_at_uuid_idx" ON "transcription"."request"("owner", "created_at", "uuid");

-- CreateIndex
CREATE INDEX "request_created_at_uuid_idx" ON "transcription"."request"("created_at", "uuid");

-- CreateIndex
CREATE INDEX "request_status_finished_at_idx" ON "transcription"."request"("status", "finished_at");

-- CreateIndex
CREATE INDEX "request_reference_idx" ON "transcription"."request"("reference");

-- CreateIndex
CREATE INDEX "transcript_expires_at_idx" ON "transcription"."transcript"("expires_at");

-- AddForeignKey
ALTER TABLE "transcription"."media_window" ADD CONSTRAINT "media_window_request_uuid_fkey" FOREIGN KEY ("request_uuid") REFERENCES "transcription"."request"("uuid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transcription"."transcript" ADD CONSTRAINT "transcript_request_uuid_fkey" FOREIGN KEY ("request_uuid") REFERENCES "transcription"."request"("uuid") ON DELETE CASCADE ON UPDATE CASCADE;
