-- The stretches the engine left out of a result for review, because its model kept writing the same word or phrase there. Added columns only, with a constant default: PostgreSQL stores the default once instead of rewriting the rows, and no existing value changes.
ALTER TABLE "transcription"."media_window" ADD COLUMN "review" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "transcription"."transcript" ADD COLUMN "review" JSONB NOT NULL DEFAULT '[]';
