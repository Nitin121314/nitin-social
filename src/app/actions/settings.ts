"use server";

import { db } from "@/server/db/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { compare, hash } from "bcryptjs";
import { getSettingsEmailIdentifier } from "@/lib/settings-email";

// Change Password — secure server action
export async function changePasswordAction(currentPassword: string, newPassword: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Unauthorized");

  if (!newPassword || newPassword.length < 8) {
    throw new Error("New password must be at least 8 characters.");
  }

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { password: true }
  });

  if (!user?.password) throw new Error("No password set for this account.");

  const isValid = await compare(currentPassword, user.password);
  if (!isValid) throw new Error("Current password is incorrect.");

  const hashed = await hash(newPassword, 12);
  await db.user.update({
    where: { id: session.user.id },
    data: { password: hashed }
  });

  return { success: true };
}

// Delete Account — must use session.user.id, never client-provided id
export async function deleteAccountAction(confirmPassword: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Unauthorized");

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { password: true }
  });

  if (!user?.password) throw new Error("Cannot verify identity. No password set.");

  const isValid = await compare(confirmPassword, user.password);
  if (!isValid) throw new Error("Incorrect password. Account not deleted.");

  // Clean up any pending settings email verification challenge and delete account
  await db.$transaction([
    db.verificationToken.deleteMany({
      where: { identifier: getSettingsEmailIdentifier(session.user.id) },
    }),
    db.user.delete({ where: { id: session.user.id } }),
  ]);

  return { success: true };
}

// Unblock a user
export async function unblockUserAction(blockedId: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Unauthorized");

  await db.blockedUser.deleteMany({
    where: { blockerId: session.user.id, blockedId }
  });

  return { success: true };
}

// Unmute a user
export async function unmuteUserAction(mutedId: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Unauthorized");

  await db.mutedUser.deleteMany({
    where: { muterId: session.user.id, mutedId }
  });

  return { success: true };
}

// Unrestrict a user
export async function unrestrictUserAction(restrictedId: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Unauthorized");

  await db.restrictedUser.deleteMany({
    where: { restricterId: session.user.id, restrictedId }
  });

  return { success: true };
}
