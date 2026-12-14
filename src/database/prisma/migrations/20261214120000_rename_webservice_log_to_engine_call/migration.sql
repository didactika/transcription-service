-- RenameEnum
ALTER TYPE "operations"."JobWebServiceStatus" RENAME TO "EngineCallStatus";

-- RenameTable
ALTER TABLE "operations"."webservice_log" RENAME TO "engine_call";
ALTER TABLE "operations"."engine_call" RENAME CONSTRAINT "webservice_log_pkey" TO "engine_call_pkey";
ALTER SEQUENCE "operations"."webservice_log_id_seq" RENAME TO "engine_call_id_seq";

-- RenameColumn
ALTER TABLE "operations"."engine_call" RENAME COLUMN "webservice_name" TO "operation";
UPDATE "operations"."engine_call" SET "operation" = substr("operation", 8) WHERE "operation" LIKE 'engine.%';

-- RenameIndex
ALTER INDEX "operations"."webservice_log_status_idx" RENAME TO "engine_call_status_idx";
ALTER INDEX "operations"."webservice_log_webservice_name_status_idx" RENAME TO "engine_call_operation_status_idx";
ALTER INDEX "operations"."webservice_log_created_at_idx" RENAME TO "engine_call_created_at_idx";

-- RenameRetentionTarget
UPDATE "operations"."process_queue" SET "details" = jsonb_set("details", '{target}', '"engine_call"') WHERE "type" = 'RETENTION_CLEANUP' AND "details"->>'target' = 'outbound_call';
