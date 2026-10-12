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
  await requireAdmin();
  
  // Note: We don't delete the user to preserve integrity, we would mark them banned.
  // We can just add `isBanned` to User or we can restrict them.
  // Since we don't have isBanned, we could change their password or role to "BANNED".
  await db.user.update({
    where: { id: userId },
    data: { role: "BANNED" }
  });

  revalidatePath("/admin");
  return { success: true };
}
