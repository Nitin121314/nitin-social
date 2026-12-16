-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "verificationTier" TEXT NOT NULL DEFAULT 'NONE';

-- AlterTable
ALTER TABLE "VerificationApplication" ADD COLUMN     "adminNotes" TEXT,
ADD COLUMN     "entityName" TEXT,
ADD COLUMN     "tier" TEXT NOT NULL DEFAULT 'BLUE',
ADD COLUMN     "tierDetails" JSONB;

-- AlterTable
ALTER TABLE "VerificationSubscription" ADD COLUMN     "tier" TEXT NOT NULL DEFAULT 'BLUE';

-- CreateTable
CREATE TABLE "VerificationAuditLog" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VerificationAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VerificationAuditLog_applicationId_createdAt_idx" ON "VerificationAuditLog"("applicationId", "createdAt");

-- CreateIndex
CREATE INDEX "VerificationAuditLog_actorId_idx" ON "VerificationAuditLog"("actorId");

-- CreateIndex
CREATE INDEX "VerificationApplication_tier_status_idx" ON "VerificationApplication"("tier", "status");

-- AddForeignKey
ALTER TABLE "VerificationAuditLog" ADD CONSTRAINT "VerificationAuditLog_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "VerificationApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill existing verified profiles:
-- existing isVerified = true -> verificationTier = 'BLUE'
-- all other profiles retain 'NONE' default
UPDATE "Profile"
SET "verificationTier" = 'BLUE'
WHERE "isVerified" = true
  AND "verificationTier" <> 'BLUE';
