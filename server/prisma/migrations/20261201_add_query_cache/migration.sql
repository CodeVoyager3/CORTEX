CREATE TABLE IF NOT EXISTS "QueryCache" (
  "id" TEXT NOT NULL,
  "repositoryId" TEXT NOT NULL,
  "mode" TEXT NOT NULL,
  "responseJson" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "QueryCache_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "QueryCache_repositoryId_idx" ON "QueryCache"("repositoryId");
