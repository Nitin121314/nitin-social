import { db } from "@/server/db/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Users, FileText, AlertTriangle, ShieldCheck } from "lucide-react";
import { AdminReportActions } from "@/components/admin/AdminReportActions";

export const metadata = {
  title: "Admin Dashboard",
};

export default async function AdminDashboard() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    redirect("/login");
  }

  // Server-side Authorization Check
  const currentUser = await db.user.findUnique({
    where: { id: session.user.id },
    select: { role: true }
  });

  if (!currentUser || (currentUser.role !== "ADMIN" && currentUser.role !== "MODERATOR")) {
    // Unauthorized users trying to access admin
    redirect("/");
  }

  const [totalUsers, totalPosts, totalReels, totalReports] = await Promise.all([
    db.user.count(),
    db.post.count(),
    db.reel.count(),
    db.report.count({ where: { status: "PENDING" } }),
  ]);

  const recentReports = await db.report.findMany({
    where: { status: "PENDING" },
    include: { 
      reporter: { select: { username: true } }, 
      reportedUser: { select: { username: true } } 
    },
    orderBy: { createdAt: "desc" },
    take: 20
  });

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-8 pb-32">
      <div className="flex items-center gap-4 mb-10">
        <div className="p-3 bg-blue-500/20 rounded-2xl border border-blue-500/30 shadow-[0_0_15px_rgba(59,130,246,0.5)]">
          <ShieldCheck className="h-8 w-8 text-blue-400" />
        </div>
        <h1 className="text-3xl font-bold text-white drop-shadow-md">Admin Dashboard</h1>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-10">
        <div className="glass-panel p-6 rounded-3xl border border-white/10 shadow-3d relative overflow-hidden group">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-purple-600/5 z-0 pointer-events-none" />
          <div className="flex flex-row items-center justify-between pb-4 relative z-10">
            <h3 className="text-sm font-bold text-white/50 tracking-wider uppercase">Total Users</h3>
            <Users className="h-5 w-5 text-white/50 group-hover:text-blue-400 transition-colors" />
          </div>
          <div className="text-4xl font-bold text-white relative z-10 drop-shadow-md">{totalUsers}</div>
        </div>
        
        <div className="glass-panel p-6 rounded-3xl border border-white/10 shadow-3d relative overflow-hidden group">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-purple-600/5 z-0 pointer-events-none" />
          <div className="flex flex-row items-center justify-between pb-4 relative z-10">
            <h3 className="text-sm font-bold text-white/50 tracking-wider uppercase">Total Posts</h3>
            <FileText className="h-5 w-5 text-white/50 group-hover:text-blue-400 transition-colors" />
          </div>
          <div className="text-4xl font-bold text-white relative z-10 drop-shadow-md">{totalPosts}</div>
        </div>

        <div className="glass-panel p-6 rounded-3xl border border-white/10 shadow-3d relative overflow-hidden group">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-purple-600/5 z-0 pointer-events-none" />
          <div className="flex flex-row items-center justify-between pb-4 relative z-10">
            <h3 className="text-sm font-bold text-white/50 tracking-wider uppercase">Total Reels</h3>
            <FileText className="h-5 w-5 text-white/50 group-hover:text-blue-400 transition-colors" />
          </div>
          <div className="text-4xl font-bold text-white relative z-10 drop-shadow-md">{totalReels}</div>
        </div>

        <div className="glass-panel p-6 rounded-3xl border border-red-500/30 shadow-[0_0_15px_rgba(239,68,68,0.1)] relative overflow-hidden group">
          <div className="absolute inset-0 bg-gradient-to-br from-red-500/10 to-transparent z-0 pointer-events-none" />
          <div className="flex flex-row items-center justify-between pb-4 relative z-10">
            <h3 className="text-sm font-bold text-red-400 tracking-wider uppercase drop-shadow-md">Pending Reports</h3>
            <AlertTriangle className="h-5 w-5 text-red-500 animate-pulse" />
          </div>
          <div className="text-4xl font-bold text-red-500 relative z-10 drop-shadow-md">{totalReports}</div>
        </div>
      </div>

      {/* Recent Reports */}
      <div className="glass-panel p-8 rounded-3xl border border-white/10 shadow-3d relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-purple-600/5 z-0 pointer-events-none" />
        <h2 className="text-xl font-bold text-white mb-6 relative z-10">Recent Pending Reports</h2>
        
        <div className="relative z-10">
          {recentReports.length === 0 ? (
            <p className="text-center py-10 text-white/50 bg-white/5 rounded-2xl border border-white/5">No pending reports to review.</p>
          ) : (
            <div className="space-y-4">
              {recentReports.map(report => (
                <div key={report.id} className="flex flex-col md:flex-row justify-between items-start md:items-center p-5 bg-white/5 rounded-2xl border border-white/5 hover:bg-white/10 transition-colors gap-4">
                  <div>
                    <p className="font-bold text-white text-base">
                      <span className="text-blue-400">@{report.reporter.username}</span> reported {report.entityType} ({report.entityId})
                    </p>
                    <p className="text-sm text-white/60 mt-2 bg-black/30 p-2 rounded-lg border border-white/5">
                      <span className="text-white/80 font-semibold">{report.reason}</span>
                    </p>
                    {report.reportedUser && (
                      <p className="text-xs text-white/40 mt-2">Target User: @{report.reportedUser.username}</p>
                    )}
                  </div>
                  
                  <AdminReportActions report={report} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
