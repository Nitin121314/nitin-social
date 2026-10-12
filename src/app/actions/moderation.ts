"use server";

import { db } from "@/server/db/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

export async function submitReportAction({
  entityType,
  entityId,
  reportedId,
  reason,
  description
}: {
  entityType: "USER" | "POST" | "REEL" | "COMMENT" | "MESSAGE";
  entityId: string;
  reportedId?: string;
  reason: string;
  description?: string;
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Unauthorized");

  const reporterId = session.user.id;

  // Duplicate spam prevention: Has this user reported this exact entity recently for same reason?
  const existingReport = await db.report.findFirst({
    where: {
      reporterId,
      entityType,
      entityId,
    }
  });

  if (existingReport) {
    // If they already reported it, we can just say success (idempotent style) to prevent spam
    return { success: true, duplicate: true };
  }

  const report = await db.report.create({
    data: {
      reporterId,
      entityType,
      entityId,
      reportedId,
      reason,
      status: "PENDING"
    }
  });

  return { success: true, reportId: report.id };
}
