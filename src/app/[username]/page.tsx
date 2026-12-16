import { db } from "@/server/db/prisma";
import { getProfileReels } from "@/server/queries/reels";
import { notFound } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isBlockedBetween } from "@/server/privacy";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { Grid, Bookmark, Film, Settings, Camera,
  Globe, Lock, Heart, MessageCircle, Archive
} from "lucide-react";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import Link from "next/link";
import Image from "next/image";
import FollowButton from "./FollowButton";
import ProfileMoreMenu from "./ProfileMoreMenu";
import EditProfileModal from "./EditProfileModal";
import MessageButton from "./MessageButton";
import { HighlightTray } from "@/components/profile/HighlightTray";
import ProfilePhotoUpload from "./ProfilePhotoUpload";
import { VideoPreview } from "@/components/profile/VideoPreview";
import { SavedTabContent } from "@/components/profile/SavedTabContent";
import { FollowListModal } from "@/components/profile/FollowListModal";
import { StoryArchive } from "@/components/profile/StoryArchive";

const formatUrl = (url: string) => {
  if (!url) return "";
  if (/^[a-zA-Z]+:\/\//.test(url) || url.startsWith("mailto:")) return url;
  if (url.startsWith("//")) return `https:${url}`;
  return `https://${url}`;
};

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }) {
  const resolvedParams = await params;
  const username = decodeURIComponent(resolvedParams.username).toLowerCase();
  const user = await db.user.findUnique({
    where: { username },
    select: { name: true, username: true, image: true, profile: { select: { bio: true } } },
  });
  if (!user) return { title: "User Not Found" };
  return {
    title: `${user.name ?? user.username} (@${user.username})`,
    description: user.profile?.bio ?? "",
    openGraph: { images: user.image ? [user.image] : [] },
  };
}

export default async function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  // ── 1. Decode & normalise URL param ─────────────────────────────────
  const resolvedParams = await params;
  const rawUsername = decodeURIComponent(resolvedParams.username).toLowerCase().trim();

  // ── 2. Session (optional — page is public) ───────────────────────────
  const session = await getServerSession(authOptions);

  // ── 3. Fetch user + counts in one query ──────────────────────────────
  const userProfile = await db.user.findUnique({
    where: { username: rawUsername },
    select: {
      id: true,
      name: true,
      username: true,
      image: true,
      createdAt: true,
      profile: {
        select: {
          bio: true,
          website: true,
          gender: true,
          isPrivate: true,
          isVerified: true,
          verificationTier: true,
        },
      },
      _count: {
        select: {
          followers: { where: { status: "ACCEPTED" } },
          following: { where: { status: "ACCEPTED" } },
          posts: true,
          reels: true,
        },
      },
    },
  });

  // ── 4. 404 — triggers not-found.tsx in this segment ──────────────────
  if (!userProfile) {
    notFound();
  }

  const isOwnProfile = session?.user?.id === userProfile.id;
  const isPrivate    = userProfile.profile?.isPrivate ?? false;

  // ── 5. Block & Follow status ──────────────────────────────────────────
  const isBlocked =
    session?.user?.id && !isOwnProfile
      ? await isBlockedBetween(session.user.id, userProfile.id)
      : false;

  let isAcceptedFollower = false;
  let followStatus: "NONE" | "PENDING" | "ACCEPTED" = "NONE";
  if (session?.user?.id && !isOwnProfile && !isBlocked) {
    const followRecord = await db.follow.findUnique({
      where: {
        followerId_followingId: {
          followerId:  session.user.id,
          followingId: userProfile.id,
        },
      },
      select: { status: true },
    });
    if (followRecord?.status === "ACCEPTED") {
      followStatus = "ACCEPTED";
      isAcceptedFollower = true;
    } else if (followRecord?.status === "PENDING") {
      followStatus = "PENDING";
    }
  }

  // ── 6. Fetch posts (only if not blocked and public/accepted/own) ──────
  const canSeePosts = !isBlocked && (isOwnProfile || !isPrivate || isAcceptedFollower);
  const posts = canSeePosts
    ? await db.post.findMany({
        where: { userId: userProfile.id },
        orderBy: { createdAt: "desc" },
        take: 12,
        select: {
          id: true,
          caption: true,
          createdAt: true,
          _count: { select: { likes: true, comments: true } },
          media: { select: { url: true, type: true }, orderBy: { order: "asc" }, take: 1 },
        },
      })
    : [];

  // ── 7. Saved posts (own profile only) ────────────────────────────────
  const savedPosts = isOwnProfile
    ? await db.savedPost.findMany({
        where: { userId: userProfile.id },
        orderBy: { createdAt: "desc" },
        take: 12,
        select: {
          post: {
            select: {
              id: true,
              media: { select: { url: true, type: true }, orderBy: { order: "asc" }, take: 1 },
              caption: true,
            },
          },
        },
      })
    : [];

  const savedReels = isOwnProfile
    ? await db.reelSave.findMany({
        where: { userId: userProfile.id },
        orderBy: { createdAt: "desc" },
        take: 12,
        select: {
          reel: {
            select: {
              id: true,
              videoUrl: true,
              _count: { select: { likes: true, comments: true } }
            }
          }
        }
      })
    : [];

  // ── 8. Highlights (fetch if public/following) ────────────────────────
  const highlights = canSeePosts
    ? await db.highlight.findMany({
        where: { userId: userProfile.id },
        orderBy: { createdAt: "asc" },
        include: {
          stories: {
            orderBy: { order: "asc" },
            include: { 
              story: true,
              post: { include: { media: { orderBy: { order: "asc" } } } },
              reel: true
            }
          }
        }
      })
    : [];

  // ── 9. Archive — all owner stories regardless of expiry (owner only) ──────
  const archiveStories = isOwnProfile
    ? await db.story.findMany({
        where: { userId: userProfile.id },
        select: {
          id: true,
          mediaUrl: true,
          type: true,
          expiresAt: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      })
    : [];

  // Prepare standard arrays for grids
  const postsForGrid = posts.map(p => ({
    id: p.id,
    mediaUrl: p.media[0]?.url || "",
    mediaType: p.media[0]?.type || "IMAGE",
    likesCount: p._count.likes,
    commentsCount: p._count.comments,
  }));

  const reels = canSeePosts 
    ? await getProfileReels(userProfile.username!, session?.user?.id ?? "") || []
    : [];

  const displayName = userProfile.name ?? userProfile.username ?? "User";
  const initial     = displayName[0]?.toUpperCase() ?? "?";

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 pb-32">

      {/* ── PROFILE HEADER ── */}
      <div className="flex flex-col items-start gap-8 md:flex-row md:items-center glass-panel p-6 md:p-8 rounded-3xl border border-white/10 shadow-3d relative overflow-hidden group">
        <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-purple-600/5 z-0 pointer-events-none" />

        {/* Avatar */}
        <div className="flex-shrink-0 relative z-10">
          {isOwnProfile ? (
            <ProfilePhotoUpload 
              currentImageUrl={userProfile.image} 
              username={userProfile.username!} 
              initial={initial}
              isPrivate={isPrivate} 
            />
          ) : (
            <div className="relative">
              <div className="absolute -inset-2 bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 rounded-full blur-md opacity-40 group-hover:opacity-70 transition duration-500" />
              <Avatar className="h-28 w-28 md:h-36 md:w-36 border-[3px] border-black relative z-10 shadow-2xl">
                <AvatarImage src={userProfile.image ?? ""} alt={displayName} className="object-cover" />
                <AvatarFallback className="text-4xl uppercase bg-zinc-800 text-white font-bold">
                  {initial}
                </AvatarFallback>
              </Avatar>
              {/* Private badge */}
              {isPrivate && !isOwnProfile && (
                <div className="absolute -bottom-1 -right-1 bg-zinc-800 border border-white/10 rounded-full p-1 z-20">
                  <Lock className="h-3 w-3 text-white/60" />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Info column */}
        <div className="flex flex-col flex-1 gap-5 relative z-10 min-w-0">

          {/* Username row + action buttons */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-xl md:text-2xl font-bold text-white tracking-tight truncate">
                @{userProfile.username}
              </h1>
              <VerificationBadge
                isVerified={userProfile.profile?.isVerified}
                verificationTier={userProfile.profile?.verificationTier}
                size="md"
              />
            </div>

            {isOwnProfile ? (
              <div className="flex items-center gap-2 flex-wrap">
                {/* Edit Profile — client modal */}
                <EditProfileModal
                  initialData={{
                    name:      userProfile.name ?? "",
                    username:  userProfile.username ?? "",
                    bio:       userProfile.profile?.bio ?? "",
                    website:   userProfile.profile?.website ?? "",
                    gender:    userProfile.profile?.gender ?? "",
                    isPrivate: userProfile.profile?.isPrivate ?? false,
                    image:     userProfile.image ?? "",
                  }}
                />
                <Link href="/settings">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 text-white hover:bg-white/20 rounded-xl transition-all"
                  >
                    <Settings className="h-5 w-5" />
                  </Button>
                </Link>
              </div>
            ) : isBlocked ? (
              <div className="flex items-center gap-2 flex-wrap">
                <ProfileMoreMenu targetUserId={userProfile.id} />
              </div>
            ) : (
              <div className="flex items-center gap-2 flex-wrap">
                <FollowButton targetUserId={userProfile.id} initialStatus={followStatus} />
                <MessageButton targetUserId={userProfile.id} />
                <ProfileMoreMenu targetUserId={userProfile.id} />
              </div>
            )}
          </div>

          {/* Stats row */}
          <div className="flex items-center gap-4 md:gap-6 text-sm">
            <div className="flex flex-col items-center glass-panel px-4 py-2 rounded-2xl border border-white/5 shadow-sm">
              <span className="font-bold text-lg text-white">{userProfile._count.posts + userProfile._count.reels}</span>
              <span className="text-white/50 text-xs">posts</span>
            </div>

            {canSeePosts ? (
              <>
                <FollowListModal username={userProfile.username!} type="followers">
                  <div className="flex flex-col items-center glass-panel px-4 py-2 rounded-2xl border border-white/5 shadow-sm">
                    <span className="font-bold text-lg text-white">{userProfile._count.followers}</span>
                    <span className="text-white/50 text-xs">followers</span>
                  </div>
                </FollowListModal>

                <FollowListModal username={userProfile.username!} type="following">
                  <div className="flex flex-col items-center glass-panel px-4 py-2 rounded-2xl border border-white/5 shadow-sm">
                    <span className="font-bold text-lg text-white">{userProfile._count.following}</span>
                    <span className="text-white/50 text-xs">following</span>
                  </div>
                </FollowListModal>
              </>
            ) : (
              <>
                <div className="flex flex-col items-center glass-panel px-4 py-2 rounded-2xl border border-white/5 shadow-sm">
                  <span className="font-bold text-lg text-white">{userProfile._count.followers}</span>
                  <span className="text-white/50 text-xs">followers</span>
                </div>
                <div className="flex flex-col items-center glass-panel px-4 py-2 rounded-2xl border border-white/5 shadow-sm">
                  <span className="font-bold text-lg text-white">{userProfile._count.following}</span>
                  <span className="text-white/50 text-xs">following</span>
                </div>
              </>
            )}
          </div>

          {/* Bio / name / links */}
          <div className="space-y-1 text-sm text-white/80 max-w-md">
            {userProfile.name && (
              <p className="font-semibold text-white">{userProfile.name}</p>
            )}
            {userProfile.profile?.bio && (
              <p className="whitespace-pre-wrap leading-relaxed">{userProfile.profile.bio}</p>
            )}
            {userProfile.profile?.website && (
              <a
                href={formatUrl(userProfile.profile.website)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-blue-400 hover:text-blue-300 hover:underline font-medium w-fit"
              >
                <Globe className="h-3.5 w-3.5" />
                {userProfile.profile.website.replace(/^https?:\/\//, "")}
              </a>
            )}
          </div>
        </div>
      </div>

      {canSeePosts && (
        <HighlightTray 
          highlights={highlights as any} 
          isOwnProfile={isOwnProfile}
          user={{
            id: userProfile.id,
            username: userProfile.username || "User",
            image: userProfile.image
          }} 
        />
      )}

      <Separator className="my-8 bg-white/10" />

      {/* ── BLOCKED / PRIVATE ACCOUNT GATE ── */}
      {isBlocked ? (
        <div className="py-24 text-center glass-panel rounded-3xl border border-white/10 px-8">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-white/20 bg-white/5 mb-6">
            <Lock className="h-10 w-10 text-white/50" />
          </div>
          <h2 className="text-2xl font-bold text-white mb-3">Profile Unavailable</h2>
          <p className="text-white/60 max-w-xs mx-auto">
            You cannot view this account&apos;s posts, reels, or followers.
          </p>
        </div>
      ) : isPrivate && !isOwnProfile && !isAcceptedFollower ? (
        <div className="py-24 text-center glass-panel rounded-3xl border border-white/10 px-8">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-white/20 bg-white/5 mb-6">
            <Lock className="h-10 w-10 text-white/50" />
          </div>
          <h2 className="text-2xl font-bold text-white mb-3">This Account is Private</h2>
          <p className="text-white/60 max-w-xs mx-auto">
            Follow this account to see their posts, reels, and more.
          </p>
        </div>
      ) : (

        /* ── CONTENT TABS ── */
        <Tabs defaultValue="posts" className="w-full">
          <TabsList className="flex justify-center w-full bg-transparent border-none gap-8 h-14">
            <TabsTrigger
              value="posts"
              className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-t-2 data-[state=active]:border-white data-[state=active]:text-white text-white/40 rounded-none pt-4 pb-4 tracking-widest font-semibold text-xs transition-colors"
            >
              <Grid className="w-4 h-4 mr-2" /> POSTS
            </TabsTrigger>
            <TabsTrigger
              value="reels"
              className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-t-2 data-[state=active]:border-white data-[state=active]:text-white text-white/40 rounded-none pt-4 pb-4 tracking-widest font-semibold text-xs transition-colors"
            >
              <Film className="w-4 h-4 mr-2" /> REELS
            </TabsTrigger>
            {isOwnProfile && (
              <TabsTrigger
                value="saved"
                className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-t-2 data-[state=active]:border-white data-[state=active]:text-white text-white/40 rounded-none pt-4 pb-4 tracking-widest font-semibold text-xs transition-colors"
              >
                <Bookmark className="w-4 h-4 mr-2" /> SAVED
              </TabsTrigger>
            )}
            {isOwnProfile && (
              <TabsTrigger
                value="archive"
                className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-t-2 data-[state=active]:border-white data-[state=active]:text-white text-white/40 rounded-none pt-4 pb-4 tracking-widest font-semibold text-xs transition-colors"
              >
                <Archive className="w-4 h-4 mr-2" /> ARCHIVE
              </TabsTrigger>
            )}
          </TabsList>

          {/* Posts tab */}
          <TabsContent value="posts" className="mt-8">
            {posts.length === 0 ? (
              <div className="py-24 text-center glass-panel rounded-3xl border border-white/5 px-8">
                <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-white/20 bg-white/5 mb-6 shadow-3d">
                  <Camera className="h-10 w-10 text-white/50" />
                </div>
                <h2 className="text-2xl font-bold text-white mb-3">No Posts Yet</h2>
                {isOwnProfile ? (
                  <p className="text-white/60">Share your first photo or video.</p>
                ) : (
                  <p className="text-white/60">When {userProfile.username} posts, they&apos;ll appear here.</p>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1 md:gap-2">
                {posts.map((post) => {
                  const thumb = post.media[0];
                  return (
                    <Link key={post.id} href={`/post/${post.id}`} className="relative aspect-square group overflow-hidden rounded-sm">
                      {thumb ? (
                        <Image
                          src={thumb.url}
                          alt={post.caption ?? "Post"}
                          fill
                          className="object-cover transition-transform duration-300 group-hover:scale-105"
                          sizes="(max-width:768px) 33vw, 20vw"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-blue-500/20 to-purple-600/20 flex items-center justify-center p-2 text-center overflow-hidden">
                          <p className="text-white/80 text-[10px] md:text-xs font-medium leading-tight line-clamp-4">
                            {post.caption || "Text Post"}
                          </p>
                        </div>
                      )}
                      {/* Hover overlay */}
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4">
                        <span className="text-white text-sm font-bold">♥ {post._count.likes}</span>
                        <span className="text-white text-sm font-bold">💬 {post._count.comments}</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </TabsContent>

          {/* Reels tab */}
          <TabsContent value="reels" className="mt-8">
            {reels.length === 0 ? (
              <div className="py-24 text-center glass-panel rounded-3xl border border-white/5">
                <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-white/20 bg-white/5 mb-6">
                  <Film className="h-10 w-10 text-white/50" />
                </div>
                <h2 className="text-2xl font-bold text-white mb-3">No Reels Yet</h2>
                {isOwnProfile && (
                  <p className="text-white/60">Create your first reel to share with the world.</p>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1 md:gap-2">
                {reels.map((reel) => (
                  <Link key={reel.id} href={`/reels`} className="relative aspect-[9/16] group overflow-hidden rounded-sm bg-black border border-white/10">
                    <VideoPreview src={reel.videoUrl} />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2 pointer-events-none">
                      <div className="flex gap-4">
                        <span className="text-white text-sm font-bold flex items-center gap-1"><Heart className="w-4 h-4 fill-white" /> {reel._count.likes}</span>
                        <span className="text-white text-sm font-bold flex items-center gap-1"><MessageCircle className="w-4 h-4 fill-white" /> {reel._count.comments}</span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Saved tab — own profile only */}
          {isOwnProfile && (
            <TabsContent value="saved" className="mt-8">
              <SavedTabContent savedPosts={savedPosts as any} savedReels={savedReels as any} />
            </TabsContent>
          )}

          {/* Archive tab — own profile only, all stories regardless of expiry */}
          {isOwnProfile && (
            <TabsContent value="archive" className="mt-8">
              <StoryArchive
                stories={archiveStories.map(s => ({
                  id: s.id,
                  mediaUrl: s.mediaUrl,
                  type: s.type,
                  expiresAt: s.expiresAt.toISOString(),
                  createdAt: s.createdAt.toISOString(),
                }))}
                user={{
                  id: userProfile.id,
                  username: userProfile.username ?? "user",
                  image: userProfile.image ?? null,
                }}
              />
            </TabsContent>
          )}
        </Tabs>
      )}
    </div>
  );
}
