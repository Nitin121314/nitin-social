"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  CreditCard,
  ExternalLink,
  Eye,
  FileCheck,
  FileText,
  Info,
  Landmark,
  Lock,
  Shield,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  VerificationBadge,
  VerificationTierIcon,
} from "@/components/ui/VerificationBadge";
import {
  MultiDocumentUploader,
  type QueuedVerificationDoc,
  type ServerVerificationDoc,
} from "@/components/verification/MultiDocumentUploader";
import {
  ACTIVE_VERIFICATION_TIERS,
  ALLOWED_VERIFICATION_MIME_TYPES,
  BLUE_DOCUMENT_TYPES,
  BLUE_TICK_CATEGORIES,
  GOLD_TICK_CATEGORIES,
  MAX_VERIFICATION_DOCUMENT_BYTES,
  RED_TICK_CATEGORIES,
  VERIFICATION_DOCUMENT_LABELS,
  VERIFICATION_TIER_CONFIG,
  canUpgradeVerificationTier,
  getVerificationTierConfig,
  validateCategoryDocuments,
  validateGoldTierDetails,
  validateRedTierDetails,
  type ActiveVerificationTier,
  type VerificationDocumentType,
  type VerificationTier,
} from "@/lib/verification-tiers";

interface StatusApplication {
  id: string;
  tier: string;
  applicantType: string;
  category: string;
  followerCountAtSubmit: number;
  fullName: string;
  entityName: string | null;
  websiteUrl: string | null;
  tierDetails: Record<string, unknown> | null;
  status: string;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  documents: ServerVerificationDoc[];
  payments: Array<{
    id: string;
    razorpayOrderId: string;
    amountPaise: number;
    currency: string;
    status: string;
    paidAt: string | null;
  }>;
}

interface StatusResponse {
  followerCount: number;
  meetsFollowerThreshold: boolean;
  isVerified: boolean;
  verificationTier: VerificationTier;
  isUnderReview: boolean;
  canApply: boolean;
  eligibleUpgradeTiers: ActiveVerificationTier[];
  latestApplication: StatusApplication | null;
  subscription: {
    id: string;
    applicationId: string;
    tier: string;
    status: string;
    currentPeriodStart: string;
    currentPeriodEnd: string;
    daysRemaining: number;
  } | null;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

const RED_TICK_DEMO_DATA = {
  businessName: "Nitin Social",
  ownerName: "Nitin Thakur",
  accountType: "Other Commercial / Professional Account",
  description:
    "Nitin Social is a full-stack social media web application developed for social networking, content sharing, messaging, reels, stories, notifications, and user interaction.",
  address: "Government Polytechnic Campus, Tithal Road",
  city: "Valsad",
  state: "Gujarat",
  postalCode: "396001",
  country: "India",
  phone: "+91 9876543210",
  email: "contact@nitinsocial.example",
  registrationType: "Shop & Establishment Certificate — DEMO",
  registrationNumber: "DEMO-RED-000001",
  website: "https://nitin-social.vercel.app",
} as const;

export default function VerificationPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitStage, setSubmitStage] = useState<string>("");
  const [statusData, setStatusData] = useState<StatusResponse | null>(null);

  // Tier selection state
  const [selectedTier, setSelectedTier] = useState<ActiveVerificationTier>("BLUE");
  const [draftApplicationId, setDraftApplicationId] = useState<string | null>(null);
  const [redDemoPreview, setRedDemoPreview] = useState(false);

  // Common presence fields
  const [fullName, setFullName] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [instagramUrl, setInstagramUrl] = useState("");
  const [twitterUrl, setTwitterUrl] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [publicPresenceNotes, setPublicPresenceNotes] = useState("");

  // BLUE Tick state
  const [blueCategory, setBlueCategory] = useState<string>(BLUE_TICK_CATEGORIES[0].value);
  const [blueDocumentType, setBlueDocumentType] = useState<string>(BLUE_DOCUMENT_TYPES[0]);
  const [blueJustificationReason, setBlueJustificationReason] = useState("");
  const [blueFile, setBlueFile] = useState<File | null>(null);

  // RED Tick state
  const [redCategory, setRedCategory] = useState<string>(RED_TICK_CATEGORIES[0].value);
  const [redEntityName, setRedEntityName] = useState("");
  const [redDescription, setRedDescription] = useState("");
  const [redAddress, setRedAddress] = useState("");
  const [redCity, setRedCity] = useState("");
  const [redState, setRedState] = useState("");
  const [redPostalCode, setRedPostalCode] = useState("");
  const [redCountry, setRedCountry] = useState("India");
  const [redPhone, setRedPhone] = useState("");
  const [redEmail, setRedEmail] = useState("");
  const [redRegistrationType, setRedRegistrationType] = useState("");
  const [redRegistrationNumber, setRedRegistrationNumber] = useState("");
  const [redMapsUrl, setRedMapsUrl] = useState("");

  // GOLD Tick state
  const [goldCategory, setGoldCategory] = useState<string>(GOLD_TICK_CATEGORIES[0].value);
  const [goldEntityName, setGoldEntityName] = useState("");
  const [goldDescription, setGoldDescription] = useState("");
  const [goldDesignation, setGoldDesignation] = useState("");
  const [goldDomain, setGoldDomain] = useState("");
  const [goldEmail, setGoldEmail] = useState("");
  const [goldRegistryId, setGoldRegistryId] = useState("");
  const [goldDeclaration, setGoldDeclaration] = useState("");

  // Sequential multi-document queue for RED / GOLD
  const [queuedDocs, setQueuedDocs] = useState<QueuedVerificationDoc[]>([]);

  const applyServerState = (data: StatusResponse) => {
    setStatusData(data);

    // If user is verified and eligible to upgrade, pick first eligible upgrade tier automatically
    if (data.eligibleUpgradeTiers.length > 0 && !data.eligibleUpgradeTiers.includes(selectedTier)) {
      setSelectedTier(data.eligibleUpgradeTiers[0]);
    }

    // Hydrate an active RED/GOLD DRAFT if present
    const latest = data.latestApplication;
    if (latest && latest.status === "DRAFT" && (latest.tier === "RED" || latest.tier === "GOLD")) {
      const draftTier = latest.tier as ActiveVerificationTier;
      setSelectedTier(draftTier);
      setDraftApplicationId(latest.id);
      setFullName(latest.fullName || "");
      setWebsiteUrl(latest.websiteUrl || "");
      const details = (latest.tierDetails || {}) as Record<string, string | null | undefined>;

      if (draftTier === "RED") {
        setRedCategory(latest.category || RED_TICK_CATEGORIES[0].value);
        setRedEntityName(latest.entityName || "");
        setRedDescription(details.description || "");
        setRedAddress(details.address || "");
        setRedCity(details.city || "");
        setRedState(details.state || "");
        setRedPostalCode(details.postalCode || "");
        setRedCountry(details.country || "India");
        setRedPhone(details.businessPhone || "");
        setRedEmail(details.businessEmail || "");
        setRedRegistrationType(details.registrationType || "");
        setRedRegistrationNumber(details.registrationNumber || "");
      } else {
        setGoldCategory(latest.category || GOLD_TICK_CATEGORIES[0].value);
        setGoldEntityName(latest.entityName || "");
        setGoldDescription(details.description || "");
        setGoldDesignation(details.officialDesignation || "");
        setGoldDomain(details.officialDomain || "");
        setGoldEmail(details.officialEmail || "");
        setGoldRegistryId(details.registryId || "");
        setGoldDeclaration(details.representativeDeclaration || "");
      }
    } else {
      setDraftApplicationId(null);
    }
  };

  const fetchStatus = async (): Promise<StatusResponse | null> => {
    try {
      setLoading(true);
      const res = await fetch("/api/verification/status");
      const json = await res.json();
      if (json.success && json.data) {
        applyServerState(json.data as StatusResponse);
        return json.data as StatusResponse;
      }
      toast.error(json.error || "Failed to load verification status");
      return null;
    } catch {
      toast.error("Network error fetching verification status");
      return null;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/verification/status");
        const json = await res.json();
        if (!cancelled) {
          if (json.success && json.data) {
            applyServerState(json.data as StatusResponse);
          } else {
            toast.error(json.error || "Failed to load verification status");
          }
        }
      } catch {
        if (!cancelled) {
          toast.error("Network error fetching verification status");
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if (typeof window === "undefined") return resolve(false);
      if (window.Razorpay) return resolve(true);
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handleBlueFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.size > MAX_VERIFICATION_DOCUMENT_BYTES) {
      toast.error("File size exceeds 3MB limit. Please upload a smaller file.");
      return;
    }

    const mime = file.type.split(";")[0].trim().toLowerCase();
    if (!(ALLOWED_VERIFICATION_MIME_TYPES as readonly string[]).includes(mime)) {
      toast.error("Invalid file type. Only JPEG, PNG, WebP or PDF are accepted.");
      return;
    }

    setBlueFile(file);
    toast.success(`Selected: ${file.name}`);
  };

  // ===========================================================================
  // BLUE TICK SUBMIT + RAZORPAY CHECKOUT (Preserved unchanged in behavior)
  // ===========================================================================
  const handleBlueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusData) return;

    if (!fullName.trim() || fullName.trim().length < 2) {
      toast.error("Please enter your full legal name.");
      return;
    }

    if (!blueFile) {
      toast.error("Please upload a government ID document.");
      return;
    }

    if (!statusData.meetsFollowerThreshold) {
      if (!blueJustificationReason.trim() || blueJustificationReason.trim().length < 20) {
        toast.error(
          "Public-figure justification (min 20 characters) is required for accounts under 20k followers."
        );
        return;
      }
      if (!publicPresenceNotes.trim() || publicPresenceNotes.trim().length < 10) {
        toast.error("Please provide links to your public presence, press coverage, or notable achievements.");
        return;
      }
    }

    try {
      setSubmitting(true);
      setSubmitStage("Encrypting document & creating Blue Tick application...");
      const formData = new FormData();
      formData.append("tier", "BLUE");
      formData.append("fullName", fullName.trim());
      formData.append("category", blueCategory);
      formData.append("documentType", blueDocumentType);
      if (websiteUrl.trim()) formData.append("websiteUrl", websiteUrl.trim());
      formData.append("documentFile", blueFile);

      const socialLinks = {
        instagram: instagramUrl.trim() || undefined,
        twitter: twitterUrl.trim() || undefined,
        youtube: youtubeUrl.trim() || undefined,
        linkedin: linkedinUrl.trim() || undefined,
      };
      formData.append("socialLinks", JSON.stringify(socialLinks));

      if (publicPresenceNotes.trim()) {
        formData.append("publicPresenceNotes", publicPresenceNotes.trim());
      }
      if (blueJustificationReason.trim()) {
        formData.append("justificationReason", blueJustificationReason.trim());
      }

      const applyRes = await fetch("/api/verification/apply", {
        method: "POST",
        body: formData,
      });
      const applyData = await applyRes.json();

      if (!applyRes.ok || !applyData.success) {
        toast.error(applyData.error || "Failed to submit verification application.");
        setSubmitting(false);
        return;
      }

      const applicationId = applyData.data.applicationId;
      toast.success("Application details saved securely. Proceeding to ₹299 verification fee payment...");
      setSubmitStage("Creating ₹299 verification order...");

      const orderRes = await fetch("/api/verification/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId }),
      });
      const orderData = await orderRes.json();

      if (!orderRes.ok || !orderData.success) {
        toast.error(orderData.error || "Failed to create payment order.");
        setSubmitting(false);
        await fetchStatus();
        return;
      }

      const { orderId, amount, currency, keyId } = orderData.data;
      const isScriptLoaded = await loadRazorpayScript();

      if (isScriptLoaded && window.Razorpay && !keyId.includes("placeholder")) {
        const options: Record<string, unknown> = {
          key: keyId,
          amount,
          currency,
          name: "Nitin Social",
          description: "Blue Tick Verification Subscription (₹299/mo)",
          order_id: orderId,
          handler: async function (response: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) {
            toast.loading("Verifying payment signature...");
            const verifyRes = await fetch("/api/verification/verify-payment", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                applicationId,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              }),
            });
            const verifyData = await verifyRes.json();
            if (verifyRes.ok && verifyData.success) {
              toast.success("Payment verified! Your Blue Tick application is under admin review.");
            } else {
              toast.error(verifyData.error || "Payment verification failed.");
            }
            await fetchStatus();
            setSubmitting(false);
          },
          prefill: { name: fullName },
          theme: { color: "#3b82f6" },
          modal: {
            ondismiss: function () {
              toast.info("Payment window closed. You can complete payment anytime.");
              setSubmitting(false);
            },
          },
        };

        const rzp = new window.Razorpay(options);
        rzp.open();
      } else {
        toast.info("Simulating Razorpay Test Sandbox checkout...");
        const mockPaymentId = `pay_test_${Math.random().toString(36).substring(2, 12)}`;
        const mockSignature = `sig_test_${orderId}_${mockPaymentId}`;

        const verifyRes = await fetch("/api/verification/verify-payment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            applicationId,
            razorpayOrderId: orderId,
            razorpayPaymentId: mockPaymentId,
            razorpaySignature: mockSignature,
          }),
        });
        const verifyData = await verifyRes.json();

        if (verifyRes.ok && verifyData.success) {
          toast.success("Test sandbox payment verified! Application is under admin review.");
        } else {
          toast.error(verifyData.error || "Payment verification failed.");
        }
        await fetchStatus();
        setSubmitting(false);
      }
    } catch (err) {
      console.error(err);
      toast.error("An unexpected error occurred during submission.");
      setSubmitting(false);
    }
  };

  // ===========================================================================
  // RED & GOLD MULTI-DOCUMENT QUEUE + SEQUENTIAL SUBMISSION (NO PAYMENT)
  // ===========================================================================
  const serverDraftDocs: ServerVerificationDoc[] =
    statusData?.latestApplication?.status === "DRAFT" &&
    statusData.latestApplication.id === draftApplicationId &&
    statusData.latestApplication.tier === selectedTier
      ? statusData.latestApplication.documents
      : [];

  const handleQueueFile = (docType: VerificationDocumentType, file: File) => {
    const localId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    setQueuedDocs((prev) => [
      ...prev,
      {
        localId,
        documentType: docType,
        file,
        status: "queued",
      },
    ]);
  };

  const handleRemoveQueued = (localId: string) => {
    setQueuedDocs((prev) => prev.filter((item) => item.localId !== localId));
  };

  const handleDeleteServerDoc = async (documentId: string) => {
    if (!draftApplicationId) return;
    try {
      const res = await fetch(
        `/api/verification/documents?applicationId=${encodeURIComponent(
          draftApplicationId
        )}&documentId=${encodeURIComponent(documentId)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Failed to remove draft document.");
        return;
      }
      toast.success("Draft document removed.");
      await fetchStatus();
    } catch {
      toast.error("Network error removing draft document.");
    }
  };

  const handleRedOrGoldSubmit = async (e: React.FormEvent, tier: "RED" | "GOLD") => {
    e.preventDefault();
    if (!statusData) return;
    if (tier === "RED" && redDemoPreview) return;

    if (!fullName.trim() || fullName.trim().length < 2) {
      toast.error("Authorized applicant full name (min 2 characters) is required.");
      return;
    }

    const activeCategory = tier === "RED" ? redCategory : goldCategory;
    const entityName = (tier === "RED" ? redEntityName : goldEntityName).trim();
    if (entityName.length < 2) {
      toast.error(
        tier === "RED"
          ? "Business, shop, clinic, or practice name is required."
          : "Official institution, agency, or organization name is required."
      );
      return;
    }

    let tierDetailsPayload: Record<string, unknown>;
    if (tier === "RED") {
      const check = validateRedTierDetails({
        description: redDescription,
        address: redAddress,
        city: redCity,
        state: redState,
        postalCode: redPostalCode,
        country: redCountry,
        businessPhone: redPhone,
        businessEmail: redEmail,
        registrationType: redRegistrationType || null,
        registrationNumber: redRegistrationNumber || null,
      });
      if (!check.ok) {
        toast.error(check.error);
        return;
      }
      tierDetailsPayload = { ...check.data };
    } else {
      const check = validateGoldTierDetails(
        {
          description: goldDescription,
          officialDesignation: goldDesignation,
          officialDomain: goldDomain || null,
          officialEmail: goldEmail || null,
          registryId: goldRegistryId || null,
          representativeDeclaration: goldDeclaration,
        },
        activeCategory,
        websiteUrl.trim() || null,
        publicPresenceNotes.trim() || null
      );
      if (!check.ok) {
        toast.error(check.error);
        return;
      }
      tierDetailsPayload = { ...check.data };
    }

    const activeQueued = queuedDocs.filter((d) => !d.uploadedDocId);
    const combinedDocTypes = [
      ...serverDraftDocs.map((d) => d.documentType),
      ...activeQueued.map((d) => d.documentType),
    ];
    const docCheck = validateCategoryDocuments(tier, activeCategory, combinedDocTypes);
    if (!docCheck.valid) {
      toast.error(docCheck.error || "Please attach all required supporting documents.");
      return;
    }

    try {
      setSubmitting(true);

      // Step 1: Create or update DRAFT only if we don't already have an active matching server draft
      let appId = draftApplicationId;
      const hasMatchingServerDraft =
        statusData.latestApplication?.status === "DRAFT" &&
        statusData.latestApplication.id === draftApplicationId &&
        statusData.latestApplication.tier === tier;

      if (!appId || !hasMatchingServerDraft) {
        setSubmitStage("Creating encrypted verification draft...");
        const socialLinks: Record<string, string | undefined> = {
          instagram: instagramUrl.trim() || undefined,
          twitter: twitterUrl.trim() || undefined,
          youtube: youtubeUrl.trim() || undefined,
          linkedin: linkedinUrl.trim() || undefined,
          maps: tier === "RED" ? redMapsUrl.trim() || undefined : undefined,
        };

        const draftRes = await fetch("/api/verification/apply", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tier,
            fullName: fullName.trim(),
            entityName,
            category: activeCategory,
            websiteUrl: websiteUrl.trim() || null,
            socialLinks,
            publicPresenceNotes: publicPresenceNotes.trim() || null,
            tierDetails: tierDetailsPayload,
          }),
        });
        const draftJson = await draftRes.json();

        if (!draftRes.ok || !draftJson.success) {
          toast.error(draftJson.error || "Failed to initialize verification draft.");
          setSubmitting(false);
          setSubmitStage("");
          return;
        }

        appId = draftJson.data.applicationId as string;
        setDraftApplicationId(appId);
      }

      // Step 2: Upload each queued file sequentially via POST /api/verification/documents
      for (let i = 0; i < activeQueued.length; i += 1) {
        const docItem = activeQueued[i];
        setSubmitStage(`Encrypting & uploading document ${i + 1} of ${activeQueued.length}...`);
        setQueuedDocs((prev) =>
          prev.map((q) =>
            q.localId === docItem.localId ? { ...q, status: "uploading", error: undefined } : q
          )
        );

        const docForm = new FormData();
        docForm.append("applicationId", appId);
        docForm.append("documentType", docItem.documentType);
        docForm.append("documentFile", docItem.file);

        const uploadRes = await fetch("/api/verification/documents", {
          method: "POST",
          body: docForm,
        });
        const uploadJson = await uploadRes.json();

        if (!uploadRes.ok || !uploadJson.success) {
          const errMsg = uploadJson.error || "Document upload failed.";
          setQueuedDocs((prev) =>
            prev.map((q) =>
              q.localId === docItem.localId ? { ...q, status: "error", error: errMsg } : q
            )
          );
          toast.error(`Upload failed for "${docItem.file.name}": ${errMsg}`);
          await fetchStatus();
          setSubmitting(false);
          setSubmitStage("");
          return;
        }

        setQueuedDocs((prev) =>
          prev.map((q) =>
            q.localId === docItem.localId
              ? { ...q, status: "uploaded", uploadedDocId: uploadJson.data.documentId }
              : q
          )
        );
      }

      // Step 3: Submit for manual Admin review (NO payment created or triggered)
      setSubmitStage("Finalizing application for manual Admin review...");
      const submitRes = await fetch("/api/verification/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId: appId }),
      });
      const submitJson = await submitRes.json();

      if (!submitRes.ok || !submitJson.success) {
        toast.error(submitJson.error || "Failed to submit application for review.");
        await fetchStatus();
        setSubmitting(false);
        setSubmitStage("");
        return;
      }

      setQueuedDocs([]);
      setDraftApplicationId(null);
      toast.success(
        `${getVerificationTierConfig(tier).label} application submitted for manual Admin review (no payment required).`
      );
      await fetchStatus();
    } catch (err) {
      console.error(err);
      toast.error("An unexpected error occurred while submitting.");
    } finally {
      setSubmitting(false);
      setSubmitStage("");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
          <p className="text-sm text-zinc-400">Loading verification details...</p>
        </div>
      </div>
    );
  }

  const isVerified = statusData?.isVerified ?? false;
  const currentTier: VerificationTier = statusData?.verificationTier ?? "NONE";
  const latestApp = statusData?.latestApplication ?? null;
  const isDraft = latestApp?.status === "DRAFT";
  const isUnderReview = latestApp?.status === "UNDER_REVIEW";
  const isRejected = latestApp?.status === "REJECTED";
  const isExpired =
    !isVerified &&
    (latestApp?.status === "EXPIRED" || statusData?.subscription?.status === "EXPIRED");
  const eligibleUpgradeTiers = statusData?.eligibleUpgradeTiers ?? [];
  const canSubmitNewOrUpgrade = !isUnderReview && eligibleUpgradeTiers.length > 0;
  const subscription = statusData?.subscription;
  const activeTierCfg = getVerificationTierConfig(selectedTier);

  return (
    <div className="min-h-screen bg-black text-white pb-24">
      {/* Top Navigation */}
      <div className="sticky top-0 z-30 border-b border-zinc-800/80 bg-black/80 backdrop-blur-md px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.push("/settings")}
            className="p-1.5 rounded-full hover:bg-zinc-800 text-zinc-400 hover:text-white transition"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2">
            <VerificationTierIcon tier={selectedTier} size="sm" />
            <h1 className="text-base font-bold text-white">Account Verification</h1>
          </div>
        </div>
        {isVerified && (
          <VerificationBadge
            isVerified={isVerified}
            verificationTier={currentTier}
            size="xs"
            showLabel
          />
        )}
      </div>

      <div className="max-w-3xl mx-auto px-4 pt-6 space-y-6">
        {/* Hero Banner */}
        <div className="relative overflow-hidden rounded-3xl border border-zinc-800 bg-gradient-to-br from-blue-950/35 via-zinc-900 to-black p-6 shadow-2xl">
          <div className="relative z-10 space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-zinc-200 text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              Multi-Tier Identity &amp; Authority Verification
            </div>
            <h2 className="text-2xl font-black tracking-tight text-white">
              Get Verified on Nitin Social
            </h2>
            <p className="text-sm text-zinc-300 leading-relaxed max-w-xl">
              Choose the verification badge tailored to your account type: Blue Tick for personal
              creators and public figures, Red Tick for verified businesses and professionals, or
              Gold Tick for government bodies, major institutions, and official leaders.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-4 text-xs text-zinc-400">
              <div className="flex items-center gap-1.5">
                <Lock className="h-4 w-4 text-emerald-400" />
                <span>AES-256-GCM Encrypted Documents</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Shield className="h-4 w-4 text-blue-400" />
                <span>Strict Manual Admin Review</span>
              </div>
            </div>
          </div>
        </div>

        {/* Status Card: Verified Active */}
        {isVerified && (
          <div className="rounded-3xl border border-emerald-500/30 bg-emerald-950/20 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <span>{getVerificationTierConfig(currentTier).label} Active</span>
                    <VerificationBadge
                      isVerified={isVerified}
                      verificationTier={currentTier}
                      size="md"
                    />
                  </h3>
                  <p className="text-xs text-emerald-300/90 font-medium">
                    Verified by Admin • Your official badge is live across Nitin Social.
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                APPROVED • Verified by Admin
              </span>
            </div>

            {subscription ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1 text-xs">
                <div className="p-3 rounded-2xl bg-black/40 border border-zinc-800">
                  <span className="text-zinc-500 block">Status</span>
                  <span className="text-emerald-400 font-semibold uppercase">{subscription.status}</span>
                </div>
                <div className="p-3 rounded-2xl bg-black/40 border border-zinc-800">
                  <span className="text-zinc-500 block">Active Tier</span>
                  <span className="text-white font-semibold">
                    {getVerificationTierConfig(currentTier).label}
                  </span>
                </div>
                <div className="p-3 rounded-2xl bg-black/40 border border-zinc-800 col-span-2 sm:col-span-1">
                  <span className="text-zinc-500 block">Days Remaining</span>
                  <span className="text-white font-semibold">{subscription.daysRemaining} days left</span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-zinc-400">
                Legacy / permanent verification active.
              </p>
            )}
          </div>
        )}

        {/* Status Card: Under Review */}
        {isUnderReview && latestApp && (
          <div className="rounded-3xl border border-blue-500/30 bg-blue-950/20 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-400">
                  <Clock className="h-6 w-6 animate-pulse" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <span>Application Under Review</span>
                    <VerificationTierIcon
                      tier={(latestApp.tier as ActiveVerificationTier) || "BLUE"}
                      size="sm"
                    />
                  </h3>
                  <p className="text-xs text-blue-300">
                    {latestApp.tier === "BLUE"
                      ? "Your ₹299 verification fee was verified. Administrators are reviewing your identity document."
                      : `${getVerificationTierConfig((latestApp.tier as VerificationTier) || "RED").label} manual review is in progress — no payment required.`}
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                UNDER REVIEW
              </span>
            </div>

            {latestApp.entityName && (
              <div className="text-xs bg-black/40 border border-zinc-800 rounded-2xl p-3 flex flex-wrap justify-between gap-2">
                <span className="text-zinc-400">
                  Entity: <strong className="text-white">{latestApp.entityName}</strong>
                </span>
                <span className="text-zinc-400">
                  Submitted Documents:{" "}
                  <strong className="text-white">{latestApp.documents.length} encrypted file(s)</strong>
                </span>
              </div>
            )}

            <div className="space-y-2.5 pt-2 border-t border-zinc-800/80 text-xs">
              <div className="flex items-center gap-3 text-emerald-400">
                <Check className="h-4 w-4" />
                <span>
                  Application &amp; {latestApp.documents.length} encrypted document(s) submitted
                </span>
              </div>
              {latestApp.tier === "BLUE" ? (
                <div className="flex items-center gap-3 text-emerald-400">
                  <Check className="h-4 w-4" />
                  <span>₹299 Verification fee verified</span>
                </div>
              ) : (
                <div className="flex items-center gap-3 text-emerald-400">
                  <Check className="h-4 w-4" />
                  <span>No online payment required • Direct manual admin queue</span>
                </div>
              )}
              <div className="flex items-center gap-3 text-blue-400 font-semibold">
                <Clock className="h-4 w-4 animate-spin" />
                <span>Manual administrator review in progress</span>
              </div>
              <div className="flex items-center gap-3 text-zinc-500">
                <CheckCircle2 className="h-4 w-4" />
                <span>Verified by Admin badge activation (Upon approval)</span>
              </div>
            </div>
          </div>
        )}

        {/* Status Card: Draft Resumption Notice */}
        {!isUnderReview && isDraft && latestApp && (
          <div className="rounded-3xl border border-amber-500/30 bg-amber-950/20 p-5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
                <FileText className="h-4 w-4" />
                <span>Draft Application Saved ({latestApp.tier} Tick)</span>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                DRAFT • {latestApp.documents.length} DOC(S) UPLOADED
              </span>
            </div>
            <p className="text-xs text-zinc-300">
              Your {latestApp.tier === "RED" ? "Red Tick" : "Gold Tick"} draft for{" "}
              <strong className="text-white">{latestApp.entityName || latestApp.fullName}</strong>{" "}
              is saved with {latestApp.documents.length} encrypted document(s). Add any remaining
              supporting documents below and click submit, or clear the draft if starting over.
            </p>
            <div>
              <button
                type="button"
                onClick={() => {
                  setDraftApplicationId(null);
                  setQueuedDocs([]);
                  toast.info("Form unlocked for a fresh draft submission.");
                }}
                className="text-xs text-amber-300 underline hover:text-amber-200"
              >
                Start a fresh application instead
              </button>
            </div>
          </div>
        )}

        {/* Status Card: Rejected */}
        {!isVerified && isRejected && latestApp && (
          <div className="rounded-3xl border border-red-500/30 bg-red-950/20 p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 text-red-400">
                <AlertTriangle className="h-6 w-6" />
                <h3 className="text-base font-bold text-white">Previous Application Not Approved</h3>
              </div>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-red-500/20 text-red-300 border border-red-500/30">
                REJECTED
              </span>
            </div>
            <p className="text-xs text-red-200">
              Reason provided by administrator:{" "}
              <span className="font-semibold text-white">
                &ldquo;{latestApp.rejectionReason || "Verification criteria not met."}&rdquo;
              </span>
            </p>
            <p className="text-xs text-zinc-400">
              You may submit a new application below with updated supporting documentation.
            </p>
          </div>
        )}

        {/* Status Card: Expired */}
        {isExpired && (
          <div className="rounded-3xl border border-zinc-700 bg-zinc-900/70 p-6 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-zinc-200 font-bold text-base">
                <Clock className="h-5 w-5 text-zinc-400" />
                <span>Previous Verification Expired</span>
              </div>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700">
                EXPIRED
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              Your 30-day verification period has ended. Submit a fresh verification request below
              to renew your badge.
            </p>
          </div>
        )}

        {/* Tier Selector + Active Application Form */}
        {canSubmitNewOrUpgrade && (
          <div className="space-y-6">
            {/* Upgrade header when verified user can upgrade BLUE -> RED/GOLD or RED -> GOLD */}
            {isVerified && (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 text-xs text-zinc-300">
                <strong className="text-white block mb-0.5">Eligible Tier Upgrades Available</strong>
                Your current tier is {getVerificationTierConfig(currentTier).label}. You may apply to
                upgrade to a higher verification tier below.
              </div>
            )}

            {/* Tier Cards */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Select Verification Tier
              </Label>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {ACTIVE_VERIFICATION_TIERS.map((tierKey) => {
                  const cfg = VERIFICATION_TIER_CONFIG[tierKey];
                  const isEligible = canUpgradeVerificationTier(currentTier, tierKey);
                  const isSelected = selectedTier === tierKey;
                  const priceText =
                    tierKey === "BLUE"
                      ? `₹${cfg.priceInr.toLocaleString("en-IN")} / ${cfg.durationDays} days`
                      : `₹${cfg.priceInr.toLocaleString("en-IN")} / ${cfg.durationDays} days`;

                  const activeBorder =
                    tierKey === "BLUE"
                      ? "border-blue-500 bg-blue-950/25 shadow-[0_0_25px_rgba(59,130,246,0.18)]"
                      : tierKey === "RED"
                        ? "border-red-500 bg-red-950/25 shadow-[0_0_25px_rgba(239,68,68,0.18)]"
                        : "border-amber-500 bg-amber-950/25 shadow-[0_0_25px_rgba(245,158,11,0.18)]";

                  return (
                    <button
                      key={tierKey}
                      type="button"
                      disabled={!isEligible || submitting}
                      onClick={() => {
                        setSelectedTier(tierKey);
                        if (tierKey !== "RED") {
                          setRedDemoPreview(false);
                        }
                        if (tierKey !== latestApp?.tier) {
                          setQueuedDocs([]);
                        }
                      }}
                      className={`text-left rounded-2xl border p-4 transition flex flex-col justify-between gap-3 ${
                        !isEligible
                          ? "border-zinc-800/70 bg-zinc-900/30 opacity-50 cursor-not-allowed"
                          : isSelected
                            ? activeBorder
                            : "border-zinc-800 bg-zinc-900/60 hover:border-zinc-700"
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <VerificationTierIcon tier={tierKey} size="md" />
                            <span className="font-bold text-sm text-white">{cfg.label}</span>
                          </div>
                          {currentTier === tierKey && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed">{cfg.subtitle}</p>
                      </div>

                      <div className="pt-2 border-t border-zinc-800/80 space-y-1">
                        <div className="text-sm font-black text-white">{priceText}</div>
                        <div className="text-[11px] font-medium">
                          {cfg.requiresPayment ? (
                            <span className="text-blue-400">Razorpay checkout • Admin approval</span>
                          ) : (
                            <span className="text-emerald-400">
                              Display price only • No payment required
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ================================================================= */}
            {/* FORM 1: BLUE TICK                                                 */}
            {/* ================================================================= */}
            {selectedTier === "BLUE" && (
              <form onSubmit={handleBlueSubmit} className="space-y-6">
                <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                      Follower Eligibility Check
                    </span>
                    <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-zinc-800 text-zinc-200">
                      {statusData?.followerCount.toLocaleString()} Genuine Followers
                    </span>
                  </div>

                  {statusData?.meetsFollowerThreshold ? (
                    <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs">
                      <Check className="h-4 w-4 mt-0.5 shrink-0" />
                      <div>
                        <span className="font-bold block">Standard Follower Threshold Met</span>
                        You have 20,000+ genuine followers, qualifying you for standard identity
                        review.
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs">
                      <Info className="h-4 w-4 mt-0.5 shrink-0" />
                      <div>
                        <span className="font-bold block">Notable Public-Figure Route</span>
                        You have fewer than 20,000 followers. Provide public-figure justification
                        and verifiable media/press links for manual review.
                      </div>
                    </div>
                  )}
                </div>

                <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <FileText className="h-4 w-4 text-blue-400" />
                    1. Personal Identity &amp; Categorization
                  </h3>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-zinc-400">
                      Full Legal Name (as on Government ID) *
                    </Label>
                    <Input
                      required
                      placeholder="e.g. Nitin Thakur"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">Blue Tick Category *</Label>
                      <select
                        value={blueCategory}
                        onChange={(e) => setBlueCategory(e.target.value)}
                        className="w-full bg-zinc-800 border border-zinc-700 text-white rounded-xl text-sm p-2.5 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        {BLUE_TICK_CATEGORIES.map((cat) => (
                          <option key={cat.value} value={cat.value}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                      <span className="text-[11px] text-zinc-500 block">
                        For shops, clinics, or businesses, select Red Tick above.
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">Government ID Type *</Label>
                      <select
                        value={blueDocumentType}
                        onChange={(e) => setBlueDocumentType(e.target.value)}
                        className="w-full bg-zinc-800 border border-zinc-700 text-white rounded-xl text-sm p-2.5 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        {BLUE_DOCUMENT_TYPES.map((doc) => (
                          <option key={doc} value={doc}>
                            {VERIFICATION_DOCUMENT_LABELS[doc]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2">
                    <Label className="text-xs text-zinc-400">
                      Upload Government ID Document (Max 3MB) *
                    </Label>
                    <div className="border-2 border-dashed border-zinc-700 hover:border-blue-500/50 rounded-2xl p-4 text-center cursor-pointer transition bg-zinc-950/40 relative">
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        onChange={handleBlueFileChange}
                        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                      />
                      <div className="flex flex-col items-center gap-2">
                        <Upload className="h-6 w-6 text-blue-400" />
                        {blueFile ? (
                          <div className="flex items-center gap-2 text-xs text-emerald-400 font-semibold">
                            <FileCheck className="h-4 w-4" />
                            <span>
                              {blueFile.name} ({(blueFile.size / (1024 * 1024)).toFixed(2)} MB)
                            </span>
                          </div>
                        ) : (
                          <>
                            <span className="text-xs text-zinc-300 font-medium">
                              Click or drag government ID file here
                            </span>
                            <span className="text-[11px] text-zinc-500">
                              Supports JPG, PNG, WebP or PDF (Max 3MB)
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-start gap-2 p-2.5 rounded-xl bg-blue-950/30 border border-blue-500/20 text-[11px] text-blue-300">
                      <Lock className="h-3.5 w-3.5 mt-0.5 shrink-0 text-blue-400" />
                      <span>
                        <strong>Strict Privacy Guarantee:</strong> Your ID is encrypted using
                        AES-256-GCM and stored privately for authorized Admin review only.
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <ExternalLink className="h-4 w-4 text-purple-400" />
                    2. Public Presence &amp; Verifiable Links
                  </h3>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-zinc-400">
                      Official Website / Portfolio URL (Optional)
                    </Label>
                    <Input
                      placeholder="https://yourname.com"
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">Instagram Handle / URL</Label>
                      <Input
                        placeholder="https://instagram.com/yourhandle"
                        value={instagramUrl}
                        onChange={(e) => setInstagramUrl(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">X (Twitter) URL</Label>
                      <Input
                        placeholder="https://x.com/yourhandle"
                        value={twitterUrl}
                        onChange={(e) => setTwitterUrl(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">YouTube Channel URL</Label>
                      <Input
                        placeholder="https://youtube.com/@channel"
                        value={youtubeUrl}
                        onChange={(e) => setYoutubeUrl(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">LinkedIn Profile URL</Label>
                      <Input
                        placeholder="https://linkedin.com/in/profile"
                        value={linkedinUrl}
                        onChange={(e) => setLinkedinUrl(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-zinc-400">
                      Press Coverage, Media Articles &amp; Public Presence{" "}
                      {!statusData?.meetsFollowerThreshold && "*"}
                    </Label>
                    <textarea
                      rows={3}
                      placeholder="Paste links to news publications, Wikipedia, interviews, awards, or public records..."
                      value={publicPresenceNotes}
                      onChange={(e) => setPublicPresenceNotes(e.target.value)}
                      className="w-full bg-zinc-800 border border-zinc-700 text-white rounded-xl text-sm p-3 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>

                  {!statusData?.meetsFollowerThreshold && (
                    <div className="space-y-1.5">
                      <Label className="text-xs text-amber-300">
                        Notable Public-Figure Justification (Required for &lt;20k followers) *
                      </Label>
                      <textarea
                        rows={3}
                        placeholder="Explain why you are a recognized public figure, notable creator, or subject of public interest..."
                        value={blueJustificationReason}
                        onChange={(e) => setBlueJustificationReason(e.target.value)}
                        className="w-full bg-zinc-800 border border-amber-500/40 text-white rounded-xl text-sm p-3 focus:outline-none focus:ring-1 focus:ring-amber-500"
                      />
                    </div>
                  )}
                </div>

                <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-white">Blue Tick Verification Fee</h4>
                      <p className="text-xs text-zinc-400">
                        Fixed rate • 30-day review &amp; verification period
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-2xl font-black text-white">₹299</span>
                      <span className="text-xs text-zinc-400 block">/ 30 days</span>
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-zinc-950/60 border border-zinc-800/80 text-[11px] text-zinc-400 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-zinc-300 font-semibold">
                      <AlertCircle className="h-3.5 w-3.5 text-blue-400" />
                      <span>Important Blue Tick Rules:</span>
                    </div>
                    <p>• The ₹299 fee covers identity authenticity review.</p>
                    <p>• Payment does <strong>NOT</strong> automatically grant the Blue Tick.</p>
                    <p>• Blue Tick activates only after manual admin approval.</p>
                  </div>

                  <Button
                    type="submit"
                    disabled={submitting}
                    className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-6 rounded-2xl text-base shadow-[0_0_20px_rgba(59,130,246,0.4)] transition"
                  >
                    {submitting ? (
                      <div className="flex items-center gap-2">
                        <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>{submitStage || "Processing Application & Secure Payment..."}</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <CreditCard className="h-5 w-5" />
                        <span>Submit Application &amp; Pay ₹299</span>
                      </div>
                    )}
                  </Button>
                </div>
              </form>
            )}

            {/* ================================================================= */}
            {/* FORM 2: RED TICK (Business / Professional — NO PAYMENT)           */}
            {/* ================================================================= */}
            {selectedTier === "RED" && (
              <div className="space-y-6">
                {/* Informational Price & Manual Review Notice + Demo Mode Toggle */}
                <div className="rounded-3xl border border-red-500/30 bg-red-950/20 p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <VerificationTierIcon tier="RED" size="md" />
                      <h3 className="text-base font-bold text-white">
                        Red Tick — Business &amp; Professional Verification
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold px-3 py-1 rounded-full bg-red-500/15 text-red-300 border border-red-500/30">
                        Reference Tier Rate: ₹2,000 / 30 days
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={submitting}
                        onClick={() => setRedDemoPreview((prev) => !prev)}
                        className={`rounded-xl text-xs font-semibold gap-1.5 ${
                          redDemoPreview
                            ? "bg-amber-500/20 border-amber-400/50 text-amber-200 hover:bg-amber-500/30"
                            : "bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800"
                        }`}
                      >
                        {redDemoPreview ? (
                          <>
                            <X className="h-3.5 w-3.5" />
                            <span>Exit Preview</span>
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" />
                            <span>Preview Demo</span>
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                  <p className="text-xs font-semibold text-emerald-300">
                    Payment is currently not required. Application will be reviewed manually by Admin.
                  </p>
                </div>

                {redDemoPreview ? (
                  /* UI-Only Read-Only Demo Preview (Never touches API, DB, Blob, or files) */
                  <div className="space-y-6">
                    {/* Visible Demo Disclaimer Banner */}
                    <div className="rounded-3xl border-2 border-amber-400/60 bg-amber-950/35 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                          <p className="text-sm font-black text-amber-200">
                            DEMO / PREVIEW ONLY — This information is not submitted for verification.
                          </p>
                          <p className="text-xs text-amber-300/85">
                            Sample UI walkthrough only. Zero database records, documents, or payment
                            requests are created in Preview mode.
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setRedDemoPreview(false)}
                        className="bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold rounded-xl text-xs shrink-0 gap-1.5"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Exit Preview</span>
                      </Button>
                    </div>

                    {/* Demo Section 1: Business Identity */}
                    <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-white flex items-center gap-2">
                          <Building2 className="h-4 w-4 text-red-400" />
                          1. Business / Professional Identity
                        </h3>
                        <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          DEMO PREVIEW
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs text-zinc-400">Account Type / Category</Label>
                          <Input
                            readOnly
                            value={RED_TICK_DEMO_DATA.accountType}
                            className="bg-zinc-800/80 border-zinc-700 text-zinc-100 rounded-xl text-sm"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs text-zinc-400">Owner Name</Label>
                          <Input
                            readOnly
                            value={RED_TICK_DEMO_DATA.ownerName}
                            className="bg-zinc-800/80 border-zinc-700 text-zinc-100 rounded-xl text-sm"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs text-zinc-400">Business Name</Label>
                        <Input
                          readOnly
                          value={RED_TICK_DEMO_DATA.businessName}
                          className="bg-zinc-800/80 border-zinc-700 text-zinc-100 rounded-xl text-sm"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs text-zinc-400">
                          Business / Professional Description
                        </Label>
                        <textarea
                          readOnly
                          rows={3}
                          value={RED_TICK_DEMO_DATA.description}
                          className="w-full bg-zinc-800/80 border border-zinc-700 text-zinc-100 rounded-xl text-sm p-3 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Demo Section 2: Address, Contact & Registration */}
                    <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <FileText className="h-4 w-4 text-red-400" />
                        2. Operating Address, Contact &amp; Registration
                      </h3>

                      <div className="space-y-1.5">
                        <Label className="text-xs text-zinc-400">Address</Label>
                        <Input
                          readOnly
                          value={RED_TICK_DEMO_DATA.address}
                          className="bg-zinc-800/80 border-zinc-700 text-zinc-100 rounded-xl text-sm"
                        />
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs text-zinc-400">City</Label>
                          <Input
                            readOnly
                            value={RED_TICK_DEMO_DATA.city}
                            className="bg-zinc-800/80 border-zinc-700 text-zinc-100 rounded-xl text-sm"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs text-zinc-400">State</Label>
                          <Input
                            readOnly
                            value={RED_TICK_DEMO_DATA.state}
                            className="bg-zinc-800/80 border-zinc-700 text-zinc-100 rounded-xl text-sm"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs text-zinc-400">PIN</Label>
                          <Input
                            readOnly
                            value={RED_TICK_DEMO_DATA.postalCode}
                            className="bg-zinc-800/80 border-zinc-700 text-zinc-100 rounded-xl text-sm"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs text-zinc-400">Country</Label>
                          <Input
                            readOnly
                            value={RED_TICK_DEMO_DATA.country}
                            className="bg-zinc-800/80 border-zinc-700 text-zinc-100 rounded-xl text-sm"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs text-zinc-400">Phone</Label>
                          <Input
                            readOnly
                            value={RED_TICK_DEMO_DATA.phone}
                            className="bg-zinc-800/80 border-zinc-700 text-zinc-100 rounded-xl text-sm"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs text-zinc-400">Email</Label>
                          <Input
                            readOnly
                            value={RED_TICK_DEMO_DATA.email}
                            className="bg-zinc-800/80 border-zinc-700 text-zinc-100 rounded-xl text-sm"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs text-zinc-400">Registration Type</Label>
                          <Input
                            readOnly
                            value={RED_TICK_DEMO_DATA.registrationType}
                            className="bg-zinc-800/80 border-zinc-700 text-zinc-100 rounded-xl text-sm"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs text-zinc-400">Registration Number</Label>
                          <Input
                            readOnly
                            value={RED_TICK_DEMO_DATA.registrationNumber}
                            className="bg-zinc-800/80 border-zinc-700 text-zinc-100 rounded-xl text-sm"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs text-zinc-400">Website</Label>
                        <Input
                          readOnly
                          value={RED_TICK_DEMO_DATA.website}
                          className="bg-zinc-800/80 border-zinc-700 text-zinc-100 rounded-xl text-sm"
                        />
                      </div>
                    </div>

                    {/* Demo Section 3: Document Placeholder & Real Requirements */}
                    <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold text-white">
                            Supporting Verification Documents (1–3 required)
                          </h4>
                          <p className="text-[11px] text-zinc-400">
                            JPEG, PNG, WebP, PDF • Max 3 MB per real document • Encrypted private
                            storage • Admin-only review
                          </p>
                        </div>
                        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          DEMO PLACEHOLDER
                        </span>
                      </div>

                      <div className="rounded-2xl border border-dashed border-amber-500/40 bg-amber-950/15 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <FileCheck className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <p className="text-sm font-bold text-white">
                              Demo Document — Shop &amp; Establishment Certificate
                            </p>
                            <p className="text-xs text-zinc-400">
                              Preview only — no document uploaded to server
                            </p>
                          </div>
                        </div>
                        <span className="text-[11px] font-black px-2.5 py-1 rounded-full bg-red-500/20 text-red-300 border border-red-500/40 self-start sm:self-center">
                          DEMO / NOT VALID
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-zinc-300 bg-black/40 border border-zinc-800 rounded-2xl p-3.5">
                        <div>• 1–3 supporting documents required</div>
                        <div>• Allowed formats: JPEG, PNG, WebP, PDF</div>
                        <div>• Max 3 MB per real document</div>
                        <div>• AES-256-GCM encrypted private storage</div>
                        <div className="sm:col-span-2">• Strict Admin-only manual review</div>
                      </div>
                    </div>

                    {/* Demo Section 4: Pricing & Disabled Submission */}
                    <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <h4 className="text-sm font-bold text-white">
                            Red Tick Plan Rate (Display Only)
                          </h4>
                          <p className="text-xs text-emerald-400 font-medium">
                            Payment is currently not required. Application will be reviewed manually
                            by Admin.
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="text-2xl font-black text-white">
                            ₹{activeTierCfg.priceInr.toLocaleString("en-IN")}
                          </span>
                          <span className="text-xs text-zinc-400 block">/ 30 days</span>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-3">
                        <Button
                          type="button"
                          disabled
                          className="flex-1 bg-zinc-800 text-zinc-400 border border-zinc-700 font-bold py-6 rounded-2xl text-sm cursor-not-allowed opacity-80"
                        >
                          Submission disabled in Demo Preview.
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setRedDemoPreview(false)}
                          className="bg-zinc-900 border-zinc-700 hover:bg-zinc-800 text-white font-semibold py-6 px-6 rounded-2xl text-sm"
                        >
                          Exit Preview
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={(e) => handleRedOrGoldSubmit(e, "RED")} className="space-y-6">

                {/* Section 1: Category & Business Identity */}
                <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-red-400" />
                    1. Business / Professional Identity
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">Business / Professional Category *</Label>
                      <select
                        value={redCategory}
                        onChange={(e) => setRedCategory(e.target.value)}
                        className="w-full bg-zinc-800 border border-zinc-700 text-white rounded-xl text-sm p-2.5 focus:outline-none focus:ring-1 focus:ring-red-500"
                      >
                        {RED_TICK_CATEGORIES.map((cat) => (
                          <option key={cat.value} value={cat.value}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">
                        Applicant / Authorized Person Legal Name *
                      </Label>
                      <Input
                        required
                        placeholder="e.g. Dr. Aarav Mehta / Owner Name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-zinc-400">
                      Registered Business, Clinic, Shop, or Practice Name *
                    </Label>
                    <Input
                      required
                      placeholder="e.g. Patel Hardware & Electricals / Wellness Dental Clinic"
                      value={redEntityName}
                      onChange={(e) => setRedEntityName(e.target.value)}
                      className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-zinc-400">
                      Business / Professional Description (min 20 characters) *
                    </Label>
                    <textarea
                      required
                      rows={3}
                      placeholder="Describe your products, medical/professional practice, services offered, and operating details..."
                      value={redDescription}
                      onChange={(e) => setRedDescription(e.target.value)}
                      className="w-full bg-zinc-800 border border-zinc-700 text-white rounded-xl text-sm p-3 focus:outline-none focus:ring-1 focus:ring-red-500"
                    />
                  </div>
                </div>

                {/* Section 2: Address, Contact & Registration */}
                <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <FileText className="h-4 w-4 text-red-400" />
                    2. Operating Address, Contact &amp; Registration
                  </h3>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-zinc-400">Street / Shop / Clinic Address *</Label>
                    <Input
                      required
                      placeholder="Shop No. 12, Station Road, Valsad"
                      value={redAddress}
                      onChange={(e) => setRedAddress(e.target.value)}
                      className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">City *</Label>
                      <Input
                        required
                        placeholder="Valsad"
                        value={redCity}
                        onChange={(e) => setRedCity(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">State *</Label>
                      <Input
                        required
                        placeholder="Gujarat"
                        value={redState}
                        onChange={(e) => setRedState(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">Postal Code *</Label>
                      <Input
                        required
                        placeholder="396001"
                        value={redPostalCode}
                        onChange={(e) => setRedPostalCode(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">Country *</Label>
                      <Input
                        required
                        placeholder="India"
                        value={redCountry}
                        onChange={(e) => setRedCountry(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">Business / Practice Phone *</Label>
                      <Input
                        required
                        placeholder="+91 9876543210"
                        value={redPhone}
                        onChange={(e) => setRedPhone(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">Business / Work Email *</Label>
                      <Input
                        required
                        type="email"
                        placeholder="contact@yourbusiness.in"
                        value={redEmail}
                        onChange={(e) => setRedEmail(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">
                        Registration / Licence Type (Recommended)
                      </Label>
                      <Input
                        placeholder="e.g. Shop Act / GST / FSSAI / NMC / Udyam"
                        value={redRegistrationType}
                        onChange={(e) => setRedRegistrationType(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">
                        Registration / Licence Number (Optional)
                      </Label>
                      <Input
                        placeholder="e.g. UDYAM-GJ-00-0000000"
                        value={redRegistrationNumber}
                        onChange={(e) => setRedRegistrationNumber(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">Website URL (Optional)</Label>
                      <Input
                        placeholder="https://yourbusiness.com"
                        value={websiteUrl}
                        onChange={(e) => setWebsiteUrl(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">Google Maps / Storefront Link (Optional)</Label>
                      <Input
                        placeholder="https://maps.google.com/..."
                        value={redMapsUrl}
                        onChange={(e) => setRedMapsUrl(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>
                  </div>
                </div>

                {/* Section 3: Multi-Document Uploader */}
                <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5">
                  <MultiDocumentUploader
                    tier="RED"
                    category={redCategory}
                    queuedDocs={queuedDocs}
                    serverDocs={serverDraftDocs}
                    canRemoveServerDocs={Boolean(draftApplicationId)}
                    disabled={submitting}
                    onQueueFile={handleQueueFile}
                    onRemoveQueued={handleRemoveQueued}
                    onDeleteServerDoc={handleDeleteServerDoc}
                  />
                </div>

                {/* Section 4: Submit Footer (Strictly NO Razorpay / Pay Button) */}
                <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-white">Red Tick Plan Rate (Display Only)</h4>
                      <p className="text-xs text-emerald-400 font-medium">
                        Payment is currently not required. Application will be reviewed manually by Admin.
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-2xl font-black text-white">
                        ₹{activeTierCfg.priceInr.toLocaleString("en-IN")}
                      </span>
                      <span className="text-xs text-zinc-400 block">/ 30 days (No charge now)</span>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={submitting}
                    className="w-full bg-red-600 hover:bg-red-500 text-white font-bold py-6 rounded-2xl text-base shadow-[0_0_20px_rgba(239,68,68,0.3)] transition"
                  >
                    {submitting ? (
                      <div className="flex items-center gap-2">
                        <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>{submitStage || "Submitting Red Tick Application..."}</span>
                      </div>
                    ) : (
                      <span>Submit Red Tick Application for Admin Review</span>
                    )}
                  </Button>
                </div>
                  </form>
                )}
              </div>
            )}

            {/* ================================================================= */}
            {/* FORM 3: GOLD TICK (Institutional / Govt / Leader — NO PAYMENT)    */}
            {/* ================================================================= */}
            {selectedTier === "GOLD" && (
              <form onSubmit={(e) => handleRedOrGoldSubmit(e, "GOLD")} className="space-y-6">
                {/* Strict Anti-Self-Claim Policy & No Payment Banner */}
                <div className="rounded-3xl border border-amber-500/35 bg-amber-950/20 p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <VerificationTierIcon tier="GOLD" size="md" />
                      <h3 className="text-base font-bold text-white">
                        Gold Tick — Official &amp; Authoritative Verification
                      </h3>
                    </div>
                    <span className="text-xs font-bold px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                      Reference Tier Rate: ₹5,000 / 30 days
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-emerald-300">
                    Payment is currently not required. Application will be reviewed manually by Admin.
                  </p>
                  <div className="flex items-start gap-2.5 rounded-2xl bg-black/40 border border-amber-500/25 p-3 text-xs text-amber-200">
                    <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Strict Eligibility Rule:</strong> Gold Tick is NOT granted simply because
                      someone claims wealth, fame, or personal status. Verifiable statutory/government
                      authorization, regulatory corporate filings, official institutional domain/email,
                      and independent public records are mandatory.
                    </span>
                  </div>
                </div>

                {/* Section 1: Institutional / Authority Identity */}
                <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Landmark className="h-4 w-4 text-amber-400" />
                    1. Official Entity &amp; Representative Authority
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">Gold Tick Category *</Label>
                      <select
                        value={goldCategory}
                        onChange={(e) => setGoldCategory(e.target.value)}
                        className="w-full bg-zinc-800 border border-zinc-700 text-white rounded-xl text-sm p-2.5 focus:outline-none focus:ring-1 focus:ring-amber-500"
                      >
                        {GOLD_TICK_CATEGORIES.map((cat) => (
                          <option key={cat.value} value={cat.value}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">
                        Authorized Representative / Official Legal Name *
                      </Label>
                      <Input
                        required
                        placeholder="Full legal name of official or representative"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">
                        Official Organization / Ministry / Enterprise Name *
                      </Label>
                      <Input
                        required
                        placeholder="e.g. Municipal Corporation / National Bank / Tata Group"
                        value={goldEntityName}
                        onChange={(e) => setGoldEntityName(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">
                        Official Role, Rank, or Designation *
                      </Label>
                      <Input
                        required
                        placeholder="e.g. Public Information Officer / Chairperson / Director"
                        value={goldDesignation}
                        onChange={(e) => setGoldDesignation(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-zinc-400">
                      Official Organization / Leadership Description (min 20 characters) *
                    </Label>
                    <textarea
                      required
                      rows={3}
                      placeholder="Summarize the statutory mandate, public institution scope, or audited corporate standing..."
                      value={goldDescription}
                      onChange={(e) => setGoldDescription(e.target.value)}
                      className="w-full bg-zinc-800 border border-zinc-700 text-white rounded-xl text-sm p-3 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  </div>
                </div>

                {/* Section 2: Domains, Registry & Evidence */}
                <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <ExternalLink className="h-4 w-4 text-amber-400" />
                    2. Official Domain, Statutory Registry &amp; Public Evidence
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">
                        Official Domain (e.g. gov.in, nic.in, company.com)
                      </Label>
                      <Input
                        placeholder="e.g. gujarat.gov.in"
                        value={goldDomain}
                        onChange={(e) => setGoldDomain(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">
                        Official Institutional Email (Optional)
                      </Label>
                      <Input
                        type="email"
                        placeholder="press@organization.gov.in"
                        value={goldEmail}
                        onChange={(e) => setGoldEmail(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">
                        Official Website URL {goldCategory !== "PROMINENT_BUSINESS_LEADER" && "*"}
                      </Label>
                      <Input
                        placeholder="https://www.official-portal.gov.in"
                        value={websiteUrl}
                        onChange={(e) => setWebsiteUrl(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs text-zinc-400">
                        Statutory Charter / CIN / DIN / Gazette Reference ID
                      </Label>
                      <Input
                        placeholder="e.g. CIN / Gazette Notification Number"
                        value={goldRegistryId}
                        onChange={(e) => setGoldRegistryId(e.target.value)}
                        className="bg-zinc-800 border-zinc-700 text-white rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-zinc-400">
                      Authorized Representative Declaration (min 15 characters) *
                    </Label>
                    <textarea
                      required
                      rows={2}
                      placeholder="Confirm your official authority to represent this entity and handle its public account..."
                      value={goldDeclaration}
                      onChange={(e) => setGoldDeclaration(e.target.value)}
                      className="w-full bg-zinc-800 border border-zinc-700 text-white rounded-xl text-sm p-3 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-zinc-400">
                      Authoritative Public Evidence Links (min 20 characters) *
                    </Label>
                    <textarea
                      required
                      rows={3}
                      placeholder="Provide official government directory links, MCA/BSE/NSE filings, Wikipedia, or major news citations..."
                      value={publicPresenceNotes}
                      onChange={(e) => setPublicPresenceNotes(e.target.value)}
                      className="w-full bg-zinc-800 border border-zinc-700 text-white rounded-xl text-sm p-3 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  </div>
                </div>

                {/* Section 3: Multi-Document Uploader (2-5 docs) */}
                <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5">
                  <MultiDocumentUploader
                    tier="GOLD"
                    category={goldCategory}
                    queuedDocs={queuedDocs}
                    serverDocs={serverDraftDocs}
                    canRemoveServerDocs={Boolean(draftApplicationId)}
                    disabled={submitting}
                    onQueueFile={handleQueueFile}
                    onRemoveQueued={handleRemoveQueued}
                    onDeleteServerDoc={handleDeleteServerDoc}
                  />
                </div>

                {/* Section 4: Submit Footer (Strictly NO Razorpay / Pay Button) */}
                <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-white">Gold Tick Plan Rate (Display Only)</h4>
                      <p className="text-xs text-emerald-400 font-medium">
                        Payment is currently not required. Application will be reviewed manually by Admin.
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-2xl font-black text-white">
                        ₹{activeTierCfg.priceInr.toLocaleString("en-IN")}
                      </span>
                      <span className="text-xs text-zinc-400 block">/ 30 days (No charge now)</span>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={submitting}
                    className="w-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black py-6 rounded-2xl text-base shadow-[0_0_20px_rgba(245,158,11,0.3)] transition"
                  >
                    {submitting ? (
                      <div className="flex items-center gap-2">
                        <div className="h-4 w-4 border-2 border-zinc-950 border-t-transparent rounded-full animate-spin" />
                        <span>{submitStage || "Submitting Gold Tick Application..."}</span>
                      </div>
                    ) : (
                      <span>Submit Gold Tick Application for Admin Review</span>
                    )}
                  </Button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
