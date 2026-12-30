-- Only new tables, so a server still running the previous version isn't affected.

-- GitHub's permanent number for a person or organization. Names can change; this can't.
CREATE TABLE "GithubAccount" (
    "id" TEXT NOT NULL,
    "login" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GithubAccount_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "GithubAccount_login_idx" ON "GithubAccount"("login");

-- One row per pull request and month. Kept when a repository is removed, so removing one
-- doesn't give the checks back.
CREATE TABLE "CheckedPullRequest" (
    "accountId" TEXT NOT NULL,
    "month" DATE NOT NULL,
    "repository" TEXT NOT NULL,
    "prNumber" INTEGER NOT NULL,

    CONSTRAINT "CheckedPullRequest_pkey" PRIMARY KEY ("accountId", "month", "repository", "prNumber")
);

-- A repository whose newest code wasn't stored, because its account has no room for it.
CREATE TABLE "RepositoryHold" (
    "repositoryId" TEXT NOT NULL,
    "neededBytes" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RepositoryHold_pkey" PRIMARY KEY ("repositoryId")
);
ALTER TABLE "RepositoryHold" ADD CONSTRAINT "RepositoryHold_repositoryId_fkey"
    FOREIGN KEY ("repositoryId") REFERENCES "Repository"("id") ON DELETE CASCADE ON UPDATE CASCADE;
