-- Attendance: when people clock in and out, with their end-of-day (EOD) report.
-- Only adds a table. Nothing that is already there changes.

CREATE TABLE "attendance" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "clockIn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "clockOut" TIMESTAMP(3),
    "report" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "attendance_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "attendance_workspaceId_clockIn_idx" ON "attendance"("workspaceId", "clockIn");
CREATE INDEX "attendance_workspaceId_userId_clockIn_idx" ON "attendance"("workspaceId", "userId", "clockIn");
CREATE INDEX "attendance_userId_idx" ON "attendance"("userId");
-- Nobody can be clocked in twice in one workspace, even with two quick clicks.
CREATE UNIQUE INDEX "attendance_open_key" ON "attendance"("workspaceId", "userId") WHERE "clockOut" IS NULL;
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
