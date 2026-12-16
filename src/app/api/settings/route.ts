import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";

// GET /api/settings — return full settings for the authenticated user
export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const user = await db.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        emailVerified: true,
        image: true,
        createdAt: true,
        profile: {
          select: { bio: true, website: true, gender: true, isPrivate: true, isVerified: true, verificationTier: true }
        },
        settings: true,
        blocking: {
          select: {
            blocked: {
              select: { id: true, username: true, name: true, image: true }
            }
          }
        },
        muted: {
          select: {
            muted: {
              select: { id: true, username: true, name: true, image: true }
            }
          }
        },
        _count: {
          select: { posts: true, followers: true, following: true, savedPosts: true }
        }
      }
    });

    if (!user) return NextResponse.json({ success: false, error: "User not found" }, { status: 404 });

    // Fetch restricted users manually since there is no Prisma relation on User
    const restrictedRecords = await db.restrictedUser.findMany({
      where: { restricterId: session.user.id }
    });
    
    let restrictedUsers: Array<{ id: string; username: string | null; name: string | null; image: string | null }> = [];
    if (restrictedRecords.length > 0) {
      restrictedUsers = await db.user.findMany({
        where: { id: { in: restrictedRecords.map(r => r.restrictedId) } },
        select: { id: true, username: true, name: true, image: true }
      });
    }

    const data = {
      ...user,
      email: user.email ?? null,
      emailVerified: Boolean(user.emailVerified),
      restricted: restrictedUsers
    };

    return NextResponse.json({ success: true, data });
  } catch {
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}

// PUT /api/settings — update various settings
export async function PUT(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    if (!body) return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });

    const { isPrivate, pushNotifications, emailNotifications, activityStatus, readReceipts, autoplayVideos, theme, language, storyPrivacy, storyRepliesPrivacy } = body;

    // Update Profile privacy if provided
    if (isPrivate !== undefined) {
      await db.profile.upsert({
        where: { userId: session.user.id },
        update: { isPrivate: Boolean(isPrivate) },
        create: { userId: session.user.id, isPrivate: Boolean(isPrivate) }
      });
    }

    // Update UserSettings if any provided
    const settingsUpdate: Record<string, unknown> = {};
    if (pushNotifications !== undefined) settingsUpdate.pushNotifications = Boolean(pushNotifications);
    if (emailNotifications !== undefined) settingsUpdate.emailNotifications = Boolean(emailNotifications);
    if (activityStatus !== undefined) settingsUpdate.activityStatus = Boolean(activityStatus);
    if (readReceipts !== undefined) settingsUpdate.readReceipts = Boolean(readReceipts);
    if (autoplayVideos !== undefined) settingsUpdate.autoplayVideos = Boolean(autoplayVideos);
    if (theme !== undefined) settingsUpdate.theme = String(theme);
    if (language !== undefined) settingsUpdate.language = String(language);
    if (storyPrivacy !== undefined) settingsUpdate.storyPrivacy = String(storyPrivacy);
    if (storyRepliesPrivacy !== undefined) settingsUpdate.storyRepliesPrivacy = String(storyRepliesPrivacy);

    if (Object.keys(settingsUpdate).length > 0) {
      await db.userSettings.upsert({
        where: { userId: session.user.id },
        update: settingsUpdate,
        create: { userId: session.user.id, ...settingsUpdate }
      });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
