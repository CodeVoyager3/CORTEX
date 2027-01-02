-- CreateTable
CREATE TABLE "UptimeSlot" (
    "start" TIMESTAMP(3) NOT NULL,
    "checks" INTEGER NOT NULL DEFAULT 0,
    "database" INTEGER NOT NULL DEFAULT 0,
    "jobs" INTEGER NOT NULL DEFAULT 0,
    "github" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "UptimeSlot_pkey" PRIMARY KEY ("start")
);
