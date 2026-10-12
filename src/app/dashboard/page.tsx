import { db } from "@/server/db/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import {
  Users, FileText, Heart, MessageCircle, Film,
  ShieldCheck, TrendingUp, UserCheck, Clock, Bookmark,
  BarChart2, Activity,
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export const metadata = { title: "Dashboard — Nitin Social" };

// ── Helpers ──────────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  icon: Icon,
  accent = "blue",
  subtext,
}: {
  label: string;
  value: number | string;
  icon: React.ElementType;
  accent?: "blue" | "purple" | "pink" | "green" | "orange" | "red";
  subtext?: string;
}) {
  const colors: Record<string, string> = {
    blue:   "from-blue-500/10 to-blue-600/5 border-blue-500/20 text-blue-400",
    purple: "from-purple-500/10 to-purple-600/5 border-purple-500/20 text-purple-400",
    pink:   "from-pink-500/10 to-pink-600/5 border-pink-500/20 text-pink-400",
    green:  "from-green-500/10 to-green-600/5 border-green-500/20 text-green-400",
    orange: "from-orange-500/10 to-orange-600/5 border-orange-500/20 text-orange-400",
    red:    "from-red-500/10 to-red-600/5 border-red-500/20 text-red-400",
  };
  const cls = colors[accent] ?? colors.blue;
  return (
    <div className={`glass-panel p-5 rounded-2xl border bg-gradient-to-br ${cls} relative overflow-hidden group transition-all hover:scale-[1.02] hover:shadow-lg`}>
      <div className="flex items-center justify-between mb-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-white/50">{label}</p>
        <Icon className={`h-5 w-5 opacity-70 group-hover:opacity-100 transition-opacity ${cls.split(" ").pop()}`} />
      </div>
      <p className="text-3xl font-bold text-white tabular-nums">{value}</p>
      {subtext && <p className="text-xs text-white/40 mt-1">{subtext}</p>}
    </div>
  );
}

function SectionTitle({ icon: Icon, title }: { icon: React.ElementType; title: string }) {
  return (
    <div className="flex items-center gap-2 mb-4">
      <div className="p-1.5 bg-blue-500/10 rounded-lg">
        <Icon className="h-4 w-4 text-blue-400" />
      </div>
      <h2 className="text-base font-bold text-white/90">{title}</h2>
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  // Authorization: ADMIN or MODERATOR only
  const currentUser = await db.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, username: true, name: true, image: true },
  });

  if (!currentUser || (currentUser.role !== "ADMIN" && currentUser.role !== "MODERATOR")) {
    redirect("/feed");
  }

  // ── Data fetching (all parallel) ─────────────────────────────────────────
  const [
    totalUsers,
    totalPosts,
    totalReels,
    totalComments,
    totalLikes,
    totalFollows,
    totalSaved,
    totalReports,
    recentUsers,
    recentPosts,
    recentActivity,
  ] = await Promise.all([
    db.user.count(),
    db.post.count(),
    db.reel.count(),
    db.comment.count(),
    db.postLike.count(),
    db.follow.count(),
    db.savedPost.count(),
    db.report.count({ where: { status: "PENDING" } }),

    // 5 most recent users
    db.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, username: true, name: true, image: true, createdAt: true, role: true },
    }),

    // 5 most recent posts with media + user
    db.post.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      include: {
        user: { select: { username: true, image: true } },
        media: { take: 1, orderBy: { order: "asc" } },
        _count: { select: { likes: true, comments: true } },
      },
    }),

    // 8 most recent notifications as activity feed
    db.notification.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      include: {
        sender: { select: { username: true, image: true } },
        recipient: { select: { username: true } },
      },
    }),
  ]);

  // Derived
  const avgPostsPerUser = totalUsers > 0 ? (totalPosts / totalUsers).toFixed(1) : "0";

  const roleLabel = currentUser.role === "ADMIN" ? "Admin" : "Moderator";

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 pb-32 md:py-10">

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-500/20 rounded-2xl border border-blue-500/30 shadow-[0_0_15px_rgba(59,130,246,0.3)]">
            <BarChart2 className="h-7 w-7 text-blue-400" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-white leading-tight">Dashboard</h1>
            <p className="text-sm text-white/40">Nitin Social — {roleLabel} Overview</p>
          </div>
        </div>

        <div className="flex items-center gap-3 glass-panel px-4 py-2 rounded-2xl border border-white/10 self-start md:self-auto">
          <Avatar className="h-8 w-8 border border-white/10">
            <AvatarImage src={currentUser.image ?? ""} />
            <AvatarFallback className="bg-zinc-800 text-white text-xs font-bold">
              {(currentUser.name ?? currentUser.username ?? "A")[0]?.toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-white leading-tight">
              {currentUser.name ?? currentUser.username}
            </span>
            <span className="text-xs text-blue-400">{roleLabel}</span>
          </div>
        </div>
      </div>

      {/* ── Stat Cards ──────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 mb-8">
        <StatCard label="Total Users" value={totalUsers} icon={Users} accent="blue" />
        <StatCard label="Total Posts" value={totalPosts} icon={FileText} accent="purple" subtext={`~${avgPostsPerUser} per user`} />
        <StatCard label="Total Reels" value={totalReels} icon={Film} accent="pink" />
        <StatCard label="Follows" value={totalFollows} icon={UserCheck} accent="green" />
        <StatCard label="Likes" value={totalLikes} icon={Heart} accent="pink" />
        <StatCard label="Comments" value={totalComments} icon={MessageCircle} accent="blue" />
        <StatCard label="Saved Posts" value={totalSaved} icon={Bookmark} accent="orange" />
        <StatCard label="Pending Reports" value={totalReports} icon={ShieldCheck} accent="red" />
      </div>

      {/* ── Main Grid ───────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-6">

        {/* Recent Users */}
        <div className="glass-panel p-5 rounded-2xl border border-white/10 shadow-3d">
          <SectionTitle icon={Users} title="Recent Users" />
          <div className="space-y-3">
            {recentUsers.map((u) => (
              <Link
                key={u.id}
                href={`/${u.username}`}
                className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/5 transition-colors group"
              >
                <Avatar className="h-8 w-8 border border-white/10 shrink-0">
                  <AvatarImage src={u.image ?? ""} />
                  <AvatarFallback className="bg-zinc-800 text-white text-xs font-bold">
                    {(u.name ?? u.username ?? "U")[0]?.toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white group-hover:text-blue-400 transition-colors truncate">
                    {u.name ?? u.username}
                  </p>
                  <p className="text-xs text-white/40 truncate">@{u.username}</p>
                </div>
                <div className="shrink-0">
                  {u.role !== "USER" && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30">
                      {u.role}
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
          <div className="mt-4 pt-3 border-t border-white/5">
            <Link href="/admin" className="text-xs text-blue-400 hover:text-blue-300 transition-colors font-semibold flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5" /> Open Admin Panel →
            </Link>
          </div>
        </div>

        {/* Recent Posts */}
        <div className="glass-panel p-5 rounded-2xl border border-white/10 shadow-3d">
          <SectionTitle icon={FileText} title="Recent Posts" />
          <div className="space-y-3">
            {recentPosts.map((p) => (
              <Link
                key={p.id}
                href={`/p/${p.id}`}
                className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/5 transition-colors group"
              >
                {/* Thumbnail */}
                <div className="h-12 w-12 rounded-lg bg-white/5 border border-white/10 shrink-0 overflow-hidden relative">
                  {p.media[0] ? (
                    p.media[0].type === "IMAGE" ? (
                      <Image
                        src={p.media[0].url}
                        alt="post"
                        fill
                        className="object-cover"
                        unoptimized
                      />
                    ) : (
                      <div className="flex items-center justify-center h-full w-full">
                        <Film className="h-5 w-5 text-white/40" />
                      </div>
                    )
                  ) : (
                    <div className="flex items-center justify-center h-full w-full">
                      <FileText className="h-5 w-5 text-white/30" />
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white group-hover:text-blue-400 transition-colors truncate">
                    @{p.user.username}
                  </p>
                  <p className="text-xs text-white/50 truncate">
                    {p.caption ? p.caption.slice(0, 40) + (p.caption.length > 40 ? "…" : "") : "No caption"}
                  </p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[11px] text-white/30 flex items-center gap-0.5">
                      <Heart className="h-2.5 w-2.5" /> {p._count.likes}
                    </span>
                    <span className="text-[11px] text-white/30 flex items-center gap-0.5">
                      <MessageCircle className="h-2.5 w-2.5" /> {p._count.comments}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="glass-panel p-5 rounded-2xl border border-white/10 shadow-3d">
          <SectionTitle icon={Activity} title="Recent Activity" />
          {recentActivity.length === 0 ? (
            <p className="text-sm text-white/40 text-center py-8 italic">No recent activity.</p>
          ) : (
            <div className="space-y-3">
              {recentActivity.map((n) => (
                <div key={n.id} className="flex items-start gap-3 p-2 rounded-xl hover:bg-white/5 transition-colors">
                  <Avatar className="h-7 w-7 border border-white/10 shrink-0 mt-0.5">
                    <AvatarImage src={n.sender?.image ?? ""} />
                    <AvatarFallback className="bg-zinc-800 text-white text-[10px] font-bold">
                      {(n.sender?.username ?? "?")[0]?.toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-white/80 leading-snug">
                      <span className="font-semibold text-white">@{n.sender?.username ?? "Someone"}</span>{" "}
                      <span className="text-white/50 capitalize">{n.type.toLowerCase().replace(/_/g, " ")}</span>
                      {n.recipient && (
                        <>{" "}<span className="font-semibold text-white/70">@{n.recipient.username}</span></>
                      )}
                    </p>
                    <p className="text-[10px] text-white/30 mt-0.5 flex items-center gap-1">
                      <Clock className="h-2.5 w-2.5" />
                      {new Date(n.createdAt).toLocaleString("en-IN", {
                        day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"
                      })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Quick Stats Bar */}
      <div className="mt-6 glass-panel p-5 rounded-2xl border border-white/10 shadow-3d">
        <div className="flex items-center gap-2 mb-4">
          <div className="p-1.5 bg-purple-500/10 rounded-lg">
            <TrendingUp className="h-4 w-4 text-purple-400" />
          </div>
          <h2 className="text-base font-bold text-white/90">Platform Health</h2>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="text-center p-3 bg-white/5 rounded-xl border border-white/5">
            <p className="text-2xl font-bold text-white">{avgPostsPerUser}</p>
            <p className="text-xs text-white/50 mt-1">Avg Posts / User</p>
          </div>
          <div className="text-center p-3 bg-white/5 rounded-xl border border-white/5">
            <p className="text-2xl font-bold text-white">
              {totalPosts > 0 ? (totalLikes / totalPosts).toFixed(1) : "0"}
            </p>
            <p className="text-xs text-white/50 mt-1">Avg Likes / Post</p>
          </div>
          <div className="text-center p-3 bg-white/5 rounded-xl border border-white/5">
            <p className="text-2xl font-bold text-white">
              {totalPosts > 0 ? (totalComments / totalPosts).toFixed(1) : "0"}
            </p>
            <p className="text-xs text-white/50 mt-1">Avg Comments / Post</p>
          </div>
          <div className="text-center p-3 bg-white/5 rounded-xl border border-white/5">
            <p className={`text-2xl font-bold ${totalReports > 0 ? "text-red-400" : "text-green-400"}`}>
              {totalReports}
            </p>
            <p className="text-xs text-white/50 mt-1">Pending Reports</p>
          </div>
        </div>
      </div>

    </div>
  );
}
