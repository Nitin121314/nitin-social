"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Shield,
  Lock,
  Upload,
  AlertCircle,
  Clock,
  ExternalLink,
  ChevronLeft,
  FileCheck,
  CreditCard,
  Sparkles,
  Info,
  Check,
  FileText,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

interface StatusResponse {
  followerCount: number;
  meetsFollowerThreshold: boolean;
  isVerified: boolean;
  canApply: boolean;
  latestApplication: {
    id: string;
    applicantType: string;
    category: string;
    followerCountAtSubmit: number;
    fullName: string;
    websiteUrl: string | null;
    status: string;
    rejectionReason: string | null;
    createdAt: string;
    reviewedAt: string | null;
    documents: Array<{
      id: string;
      documentType: string;
      originalName: string;
      fileSizeBytes: number;
      createdAt: string;
    }>;
    payments: Array<{
      id: string;
      razorpayOrderId: string;
      amountPaise: number;
      currency: string;
      status: string;
      paidAt: string | null;
    }>;
  } | null;
  subscription: {
    id: string;
    status: string;
    currentPeriodStart: string;
    currentPeriodEnd: string;
    daysRemaining: number;
  } | null;
}

const CATEGORIES = [
  { value: "CREATOR", label: "Digital Creator / Influencer" },
  { value: "ARTIST", label: "Visual Artist / Designer" },
  { value: "MUSICIAN", label: "Musician / Singer / Producer" },
  { value: "ATHLETE", label: "Athlete / Sports Professional" },
  { value: "EDUCATOR", label: "Educator / Scholar / Researcher" },
  { value: "JOURNALIST", label: "Journalist / News Reporter" },
  { value: "GAMING", label: "Gaming / Esports Athlete" },
  { value: "PUBLIC_FIGURE", label: "Public Figure / Government" },
  { value: "ENTERTAINMENT", label: "Actor / Filmmaker / Performer" },
  { value: "OTHER_NOTABLE", label: "Other Notable Individual" },
];

const DOCUMENT_TYPES = [
  { value: "AADHAAR", label: "Aadhaar Card" },
  { value: "PAN", label: "PAN Card" },
  { value: "PASSPORT", label: "Passport" },
  { value: "VOTER_ID", label: "Voter ID Card" },
  { value: "DRIVING_LICENSE", label: "Driving License" },
];

declare global {
  interface Window {
    Razorpay?: any;
  }
}

export default function VerificationPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [statusData, setStatusData] = useState<StatusResponse | null>(null);

  // Form state
  const [fullName, setFullName] = useState("");
  const [category, setCategory] = useState("CREATOR");
  const [documentType, setDocumentType] = useState("AADHAAR");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [instagramUrl, setInstagramUrl] = useState("");
  const [twitterUrl, setTwitterUrl] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [publicPresenceNotes, setPublicPresenceNotes] = useState("");
  const [justificationReason, setJustificationReason] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const fetchStatus = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/verification/status");
      const json = await res.json();
      if (json.success) {
        setStatusData(json.data);
      } else {
        toast.error(json.error || "Failed to load verification status");
      }
    } catch {
      toast.error("Network error fetching verification status");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 3 * 1024 * 1024) {
      toast.error("File size exceeds 3MB limit. Please upload a smaller file.");
      return;
    }

    const validTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    if (!validTypes.includes(file.type)) {
      toast.error("Invalid file type. Only JPEG, PNG, WebP or PDF are accepted.");
      return;
    }

    setSelectedFile(file);
    toast.success(`Selected: ${file.name}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusData) return;

    if (!fullName.trim()) {
      toast.error("Please enter your full legal name.");
      return;
    }

    if (!selectedFile) {
      toast.error("Please upload a government ID document.");
      return;
    }

    // Follower eligibility validation
    if (!statusData.meetsFollowerThreshold) {
      if (!justificationReason.trim() || justificationReason.trim().length < 20) {
        toast.error("Public-figure justification (min 20 characters) is required for accounts under 20k followers.");
        return;
      }
      if (!publicPresenceNotes.trim() || publicPresenceNotes.trim().length < 10) {
        toast.error("Please provide links to your public presence, press coverage, or notable achievements.");
        return;
      }
    }

    try {
      setSubmitting(true);
      const formData = new FormData();
      formData.append("fullName", fullName.trim());
      formData.append("category", category);
      formData.append("documentType", documentType);
      if (websiteUrl.trim()) formData.append("websiteUrl", websiteUrl.trim());
      formData.append("documentFile", selectedFile);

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
      if (justificationReason.trim()) {
        formData.append("justificationReason", justificationReason.trim());
      }

      // Step 1: Submit application and encrypted document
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

      // Step 2: Create Razorpay Order for ₹299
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

      // Step 3: Handle Razorpay Checkout
      const isScriptLoaded = await loadRazorpayScript();

      // If Razorpay script loaded and key is valid test key
      if (isScriptLoaded && window.Razorpay && !keyId.includes("placeholder")) {
        const options = {
          key: keyId,
          amount,
          currency,
          name: "Nitin Social",
          description: "Blue Tick Verification Subscription (₹299/mo)",
          order_id: orderId,
          handler: async function (response: any) {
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
          prefill: {
            name: fullName,
          },
          theme: {
            color: "#3b82f6",
          },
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
        // Fallback for development sandbox test drive when running without live Razorpay keys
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
  const isUnderReview = statusData?.latestApplication?.status === "UNDER_REVIEW";
  const isRejected = statusData?.latestApplication?.status === "REJECTED";
  const subscription = statusData?.subscription;

  return (
    <div className="min-h-screen bg-black text-white pb-20">
      {/* Top Navigation */}
      <div className="sticky top-0 z-30 border-b border-zinc-800/80 bg-black/80 backdrop-blur-md px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push("/settings")}
            className="p-1.5 rounded-full hover:bg-zinc-800 text-zinc-400 hover:text-white transition"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-blue-500 fill-blue-500/20" />
            <h1 className="text-base font-bold text-white">Blue Tick Verification</h1>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 pt-6 space-y-6">
        {/* Header Hero Banner */}
        <div className="relative overflow-hidden rounded-3xl border border-blue-500/20 bg-gradient-to-br from-blue-950/40 via-zinc-900 to-black p-6 shadow-2xl">
          <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
            <CheckCircle2 className="h-44 w-44 text-blue-400" />
          </div>
          <div className="relative z-10 space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5" />
              Verified Identity & Authenticity
            </div>
            <h2 className="text-2xl font-black tracking-tight text-white">
              Get Verified on Nitin Social
            </h2>
            <p className="text-sm text-zinc-300 leading-relaxed max-w-lg">
              Establish your authentic presence, protect your identity from impersonators, and showcase your recognized status with the official Blue Tick badge.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-4 text-xs text-zinc-400">
              <div className="flex items-center gap-1.5">
                <Shield className="h-4 w-4 text-blue-400" />
                <span>₹299 / month</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Lock className="h-4 w-4 text-emerald-400" />
                <span>AES-256 Encrypted Private IDs</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="h-4 w-4 text-blue-400" />
                <span>Manual Admin Review</span>
              </div>
            </div>
          </div>
        </div>

        {/* State 1: Already Verified */}
        {isVerified && (
          <div className="rounded-3xl border border-emerald-500/30 bg-emerald-950/20 p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  Account Verified Active
                  <CheckCircle2 className="h-5 w-5 text-blue-500 fill-blue-500" />
                </h3>
                <p className="text-xs text-emerald-400/80">
                  Your profile carries the official Blue Tick badge across Nitin Social.
                </p>
              </div>
            </div>

            {subscription && (
              <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
                <div className="p-3 rounded-2xl bg-black/40 border border-zinc-800">
                  <span className="text-zinc-500 block">Subscription Status</span>
                  <span className="text-emerald-400 font-semibold uppercase">{subscription.status}</span>
                </div>
                <div className="p-3 rounded-2xl bg-black/40 border border-zinc-800">
                  <span className="text-zinc-500 block">Days Remaining</span>
                  <span className="text-white font-semibold">{subscription.daysRemaining} days left</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* State 2: Under Review */}
        {!isVerified && isUnderReview && (
          <div className="rounded-3xl border border-blue-500/30 bg-blue-950/20 p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-400">
                <Clock className="h-6 w-6 animate-pulse" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Application Under Review</h3>
                <p className="text-xs text-blue-300">
                  Your ₹299 verification fee was verified. Administrators are reviewing your submitted documents.
                </p>
              </div>
            </div>

            {/* Application Timeline */}
            <div className="space-y-3 pt-2 border-t border-zinc-800/80 text-xs">
              <div className="flex items-center gap-3 text-emerald-400">
                <Check className="h-4 w-4" />
                <span>Application & encrypted documents submitted</span>
              </div>
              <div className="flex items-center gap-3 text-emerald-400">
                <Check className="h-4 w-4" />
                <span>₹299 Verification fee verified (Test Mode)</span>
              </div>
              <div className="flex items-center gap-3 text-blue-400 font-semibold">
                <Clock className="h-4 w-4 animate-spin" />
                <span>Manual administrator identity review in progress</span>
              </div>
              <div className="flex items-center gap-3 text-zinc-500">
                <CheckCircle2 className="h-4 w-4" />
                <span>Blue Tick badge activation (Upon approval)</span>
              </div>
            </div>

            <p className="text-xs text-zinc-400 bg-black/40 p-3 rounded-xl border border-zinc-800">
              Note: Reviews are typically completed within 24-48 hours. You will receive an in-app notification when an admin makes a decision.
            </p>
          </div>
        )}

        {/* State 3: Rejected Banner */}
        {!isVerified && isRejected && (
          <div className="rounded-3xl border border-red-500/30 bg-red-950/20 p-6 space-y-3">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle className="h-6 w-6" />
              <h3 className="text-base font-bold text-white">Previous Application Not Approved</h3>
            </div>
            <p className="text-xs text-red-200">
              Reason provided by administrator:{" "}
              <span className="font-semibold text-white">
                "{statusData?.latestApplication?.rejectionReason || "Verification criteria not met."}"
              </span>
            </p>
            <p className="text-xs text-zinc-400">
              You can re-apply below with updated government documentation and verifiable public presence links.
            </p>
          </div>
        )}

        {/* Application Form */}
        {!isVerified && !isUnderReview && (
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Server-Side Follower Eligibility Box */}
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
                    You have 20,000+ genuine followers, qualifying you for standard identity review.
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs">
                  <Info className="h-4 w-4 mt-0.5 shrink-0" />
                  <div>
                    <span className="font-bold block">Notable Public-Figure Route</span>
                    You have fewer than 20,000 followers. You may apply for manual review by providing your public-figure justification and verifiable media/press links.
                  </div>
                </div>
              )}
            </div>

            {/* Section 1: Legal Identity & Category */}
            <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-400" />
                1. Identity & Categorization
              </h3>

              <div className="space-y-1.5">
                <Label className="text-xs text-zinc-400">Full Legal Name (as on Government ID) *</Label>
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
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 text-white rounded-xl text-sm p-2.5 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                  <span className="text-[11px] text-zinc-500 block">
                    (Business accounts will be verified under Red Tick later)
                  </span>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs text-zinc-400">Government ID Type *</Label>
                  <select
                    value={documentType}
                    onChange={(e) => setDocumentType(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 text-white rounded-xl text-sm p-2.5 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    {DOCUMENT_TYPES.map((doc) => (
                      <option key={doc.value} value={doc.value}>
                        {doc.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Private Document Upload */}
              <div className="space-y-2 pt-2">
                <Label className="text-xs text-zinc-400">Upload Government ID Document (Max 3MB) *</Label>
                <div className="border-2 border-dashed border-zinc-700 hover:border-blue-500/50 rounded-2xl p-4 text-center cursor-pointer transition bg-zinc-950/40 relative">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={handleFileChange}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  />
                  <div className="flex flex-col items-center gap-2">
                    <Upload className="h-6 w-6 text-blue-400" />
                    {selectedFile ? (
                      <div className="flex items-center gap-2 text-xs text-emerald-400 font-semibold">
                        <FileCheck className="h-4 w-4" />
                        <span>{selectedFile.name} ({(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)</span>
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

                {/* Privacy Guarantee */}
                <div className="flex items-start gap-2 p-2.5 rounded-xl bg-blue-950/30 border border-blue-500/20 text-[11px] text-blue-300">
                  <Lock className="h-3.5 w-3.5 mt-0.5 shrink-0 text-blue-400" />
                  <span>
                    <strong>Strict Privacy Guarantee:</strong> Your ID is encrypted using AES-256-GCM and stored privately. It is never public and can only be accessed by authorized admins for KYC verification.
                  </span>
                </div>
              </div>
            </div>

            {/* Section 2: Online Presence & Public Links */}
            <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <ExternalLink className="h-4 w-4 text-purple-400" />
                2. Public Presence & Verifiable Links
              </h3>

              <div className="space-y-1.5">
                <Label className="text-xs text-zinc-400">Official Website / Portfolio URL (Optional)</Label>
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
                  Press Coverage, Media Articles & Public Presence {!statusData?.meetsFollowerThreshold && "*"}
                </Label>
                <textarea
                  rows={3}
                  placeholder="Paste links to news publications, Wikipedia, media interviews, awards, or public records..."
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
                    value={justificationReason}
                    onChange={(e) => setJustificationReason(e.target.value)}
                    className="w-full bg-zinc-800 border border-amber-500/40 text-white rounded-xl text-sm p-3 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
              )}
            </div>

            {/* Section 3: Pricing & Terms */}
            <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-white">Monthly Verification Fee</h4>
                  <p className="text-xs text-zinc-400">Fixed rate • 30-day review & verification period</p>
                </div>
                <div className="text-right">
                  <span className="text-2xl font-black text-white">₹299</span>
                  <span className="text-xs text-zinc-400 block">/ month</span>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-zinc-950/60 border border-zinc-800/80 text-[11px] text-zinc-400 space-y-1.5">
                <div className="flex items-center gap-1.5 text-zinc-300 font-semibold">
                  <AlertCircle className="h-3.5 w-3.5 text-blue-400" />
                  <span>Important Verification Rules:</span>
                </div>
                <p>• The ₹299 fee covers the verification and identity authenticity review.</p>
                <p>• Payment does <strong>NOT</strong> automatically grant the Blue Tick.</p>
                <p>• Blue Tick is activated only after manual admin approval of your identity documents.</p>
                <p>• Verification is valid for 30 days and renewed manually without surprise auto-debits.</p>
              </div>

              <Button
                type="submit"
                disabled={submitting}
                className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-6 rounded-2xl text-base shadow-[0_0_20px_rgba(59,130,246,0.4)] transition"
              >
                {submitting ? (
                  <div className="flex items-center gap-2">
                    <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Processing Application & Secure Payment...</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <CreditCard className="h-5 w-5" />
                    <span>Submit Application & Pay ₹299</span>
                  </div>
                )}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
