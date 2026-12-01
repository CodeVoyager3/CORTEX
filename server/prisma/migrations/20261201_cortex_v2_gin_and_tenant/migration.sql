-- CORTEX v2.0 Migration: rename calledBy -> calls, add resolvedImports + GIN indexes, and add tenant/demo columns

ALTER TABLE "Installation" ADD COLUMN IF NOT EXISTS "githubUserId" TEXT;
CREATE INDEX IF NOT EXISTS "Installation_githubUserId_idx" ON "Installation"("githubUserId");

ALTER TABLE "Repository" ADD COLUMN IF NOT EXISTS "ownerId" TEXT;
ALTER TABLE "Repository" ADD COLUMN IF NOT EXISTS "isPublicDemo" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS "Repository_ownerId_idx" ON "Repository"("ownerId");
CREATE INDEX IF NOT EXISTS "Repository_isPublicDemo_idx" ON "Repository"("isPublicDemo");

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'CodeChunk' AND column_name = 'calledBy'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'CodeChunk' AND column_name = 'calls'
  ) THEN
    ALTER TABLE "CodeChunk" RENAME COLUMN "calledBy" TO "calls";
  END IF;
END $$;

ALTER TABLE "CodeChunk" ADD COLUMN IF NOT EXISTS "resolvedImports" TEXT[] DEFAULT ARRAY[]::TEXT[];
CREATE INDEX IF NOT EXISTS "CodeChunk_calls_idx" ON "CodeChunk" USING GIN ("calls");
CREATE INDEX IF NOT EXISTS "CodeChunk_resolvedImports_idx" ON "CodeChunk" USING GIN ("resolvedImports");
CREATE INDEX IF NOT EXISTS "Issue_reviewId_idx" ON "Issue"("reviewId");
