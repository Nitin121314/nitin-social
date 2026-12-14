"use server";

import { db } from "@/server/db/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { del } from "@vercel/blob";
import { revalidatePath } from "next/cache";
import { isBlockedBetween } from "@/server/privacy";

const ALLOWED_CLIENT_MESSAGE_MEDIA_TYPES = new Set(["image", "video", "audio"]);
const MESSAGE_EXT_BY_TYPE: Record<"image" | "video" | "audio", RegExp> = {
  image: /\.(jpg|jpeg|png|webp|gif|avif)$/i,
  video: /\.(mp4|mov|webm)$/i,
  audio: /\.(webm|m4a|mp3|ogg|wav|aac|mp4)$/i,
};
const LOCAL_DEV_MESSAGE_UPLOAD_REGEX =
  /^\/uploads\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpg|jpeg|png|webp|gif|avif|mp4|mov|webm|m4a|mp3|ogg|wav|aac)$/;

function getBlobToken(): string | undefined {
  return process.env.NITIN_PUBLIC_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN;
}

function isTrustedBlobMessageUrl(value: string, mediaType: "image" | "video" | "audio"): boolean {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (!host.endsWith(".public.blob.vercel-storage.com")) return false;
    if (parsed.pathname.includes("..") || parsed.pathname.includes("\\")) return false;
    if (parsed.search || parsed.hash) return false;
    return MESSAGE_EXT_BY_TYPE[mediaType].test(parsed.pathname);
  } catch {
    return false;
  }
}

function isTrustedUserMessageBlobUrl(
  value: string,
  userId: string,
  mediaType: "image" | "video" | "audio"
): boolean {
  if (!isTrustedBlobMessageUrl(value, mediaType)) return false;
  try {
    const pathname = new URL(value).pathname.replace(/^\/+/, "");
    const expectedPrefix = `messages/${userId}/`;
    if (!pathname.startsWith(expectedPrefix)) return false;
    const leaf = pathname.slice(expectedPrefix.length);
    return !leaf.includes("/");
  } catch {
    return false;
  }
}

function isTrustedGiphyImageUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (host !== "giphy.com" && !host.endsWith(".giphy.com")) return false;
    if (parsed.pathname.includes("..") || parsed.pathname.includes("\\")) return false;
    return /\.(gif|webp|mp4|jpg|jpeg|png)$/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

function isAllowedMessageMediaUrl(
  value: string,
  mediaType: "image" | "video" | "audio"
): boolean {
  if (isTrustedBlobMessageUrl(value, mediaType)) return true;
  if (mediaType === "image" && isTrustedGiphyImageUrl(value)) return true;
  if (
    (!getBlobToken() || process.env.NODE_ENV !== "production") &&
    LOCAL_DEV_MESSAGE_UPLOAD_REGEX.test(value)
  ) {
    const extMatch = value.match(/\.([^.]+)$/);
    return extMatch ? MESSAGE_EXT_BY_TYPE[mediaType].test(`.${extMatch[1]}`) : false;
  }
  return false;
}

export async function sendMessageAction(conversationId: string, content: string | null, mediaUrl?: string | null, mediaType?: string | null, replyToId?: string | null) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Unauthorized");
  
  const senderId = session.user.id;

  // Reject client-supplied call_event spoofing or unknown mediaType values
  const normalizedMediaType = typeof mediaType === "string" && mediaType.trim() ? mediaType.trim() : null;
  if (normalizedMediaType === "call_event" || (normalizedMediaType && !ALLOWED_CLIENT_MESSAGE_MEDIA_TYPES.has(normalizedMediaType))) {
    throw new Error("Unsupported media type");
  }

  const trimmedContent = typeof content === "string" && content.trim().length > 0 ? content.trim() : null;
  const normalizedMediaUrl = typeof mediaUrl === "string" && mediaUrl.trim().length > 0 ? mediaUrl.trim() : null;

  if (!trimmedContent && !normalizedMediaUrl) {
    throw new Error("Message cannot be empty");
  }
  if (normalizedMediaUrl) {
    if (
      !normalizedMediaType ||
      !ALLOWED_CLIENT_MESSAGE_MEDIA_TYPES.has(normalizedMediaType) ||
      !isAllowedMessageMediaUrl(
        normalizedMediaUrl,
        normalizedMediaType as "image" | "video" | "audio"
      )
    ) {
      throw new Error("Invalid message media URL");
    }
  }
  if (trimmedContent && trimmedContent.length > 4000) {
    throw new Error("Message is too long");
  }

  // Verify membership
  const member = await db.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId: senderId } },
  });

  if (!member) throw new Error("Not a member of this conversation");

  // Enforce bidirectional block checks against other conversation participants
  const otherMembers = await db.conversationMember.findMany({
    where: {
      conversationId,
      userId: { not: senderId },
    },
    select: { userId: true },
  });

  for (const other of otherMembers) {
    if (await isBlockedBetween(senderId, other.userId)) {
      throw new Error("You cannot message this user");
    }
  }

  // Verify replyToId exists and belongs to the exact same conversation
  let verifiedReplyToId: string | null = null;
  if (replyToId) {
    if (typeof replyToId !== "string") {
      throw new Error("Invalid reply target");
    }
    const replyTarget = await db.message.findUnique({
      where: { id: replyToId },
      select: { id: true, conversationId: true },
    });
    if (!replyTarget || replyTarget.conversationId !== conversationId) {
      throw new Error("Invalid reply target");
    }
    verifiedReplyToId = replyTarget.id;
  }

  // Create message (with orphan Blob cleanup if DB write fails)
  try {
    const message = await db.message.create({
      data: {
        conversationId,
        senderId,
        content: trimmedContent,
        mediaUrl: normalizedMediaUrl,
        mediaType: normalizedMediaType,
        replyToId: verifiedReplyToId,
      },
      include: {
        sender: {
          select: { id: true, username: true, image: true, name: true }
        },
        replyTo: {
          include: {
            sender: { select: { username: true } }
          }
        }
      }
    });

    // Update conversation updatedAt so it floats to top
    await db.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    });

    // Update sender's lastReadAt so they don't see their own message as unread
    await db.conversationMember.update({
      where: { id: member.id },
      data: { lastReadAt: new Date() },
    });

    revalidatePath(`/messages`);
    revalidatePath(`/messages/${conversationId}`);

    return message;
  } catch (error) {
    const blobToken = getBlobToken();
    if (
      blobToken &&
      normalizedMediaUrl &&
      normalizedMediaType &&
      isTrustedUserMessageBlobUrl(
        normalizedMediaUrl,
        senderId,
        normalizedMediaType as "image" | "video" | "audio"
      )
    ) {
      const existingMessage = await db.message
        .findFirst({ where: { mediaUrl: normalizedMediaUrl }, select: { id: true } })
        .catch(() => ({ id: "skip" }));
      if (!existingMessage) {
        await del(normalizedMediaUrl, { token: blobToken }).catch(() => {});
      }
    }
    throw error;
  }
}

export async function markAsReadAction(conversationId: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return;
  
  try {
    const member = await db.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId: session.user.id } },
    });

    if (member) {
      await db.conversationMember.update({
        where: { id: member.id },
        data: { lastReadAt: new Date() },
      });
      revalidatePath(`/messages`);
    }
  } catch (error) {
    console.error("Failed to mark as read:", error);
  }
}

export async function startConversationAction(targetUserId: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Unauthorized");
  
  const currentUserId = session.user.id;

  if (currentUserId === targetUserId) {
    throw new Error("Cannot message yourself");
  }

  // Check block status - using existing BlockedUser model
  const blockCheck = await db.blockedUser.findFirst({
    where: {
      OR: [
        { blockerId: currentUserId, blockedId: targetUserId },
        { blockerId: targetUserId, blockedId: currentUserId },
      ],
    },
  });

  if (blockCheck) {
    throw new Error("You cannot message this user");
  }

  // Find or create
  const existingConv = await db.conversation.findFirst({
    where: {
      isGroup: false,
      AND: [
        { members: { some: { userId: currentUserId } } },
        { members: { some: { userId: targetUserId } } },
      ],
    },
  });

  if (existingConv) {
    return existingConv.id;
  }

  const newConv = await db.conversation.create({
    data: {
      isGroup: false,
      members: {
        create: [
          { userId: currentUserId },
          { userId: targetUserId },
        ],
      },
    },
  });

  revalidatePath(`/messages`);
  return newConv.id;
}
