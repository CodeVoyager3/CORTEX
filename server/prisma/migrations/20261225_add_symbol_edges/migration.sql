CREATE TABLE IF NOT EXISTS "SymbolEdge" (
    "id" TEXT NOT NULL,
    "repositoryId" TEXT NOT NULL,
    "fromFile" TEXT NOT NULL,
    "fromSymbol" TEXT NOT NULL,
    "fromLine" INTEGER NOT NULL,
    "toFile" TEXT NOT NULL,
    "toSymbol" TEXT NOT NULL,
    "toLine" INTEGER NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'call',

    CONSTRAINT "SymbolEdge_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SymbolEdge_repositoryId_toFile_toSymbol_idx"
    ON "SymbolEdge"("repositoryId", "toFile", "toSymbol");

CREATE INDEX IF NOT EXISTS "SymbolEdge_repositoryId_fromFile_fromSymbol_idx"
    ON "SymbolEdge"("repositoryId", "fromFile", "fromSymbol");

ALTER TABLE "SymbolEdge"
    ADD CONSTRAINT "SymbolEdge_repositoryId_fkey"
    FOREIGN KEY ("repositoryId") REFERENCES "Repository"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
