-- AlterEnum
ALTER TYPE "operations"."EngineCallStatus" ADD VALUE IF NOT EXISTS 'retrying';

-- AlterTable
ALTER TABLE "operations"."engine_call" ADD COLUMN "call_key" VARCHAR(200),
ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE UNIQUE INDEX "engine_call_call_key_key" ON "operations"."engine_call"("call_key");
