"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  XCircle,
  Eye,
  ChevronLeft,
  ExternalLink,
  User,
  AlertTriangle,
  Lock,
  Search,
  Check,
  X,
  RefreshCw,
  FileText,
  History,
  Building2,
  Landmark,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  VerificationBadge,
  VerificationTierIcon,
} from "@/components/ui/VerificationBadge";
import {
  VERIFICATION_DOCUMENT_LABELS,
  getVerificationTierConfig,
  isActiveVerificationTier,
  type ActiveVerificationTier,
  type VerificationDocumentType,
} from "@/lib/verification-tiers";

interface AdminAuditLog {
  id: string;
  action: string;
  fromStatus: string | null;
  toStatus: string | null;
  note: string | null;
  createdAt: string;
  actorId: string | null;
}

interface AdminApplication {
  id: string;
  userId: string;
  tier: string;
  applicantType: string;
  followerCountAtSubmit: number;
  fullName: string;
  entityName: string | null;
  category: string;
  websiteUrl: string | null;
  socialLinks: Record<string, string> | null;
  publicPresenceNotes: string | null;
  justificationReason: string | null;
  tierDetails: Record<string, unknown> | null;
  adminNotes: string | null;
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
      verificationTier: string | null;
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
    tier: string;
    status: string;
    currentPeriodStart: string;
    currentPeriodEnd: string;
  } | null;
  auditLogs?: AdminAuditLog[];
}

function formatExternalUrl(input?: string | null, platform?: string): string {
  if (!input || typeof input !== "string") return "";
  const val = input.trim();
  if (!val) return "";

  if (/^(javascript|data|vbscript):/i.test(val)) return "#";
  if (/^https?:\/\//i.test(val)) return val;
  if (val.startsWith("//")) return `https:${val}`;

  const p = platform?.toLowerCase();
  if (p === "instagram") {
    if (/^(www\.)?instagram\.com\//i.test(val)) return `https://${val}`;
    return `https://www.instagram.com/${val.replace(/^@/, "")}`;
  }
  if (p === "youtube") {
    if (/^(www\.)?(youtube\.com|youtu\.be)\//i.test(val)) return `https://${val}`;
    const handle = val.startsWith("@") ? val : `@${val.replace(/^@/, "")}`;
    return `https://www.youtube.com/${handle}`;
  }
  if (p === "twitter" || p === "x") {
    if (/^(www\.)?(twitter\.com|x\.com)\//i.test(val)) return `https://${val}`;
    return `https://x.com/${val.replace(/^@/, "")}`;
  }
  if (p === "linkedin") {
    if (/^(www\.)?linkedin\.com\//i.test(val)) return `https://${val}`;
    return `https://www.linkedin.com/in/${val.replace(/^@/, "")}`;
  }

  return `https://${val}`;
}

export default function AdminVerificationsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [applications, setApplications] = useState<AdminApplication[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("UNDER_REVIEW");
  const [tierFilter, setTierFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDoc, setSelectedDoc] = useState<{
    appId: string;
    docId: string;
    mimeType: string;
    originalName: string;
  } | null>(null);

  const [rejectingAppId, setRejectingAppId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [adminNotesMap, setAdminNotesMap] = useState<Record<string, string>>({});
  const [actionLoading, setActionLoading] = useState(false);

  const fetchApplications = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(
        `/api/admin/verifications?status=${encodeURIComponent(
          statusFilter
        )}&tier=${encodeURIComponent(tierFilter)}`
      );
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
  }, [statusFilter, tierFilter]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/admin/verifications?status=${encodeURIComponent(
            statusFilter
          )}&tier=${encodeURIComponent(tierFilter)}`
        );
        const json = await res.json();
        if (!cancelled) {
          if (json.success) {
            setApplications(json.data);
          } else {
            toast.error(json.error || "Failed to load verification applications.");
          }
        }
      } catch {
        if (!cancelled) {
          toast.error("Network error fetching applications.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [statusFilter, tierFilter]);

  const handleApprove = async (app: AdminApplication) => {
    const appTier: ActiveVerificationTier = isActiveVerificationTier(app.tier) ? app.tier : "BLUE";
    const tierCfg = getVerificationTierConfig(appTier);
    const targetName = app.entityName ? `${app.entityName} (${app.fullName})` : app.fullName;

    if (
      !confirm(
        `Approve ${tierCfg.label} verification for "${targetName}"? This will immediately activate their ${tierCfg.label} badge and 30-day verification window.`
      )
    ) {
      return;
    }

    try {
      setActionLoading(true);
      const res = await fetch(`/api/admin/verifications/${app.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "APPROVE",
          adminNotes: adminNotesMap[app.id]?.trim() || undefined,
        }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        toast.success(`${tierCfg.label} successfully approved for ${targetName}!`);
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
          adminNotes: adminNotesMap[rejectingAppId]?.trim() || undefined,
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
      (app.entityName && app.entityName.toLowerCase().includes(q)) ||
      app.user?.username?.toLowerCase().includes(q) ||
      app.user?.email?.toLowerCase().includes(q) ||
      app.category.toLowerCase().includes(q) ||
      app.tier.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-black text-white p-4 md:p-8 pb-32">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => router.push("/admin")}
              className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-zinc-400 hover:text-white transition"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-2xl font-black text-white flex items-center gap-2">
                Multi-Tier Verification Queue
                <VerificationTierIcon tier="BLUE" size="sm" />
                <VerificationTierIcon tier="RED" size="sm" />
                <VerificationTierIcon tier="GOLD" size="sm" />
              </h1>
              <p className="text-xs text-zinc-400">
                Review Blue Tick (personal), Red Tick (business/professional), and Gold Tick
                (govt/institution/enterprise) applications
              </p>
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={fetchApplications}
            className="bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800 text-xs gap-1.5 self-start sm:self-auto"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        </div>

        {/* Tier Filter & Status Tabs + Search */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Tier Filter */}
            <div className="flex items-center gap-1.5 p-1 bg-zinc-900 rounded-2xl border border-zinc-800 text-xs">
              {[
                { id: "ALL", label: "All Tiers" },
                { id: "BLUE", label: "Blue Tick" },
                { id: "RED", label: "Red Tick" },
                { id: "GOLD", label: "Gold Tick" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTierFilter(t.id)}
                  className={`px-3 py-1.5 rounded-xl font-semibold transition inline-flex items-center gap-1.5 ${
                    tierFilter === t.id
                      ? t.id === "RED"
                        ? "bg-red-600 text-white"
                        : t.id === "GOLD"
                          ? "bg-amber-500 text-zinc-950"
                          : "bg-blue-600 text-white"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {isActiveVerificationTier(t.id) && (
                    <VerificationTierIcon tier={t.id} size="xs" />
                  )}
                  <span>{t.label}</span>
                </button>
              ))}
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-80">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-zinc-500" />
              <Input
                placeholder="Search entity, name, @username, category..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-zinc-900 border-zinc-800 pl-9 text-xs rounded-xl text-white"
              />
            </div>
          </div>

          {/* Status Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-zinc-900 rounded-2xl border border-zinc-800 text-xs w-fit">
            {[
              { id: "UNDER_REVIEW", label: "Under Review" },
              { id: "APPROVED", label: "Approved" },
              { id: "REJECTED", label: "Rejected" },
              { id: "DRAFT", label: "Drafts" },
              { id: "ALL", label: "All Records" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-xl font-medium transition ${
                  statusFilter === tab.id
                    ? "bg-zinc-800 text-white shadow"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Applications List */}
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
              There are no verification requests currently matching these filters.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {filteredApps.map((app) => {
              const appTier: ActiveVerificationTier = isActiveVerificationTier(app.tier)
                ? app.tier
                : "BLUE";
              const tierCfg = getVerificationTierConfig(appTier);
              const latestPayment = app.payments[0];
              const isPaid = latestPayment?.status === "SUCCESS";
              const details = (app.tierDetails || {}) as Record<string, string | null | undefined>;

              const tierBadgeClass =
                appTier === "BLUE"
                  ? "bg-blue-500/15 text-blue-300 border-blue-500/30"
                  : appTier === "RED"
                    ? "bg-red-500/15 text-red-300 border-red-500/30"
                    : "bg-amber-500/15 text-amber-300 border-amber-500/30";

              return (
                <div
                  key={app.id}
                  className="rounded-3xl border border-zinc-800 bg-zinc-900/50 p-6 space-y-5 hover:border-zinc-700 transition"
                >
                  {/* Top Row */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
                    <div className="flex items-center gap-3 min-w-0">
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
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-bold text-white text-base truncate">
                            {app.entityName ? `${app.entityName}` : app.fullName}
                          </h3>
                          <VerificationBadge
                            isVerified={app.user?.profile?.isVerified}
                            verificationTier={app.user?.profile?.verificationTier}
                            size="sm"
                          />
                        </div>
                        <p className="text-xs text-zinc-400 truncate">
                          Applicant: {app.fullName} • @{app.user?.username || "unknown"} •{" "}
                          {app.user?.email || "No email"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-full border inline-flex items-center gap-1.5 ${tierBadgeClass}`}
                      >
                        <VerificationTierIcon tier={appTier} size="xs" />
                        <span>{tierCfg.label}</span>
                      </span>

                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700">
                        {app.category.replace(/_/g, " ")}
                      </span>

                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700">
                        {app.documents.length} doc{app.documents.length === 1 ? "" : "s"}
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

                  {/* Middle Row */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    {/* Applicant / Follower Snapshot */}
                    <div className="p-3.5 rounded-2xl bg-black/40 border border-zinc-800/80 space-y-1">
                      <span className="text-zinc-500 block uppercase tracking-wider text-[10px]">
                        Account &amp; Follower Snapshot
                      </span>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-lg font-bold text-white">
                          {app.followerCountAtSubmit.toLocaleString()}
                        </span>
                        <span className="text-zinc-400">followers at submit</span>
                      </div>
                      <span className="text-[11px] text-zinc-400 block">
                        Type: {app.applicantType.replace(/_/g, " ")}
                      </span>
                    </div>

                    {/* Billing / Pricing Status */}
                    <div className="p-3.5 rounded-2xl bg-black/40 border border-zinc-800/80 space-y-1">
                      <span className="text-zinc-500 block uppercase tracking-wider text-[10px]">
                        Tier Billing Model
                      </span>
                      {appTier === "BLUE" ? (
                        <>
                          <div className="flex items-center gap-2">
                            <span className="text-lg font-bold text-white">₹299</span>
                            {isPaid ? (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 inline-flex items-center gap-1">
                                <Check className="h-3 w-3" /> Paid
                              </span>
                            ) : (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400">
                                Pending
                              </span>
                            )}
                          </div>
                          {latestPayment?.razorpayPaymentId && (
                            <p className="text-[10px] text-zinc-500 truncate">
                              Payment ID: {latestPayment.razorpayPaymentId}
                            </p>
                          )}
                        </>
                      ) : (
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-lg font-bold text-white">
                              ₹{tierCfg.priceInr.toLocaleString("en-IN")}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700">
                              Display Only • No Payment
                            </span>
                          </div>
                          <p className="text-[11px] text-emerald-400">
                            Manual Admin verification route (₹0 charged)
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Document Count Summary */}
                    <div className="p-3.5 rounded-2xl bg-black/40 border border-zinc-800/80 space-y-1">
                      <span className="text-zinc-500 block uppercase tracking-wider text-[10px]">
                        Encrypted Documents ({app.documents.length})
                      </span>
                      <p className="text-xs text-zinc-300">
                        Required window: {tierCfg.minDocuments}–{tierCfg.maxDocuments} file(s)
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        Click any document below to decrypt in Admin preview.
                      </p>
                    </div>
                  </div>

                  {/* Submitted Encrypted Documents List (ALL docs, never only docs[0]) */}
                  <div className="p-4 rounded-2xl bg-black/40 border border-zinc-800/80 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-zinc-300 flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5 text-emerald-400" />
                        All Submitted Verification Documents ({app.documents.length})
                      </span>
                      <span className="text-[11px] text-zinc-500">AES-256-GCM • Admin Only</span>
                    </div>

                    {app.documents.length === 0 ? (
                      <p className="text-zinc-500">No documents attached yet.</p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {app.documents.map((doc, idx) => (
                          <div
                            key={doc.id}
                            className="flex items-center justify-between gap-3 rounded-xl bg-zinc-950/70 border border-zinc-800 px-3 py-2.5"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">
                                #{idx + 1}{" "}
                                {VERIFICATION_DOCUMENT_LABELS[
                                  doc.documentType as VerificationDocumentType
                                ] || doc.documentType}
                              </div>
                              <div className="text-[11px] text-zinc-400 truncate">
                                {doc.originalName} •{" "}
                                {(doc.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setSelectedDoc({
                                  appId: app.id,
                                  docId: doc.id,
                                  mimeType: doc.mimeType,
                                  originalName: doc.originalName,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600/15 hover:bg-blue-600/25 text-blue-400 border border-blue-500/30 font-semibold shrink-0 transition"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>View</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Tier-Specific Structured Details */}
                  {appTier === "RED" && app.tierDetails && (
                    <div className="p-4 rounded-2xl bg-red-950/15 border border-red-500/25 space-y-2 text-xs">
                      <span className="font-semibold text-red-300 flex items-center gap-1.5">
                        <Building2 className="h-3.5 w-3.5" />
                        Business / Professional Submission Details
                      </span>
                      {details.description && (
                        <p className="text-zinc-200 whitespace-pre-wrap">{details.description}</p>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-zinc-300 pt-1">
                        <div>
                          <strong className="text-zinc-400">Address: </strong>
                          {[details.address, details.city, details.state, details.postalCode, details.country]
                            .filter(Boolean)
                            .join(", ")}
                        </div>
                        <div>
                          <strong className="text-zinc-400">Contact: </strong>
                          {[details.businessPhone, details.businessEmail].filter(Boolean).join(" • ")}
                        </div>
                        {(details.registrationType || details.registrationNumber) && (
                          <div className="sm:col-span-2">
                            <strong className="text-zinc-400">Registration: </strong>
                            {[details.registrationType, details.registrationNumber]
                              .filter(Boolean)
                              .join(" — ")}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {appTier === "GOLD" && app.tierDetails && (
                    <div className="p-4 rounded-2xl bg-amber-950/15 border border-amber-500/25 space-y-2 text-xs">
                      <span className="font-semibold text-amber-300 flex items-center gap-1.5">
                        <Landmark className="h-3.5 w-3.5" />
                        Official / Institutional Authority Details
                      </span>
                      {details.description && (
                        <p className="text-zinc-200 whitespace-pre-wrap">{details.description}</p>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-zinc-300 pt-1">
                        <div>
                          <strong className="text-zinc-400">Designation / Role: </strong>
                          {details.officialDesignation || "—"}
                        </div>
                        <div>
                          <strong className="text-zinc-400">Official Domain / Email: </strong>
                          {[details.officialDomain, details.officialEmail].filter(Boolean).join(" • ") ||
                            "—"}
                        </div>
                        {details.registryId && (
                          <div className="sm:col-span-2">
                            <strong className="text-zinc-400">Statutory / Registry ID: </strong>
                            {details.registryId}
                          </div>
                        )}
                        {details.representativeDeclaration && (
                          <div className="sm:col-span-2">
                            <strong className="text-zinc-400">Representative Declaration: </strong>
                            {details.representativeDeclaration}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Public Presence & Web Links */}
                  <div className="p-4 rounded-2xl bg-zinc-950/60 border border-zinc-800/60 space-y-2 text-xs">
                    <span className="text-zinc-400 font-semibold block">
                      Public Presence &amp; Web Links:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {app.websiteUrl &&
                        (() => {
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
                        <strong className="text-zinc-400">Evidence / Public Presence: </strong>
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

                    {app.adminNotes && (
                      <div className="pt-1 text-zinc-300">
                        <strong className="text-zinc-400">Admin Notes: </strong>
                        <span>{app.adminNotes}</span>
                      </div>
                    )}
                  </div>

                  {/* Audit Trail */}
                  {app.auditLogs && app.auditLogs.length > 0 && (
                    <div className="p-3.5 rounded-2xl bg-black/40 border border-zinc-800/70 space-y-1.5 text-[11px]">
                      <span className="font-semibold text-zinc-400 flex items-center gap-1.5">
                        <History className="h-3.5 w-3.5" />
                        Audit History ({app.auditLogs.length})
                      </span>
                      <div className="space-y-1 max-h-28 overflow-y-auto">
                        {app.auditLogs.map((log) => (
                          <div key={log.id} className="text-zinc-400 flex flex-wrap gap-1.5">
                            <span className="font-semibold text-zinc-200">{log.action}</span>
                            {(log.fromStatus || log.toStatus) && (
                              <span className="text-zinc-500">
                                ({log.fromStatus || "START"} → {log.toStatus || "SAME"})
                              </span>
                            )}
                            {log.note && <span className="text-zinc-300">• {log.note}</span>}
                            <span className="text-zinc-600 ml-auto">
                              {new Date(log.createdAt).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Admin Notes Input & Approval / Rejection Controls */}
                  {app.status === "UNDER_REVIEW" && (
                    <div className="space-y-3 pt-2 border-t border-zinc-800/80">
                      <Input
                        placeholder="Optional internal Admin review note (never shown to public)..."
                        value={adminNotesMap[app.id] ?? ""}
                        onChange={(e) =>
                          setAdminNotesMap((prev) => ({ ...prev, [app.id]: e.target.value }))
                        }
                        className="bg-zinc-950/70 border-zinc-800 text-xs text-white rounded-xl"
                      />
                      <div className="flex items-center justify-end gap-3">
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
                          onClick={() => handleApprove(app)}
                          className={`rounded-xl text-xs font-bold gap-1.5 ${
                            appTier === "RED"
                              ? "bg-red-600 hover:bg-red-500 text-white"
                              : appTier === "GOLD"
                                ? "bg-amber-500 hover:bg-amber-400 text-zinc-950"
                                : "bg-blue-600 hover:bg-blue-500 text-white"
                          }`}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Approve {tierCfg.label}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Document Inspection Modal (Admin-only stream) */}
      {selectedDoc && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <Lock className="h-4 w-4 text-emerald-400 shrink-0" />
                <h3 className="font-bold text-white text-sm truncate">
                  Decrypted Verification Document: {selectedDoc.originalName}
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
                  type="button"
                  onClick={() => setSelectedDoc(null)}
                  className="p-1.5 rounded-full hover:bg-zinc-800 text-zinc-400 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto flex-1 flex items-center justify-center bg-black/60 min-h-[500px]">
              {selectedDoc.mimeType?.toLowerCase().includes("pdf") ||
              selectedDoc.originalName?.toLowerCase().endsWith(".pdf") ? (
                <object
                  data={`/api/admin/verifications/${selectedDoc.appId}/document?docId=${selectedDoc.docId}`}
                  type="application/pdf"
                  className="w-full h-[600px] rounded-xl border border-zinc-800 bg-zinc-950"
                >
                  <iframe
                    src={`/api/admin/verifications/${selectedDoc.appId}/document?docId=${selectedDoc.docId}`}
                    className="w-full h-[600px] rounded-xl border border-zinc-800"
                    title="Verification Document"
                  />
                </object>
              ) : (
                <img
                  src={`/api/admin/verifications/${selectedDoc.appId}/document?docId=${selectedDoc.docId}`}
                  alt="Verification Document"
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
              Provide a clear reason for the applicant. This reason will be displayed on their
              verification dashboard.
            </p>

            <textarea
              rows={4}
              required
              placeholder="e.g. Supporting document is illegible or registration details do not match."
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
