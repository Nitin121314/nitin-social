-- AlterTable
ALTER TABLE "User" ADD COLUMN "mobileVerified" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "PendingSignup" ADD COLUMN "mobileOtpHash" TEXT;
ALTER TABLE "PendingSignup" ADD COLUMN "emailOtpHash" TEXT;
ALTER TABLE "PendingSignup" ADD COLUMN "mobileVerified" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "PendingSignup" ADD COLUMN "emailVerified" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "PendingSignup_expiresAt_idx" ON "PendingSignup"("expiresAt");
