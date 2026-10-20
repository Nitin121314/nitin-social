"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  XCircle,
  Clock,
  Shield,
  Eye,
  ChevronLeft,
  ExternalLink,
  FileText,
  CreditCard,
  User,
  AlertTriangle,
  Lock,
  Search,
  Check,
  X,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

interface AdminApplication {
  id: string;
  userId: string;
  applicantType: string;
  followerCountAtSubmit: number;
  fullName: string;
  category: string;
  websiteUrl: string | null;
  socialLinks: Record<string, string> | null;
  publicPresenceNotes: string | null;
  justificationReason: string | null;
  status: string;
  rejectionReason: string | null;
  reviewerId: string | null;
  reviewedAt: string | null;
  createdAt: string;
  user: {
    id: string;
    name: string | null;
    username: string | null;
    email: string | null;
    image: string | null;
    profile: {
      isVerified: boolean;
      bio: string | null;
    } | null;
  };
  documents: Array<{
    id: string;
    documentType: string;
    originalName: string;
    mimeType: string;
    fileSizeBytes: number;
    createdAt: string;
  }>;
  payments: Array<{
    id: string;
    razorpayOrderId: string;
    razorpayPaymentId: string | null;
    amountPaise: number;
    currency: string;
    status: string;
    paidAt: string | null;
  }>;
  subscription: {
    id: string;
    status: string;
    currentPeriodStart: string;
    currentPeriodEnd: string;
  } | null;
}

function formatExternalUrl(input?: string | null, platform?: string): string {
  if (!input || typeof input !== "string") return "";
  const val = input.trim();
  if (!val) return "";

  // Guard against dangerous schemes
  if (/^(javascript|data|vbscript):/i.test(val)) {
    return "#";
  }

  // Already an absolute URL with http:// or https://
  if (/^https?:\/\//i.test(val)) {
    return val;
  }

  // Protocol-relative //example.com
  if (val.startsWith("//")) {
    return `https:${val}`;
  }

  const p = platform?.toLowerCase();

  if (p === "instagram") {
    // If user provided www.instagram.com/... or instagram.com/...
    if (/^(www\.)?instagram\.com\//i.test(val)) {
      return `https://${val}`;
    }
    // If user provided handle or @handle (e.g. nitin__thakur__24)
    const cleanHandle = val.replace(/^@/, "");
    return `https://www.instagram.com/${cleanHandle}`;
  }

  if (p === "youtube") {
    // If user provided www.youtube.com/... or youtube.com/... or youtu.be/...
    if (/^(www\.)?(youtube\.com|youtu\.be)\//i.test(val)) {
      return `https://${val}`;
    }
    // If user provided handle or channel name (e.g. @bhavyaptl820 or bhavyaptl820)
    const handle = val.startsWith("@") ? val : `@${val.replace(/^@/, "")}`;
    return `https://www.youtube.com/${handle}`;
  }

  if (p === "twitter" || p === "x") {
    if (/^(www\.)?(twitter\.com|x\.com)\//i.test(val)) {
      return `https://${val}`;
    }
    const cleanHandle = val.replace(/^@/, "");
    return `https://x.com/${cleanHandle}`;
  }

  if (p === "linkedin") {
    if (/^(www\.)?linkedin\.com\//i.test(val)) {
      return `https://${val}`;
    }
    const cleanHandle = val.replace(/^@/, "");
    return `https://www.linkedin.com/in/${cleanHandle}`;
  }

  // Generic website: e.g. www.example.com or example.com
  return `https://${val}`;
}

export default function AdminVerificationsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [applications, setApplications] = useState<AdminApplication[]>([]);
  const [filter, setFilter] = useState<string>("UNDER_REVIEW");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDoc, setSelectedDoc] = useState<{
    appId: string;
    docId: string;
    mimeType: string;
    originalName: string;
  } | null>(null);

  // Rejection dialog state
  const [rejectingAppId, setRejectingAppId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  const fetchApplications = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/admin/verifications?status=${filter}`);
      const json = await res.json();
      if (json.success) {
        setApplications(json.data);
      } else {
        toast.error(json.error || "Failed to load verification applications.");
      }
    } catch {
      toast.error("Network error fetching applications.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchApplications();
  }, [filter]);

  const handleApprove = async (appId: string, applicantName: string) => {
    if (!confirm(`Are you sure you want to APPROVE Blue Tick verification for "${applicantName}"? This will immediately activate their verified badge and 30-day subscription.`)) {
      return;
    }

    try {
      setActionLoading(true);
      const res = await fetch(`/api/admin/verifications/${appId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "APPROVE" }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        toast.success(`Blue Tick successfully approved for ${applicantName}!`);
        await fetchApplications();
      } else {
        toast.error(data.error || "Failed to approve verification.");
      }
    } catch {
      toast.error("Network error approving application.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectSubmit = async () => {
    if (!rejectingAppId) return;
    if (!rejectionReason.trim() || rejectionReason.trim().length < 5) {
      toast.error("Please provide a clear rejection reason (minimum 5 characters).");
      return;
    }

    try {
      setActionLoading(true);
      const res = await fetch(`/api/admin/verifications/${rejectingAppId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REJECT",
          rejectionReason: rejectionReason.trim(),
        }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        toast.success("Application rejected with reason.");
        setRejectingAppId(null);
        setRejectionReason("");
        await fetchApplications();
      } else {
        toast.error(data.error || "Failed to reject application.");
      }
    } catch {
      toast.error("Network error rejecting application.");
    } finally {
      setActionLoading(false);
    }
  };

  const filteredApps = applications.filter((app) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      app.fullName.toLowerCase().includes(q) ||
      app.user?.username?.toLowerCase().includes(q) ||
      app.user?.email?.toLowerCase().includes(q) ||
      app.category.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-black text-white p-4 md:p-8 pb-32">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-5">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push("/admin")}
              className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-zinc-400 hover:text-white transition"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-2xl font-black text-white flex items-center gap-2">
                Blue Tick Verification Queue
                <CheckCircle2 className="h-6 w-6 text-blue-500 fill-blue-500/20" />
              </h1>
              <p className="text-xs text-zinc-400">
                Review identity documents, public presence, and manage Blue Tick approvals
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchApplications}
              className="bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800 text-xs gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
        </div>

        {/* Filter Tabs & Search */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 p-1 bg-zinc-900 rounded-2xl border border-zinc-800 text-xs w-full sm:w-auto">
            {[
              { id: "UNDER_REVIEW", label: "Under Review" },
              { id: "APPROVED", label: "Approved" },
              { id: "REJECTED", label: "Rejected" },
              { id: "ALL", label: "All Records" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-xl font-medium transition ${
                  filter === tab.id
                    ? "bg-blue-600 text-white shadow-md"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-zinc-500" />
            <Input
              placeholder="Search by name, @username, email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-zinc-900 border-zinc-800 pl-9 text-xs rounded-xl text-white"
            />
          </div>
        </div>

        {/* Application Cards List */}
        {loading ? (
          <div className="py-20 text-center">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500 border-t-transparent mx-auto" />
            <p className="text-xs text-zinc-500 mt-3">Loading applications...</p>
          </div>
        ) : filteredApps.length === 0 ? (
          <div className="py-16 text-center rounded-3xl border border-zinc-800 bg-zinc-900/40 p-8 space-y-2">
            <CheckCircle2 className="h-10 w-10 text-zinc-600 mx-auto" />
            <h3 className="text-sm font-bold text-zinc-300">No applications found</h3>
            <p className="text-xs text-zinc-500">
              There are no verification requests currently matching this filter.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredApps.map((app) => {
              const latestPayment = app.payments[0];
              const isPaid = latestPayment?.status === "SUCCESS";
              const primaryDoc = app.documents[0];

              return (
                <div
                  key={app.id}
                  className="rounded-3xl border border-zinc-800 bg-zinc-900/50 p-6 space-y-5 hover:border-zinc-700 transition"
                >
                  {/* Top Row: User details & status badge */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
                    <div className="flex items-center gap-3">
                      <div className="h-12 w-12 rounded-full bg-zinc-800 border border-zinc-700 overflow-hidden flex items-center justify-center shrink-0">
                        {app.user?.image ? (
                          <img
                            src={app.user.image}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="h-6 w-6 text-zinc-500" />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-white text-base">{app.fullName}</h3>
                          {app.user?.profile?.isVerified && (
                            <CheckCircle2 className="h-4 w-4 text-blue-500 fill-blue-500" />
                          )}
                        </div>
                        <p className="text-xs text-zinc-400">
                          @{app.user?.username || "unknown"} • {app.user?.email}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
                        {app.category.replace(/_/g, " ")}
                      </span>

                      <span
                        className={`text-xs font-bold px-3 py-1 rounded-full uppercase ${
                          app.status === "APPROVED"
                            ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                            : app.status === "UNDER_REVIEW"
                            ? "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                            : app.status === "REJECTED"
                            ? "bg-red-500/20 text-red-400 border border-red-500/30"
                            : "bg-zinc-800 text-zinc-400"
                        }`}
                      >
                        {app.status.replace(/_/g, " ")}
                      </span>
                    </div>
                  </div>

                  {/* Middle Row: Metrics & Verification details */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    {/* Follower Stats */}
                    <div className="p-3.5 rounded-2xl bg-black/40 border border-zinc-800/80 space-y-1">
                      <span className="text-zinc-500 block uppercase tracking-wider text-[10px]">
                        Server Follower Count
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-lg font-bold text-white">
                          {app.followerCountAtSubmit.toLocaleString()}
                        </span>
                        {app.applicantType === "STANDARD_FOLLOWER_THRESHOLD" ? (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                            ≥ 20,000 threshold
                          </span>
                        ) : (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20">
                            Notable figure review
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Payment Info */}
                    <div className="p-3.5 rounded-2xl bg-black/40 border border-zinc-800/80 space-y-1">
                      <span className="text-zinc-500 block uppercase tracking-wider text-[10px]">
                        Verification Fee
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-lg font-bold text-white">₹299</span>
                        {isPaid ? (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                            <Check className="h-3 w-3" /> Paid (Test)
                          </span>
                        ) : (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400">
                            Pending
                          </span>
                        )}
                      </div>
                      {latestPayment?.razorpayPaymentId && (
                        <p className="text-[10px] text-zinc-500 truncate">
                          ID: {latestPayment.razorpayPaymentId}
                        </p>
                      )}
                    </div>

                    {/* Government ID Document Metadata */}
                    <div className="p-3.5 rounded-2xl bg-black/40 border border-zinc-800/80 space-y-1">
                      <span className="text-zinc-500 block uppercase tracking-wider text-[10px]">
                        Encrypted ID Document
                      </span>
                      {primaryDoc ? (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-white">{primaryDoc.documentType}</span>
                            <span className="text-zinc-500 text-[10px]">
                              {(primaryDoc.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB
                            </span>
                          </div>
                          <button
                            onClick={() =>
                              setSelectedDoc({
                                appId: app.id,
                                docId: primaryDoc.id,
                                mimeType: primaryDoc.mimeType,
                                originalName: primaryDoc.originalName,
                              })
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-blue-400 hover:text-blue-300 font-semibold"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Decrypt & View Document
                          </button>
                        </div>
                      ) : (
                        <span className="text-zinc-500">No document attached</span>
                      )}
                    </div>
                  </div>

                  {/* Public Presence & Links */}
                  <div className="p-4 rounded-2xl bg-zinc-950/60 border border-zinc-800/60 space-y-2 text-xs">
                    <span className="text-zinc-400 font-semibold block">Public Presence & Web Links:</span>
                    <div className="flex flex-wrap gap-2">
                      {app.websiteUrl && (() => {
                        const href = formatExternalUrl(app.websiteUrl);
                        if (!href || href === "#") return null;
                        return (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded-xl bg-zinc-900 border border-zinc-700 text-blue-400 hover:text-blue-300 flex items-center gap-1"
                          >
                            <ExternalLink className="h-3 w-3" /> Website
                          </a>
                        );
                      })()}
                      {app.socialLinks &&
                        Object.entries(app.socialLinks).map(([platform, link]) => {
                          if (!link || typeof link !== "string") return null;
                          const href = formatExternalUrl(link, platform);
                          if (!href || href === "#") return null;
                          return (
                            <a
                              key={platform}
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 rounded-xl bg-zinc-900 border border-zinc-700 text-purple-400 hover:text-purple-300 flex items-center gap-1 capitalize"
                            >
                              <ExternalLink className="h-3 w-3" /> {platform}
                            </a>
                          );
                        })}
                    </div>

                    {app.publicPresenceNotes && (
                      <div className="pt-1 text-zinc-300">
                        <strong className="text-zinc-400">Media Coverage / Press: </strong>
                        <span className="whitespace-pre-wrap">{app.publicPresenceNotes}</span>
                      </div>
                    )}

                    {app.justificationReason && (
                      <div className="pt-1 text-zinc-300">
                        <strong className="text-amber-400">Public Figure Justification: </strong>
                        <span className="whitespace-pre-wrap">{app.justificationReason}</span>
                      </div>
                    )}

                    {app.rejectionReason && (
                      <div className="pt-1 text-red-300">
                        <strong className="text-red-400">Rejection Reason: </strong>
                        <span>{app.rejectionReason}</span>
                      </div>
                    )}
                  </div>

                  {/* Actions for UNDER_REVIEW */}
                  {app.status === "UNDER_REVIEW" && (
                    <div className="flex items-center justify-end gap-3 pt-2">
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={actionLoading}
                        onClick={() => {
                          setRejectingAppId(app.id);
                          setRejectionReason("");
                        }}
                        className="bg-red-950/60 text-red-400 border border-red-800/60 hover:bg-red-900 rounded-xl text-xs gap-1.5"
                      >
                        <XCircle className="h-4 w-4" />
                        Reject Application
                      </Button>

                      <Button
                        size="sm"
                        disabled={actionLoading}
                        onClick={() => handleApprove(app.id, app.fullName)}
                        className="bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold gap-1.5 shadow-[0_0_15px_rgba(59,130,246,0.4)]"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Approve Blue Tick
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Document Inspection Modal */}
      {selectedDoc && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <Lock className="h-4 w-4 text-emerald-400 shrink-0" />
                <h3 className="font-bold text-white text-sm truncate">
                  Decrypted Government ID: {selectedDoc.originalName}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`/api/admin/verifications/${selectedDoc.appId}/document?docId=${selectedDoc.docId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 border border-blue-500/30 text-xs font-semibold transition"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open in New Tab
                </a>
                <button
                  onClick={() => setSelectedDoc(null)}
                  className="p-1.5 rounded-full hover:bg-zinc-800 text-zinc-400 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto flex-1 flex items-center justify-center bg-black/60 min-h-[500px]">
              {selectedDoc.mimeType?.toLowerCase().includes("pdf") || selectedDoc.originalName?.toLowerCase().endsWith(".pdf") ? (
                <object
                  data={`/api/admin/verifications/${selectedDoc.appId}/document?docId=${selectedDoc.docId}`}
                  type="application/pdf"
                  className="w-full h-[600px] rounded-xl border border-zinc-800 bg-zinc-950"
                >
                  <iframe
                    src={`/api/admin/verifications/${selectedDoc.appId}/document?docId=${selectedDoc.docId}`}
                    className="w-full h-[600px] rounded-xl border border-zinc-800"
                    title="Government ID Document"
                  >
                    <div className="p-6 text-center text-zinc-400 text-xs">
                      Unable to display PDF preview directly inline.
                      <a
                        href={`/api/admin/verifications/${selectedDoc.appId}/document?docId=${selectedDoc.docId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-400 underline ml-1"
                      >
                        Click here to open and view the decrypted PDF
                      </a>
                    </div>
                  </iframe>
                </object>
              ) : (
                <img
                  src={`/api/admin/verifications/${selectedDoc.appId}/document?docId=${selectedDoc.docId}`}
                  alt="Government ID Document"
                  className="max-h-[600px] w-auto max-w-full rounded-xl object-contain border border-zinc-800"
                />
              )}
            </div>

            <div className="p-4 border-t border-zinc-800 flex items-center justify-between text-xs text-zinc-400">
              <span>Encrypted at rest with AES-256-GCM • Admin Stream Only</span>
              <div className="flex items-center gap-2">
                <a
                  href={`/api/admin/verifications/${selectedDoc.appId}/document?docId=${selectedDoc.docId}`}
                  download={selectedDoc.originalName}
                  className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 transition"
                >
                  Download Decrypted Copy
                </a>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedDoc(null)}
                  className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-xs"
                >
                  Close Preview
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Rejection Modal */}
      {rejectingAppId && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2 text-red-400">
              <AlertTriangle className="h-5 w-5" />
              <h3 className="text-base font-bold text-white">Reject Verification Request</h3>
            </div>
            <p className="text-xs text-zinc-400">
              Provide a clear reason for the applicant. This reason will be displayed on their verification dashboard.
            </p>

            <textarea
              rows={4}
              required
              placeholder="e.g. Government ID document is illegible or name does not match the legal record."
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              className="w-full bg-zinc-800 border border-zinc-700 text-white rounded-xl text-xs p-3 focus:outline-none focus:ring-1 focus:ring-red-500"
            />

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                disabled={actionLoading}
                onClick={() => {
                  setRejectingAppId(null);
                  setRejectionReason("");
                }}
                className="bg-zinc-800 border-zinc-700 text-zinc-300 rounded-xl text-xs"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={actionLoading}
                onClick={handleRejectSubmit}
                className="bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-bold"
              >
                Confirm Rejection
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
