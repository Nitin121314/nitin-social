"use server";

import { db } from "@/server/db/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { revalidatePath } from "next/cache";

async function requireAdmin() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Unauthorized");
  
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { role: true }
  });

  if (!user || (user.role !== "ADMIN" && user.role !== "MODERATOR")) {
    throw new Error("Forbidden: Admin access required");
  }
  return session.user;
}

export async function dismissReportAction(reportId: string) {
  await requireAdmin();

  await db.report.update({
    where: { id: reportId },
    data: { status: "DISMISSED" }
  });

  revalidatePath("/admin");
  return { success: true };
}

export async function resolveReportAction(reportId: string) {
  await requireAdmin();

  // Mark as resolved. An admin might also delete the underlying content in a real scenario,
  // but for safety, resolving the report acknowledges it was handled.
  await db.report.update({
    where: { id: reportId },
    data: { status: "RESOLVED" }
  });

  revalidatePath("/admin");
  return { success: true };
}

export async function deleteReportedContentAction(reportId: string, entityType: string, entityId: string) {
  await requireAdmin();

  // 1. Delete content
  if (entityType === "POST") {
    await db.post.deleteMany({ where: { id: entityId } });
  } else if (entityType === "REEL") {
    await db.reel.deleteMany({ where: { id: entityId } });
  } else if (entityType === "COMMENT") {
    await db.comment.deleteMany({ where: { id: entityId } });
  }

  // 2. Resolve the report
  await db.report.update({
    where: { id: reportId },
    data: { status: "RESOLVED" }
  });

  revalidatePath("/admin");
  return { success: true };
}

export async function banUserAction(userId: string) {
  const adminUser = await requireAdmin();

  if (!userId || typeof userId !== "string") {
    throw new Error("Invalid user ID");
  }

  if (adminUser.id === userId) {
    throw new Error("You cannot ban your own account");
  }

  const targetUser = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true },
  });

  if (!targetUser) {
    throw new Error("User not found");
  }

  if (targetUser.role === "ADMIN") {
    throw new Error("Cannot ban an ADMIN account");
  }

  await db.user.update({
    where: { id: userId },
    data: { role: "BANNED" }
  });

  revalidatePath("/admin");
  return { success: true };
}
