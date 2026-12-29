-- Details the admin gives when setting up their organization.
ALTER TABLE "workspace" ADD COLUMN "industry" TEXT NOT NULL DEFAULT '';
ALTER TABLE "workspace" ADD COLUMN "teamSize" TEXT NOT NULL DEFAULT '';
ALTER TABLE "workspace" ADD COLUMN "country" TEXT NOT NULL DEFAULT '';
ALTER TABLE "workspace" ADD COLUMN "website" TEXT NOT NULL DEFAULT '';
ALTER TABLE "workspace" ADD COLUMN "phone" TEXT NOT NULL DEFAULT '';
ALTER TABLE "workspace" ADD COLUMN "address" TEXT NOT NULL DEFAULT '';
