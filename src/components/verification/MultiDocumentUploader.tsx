"use client";

import React, { useState } from "react";
import {
  ALLOWED_VERIFICATION_MIME_TYPES,
  MAX_VERIFICATION_DOCUMENT_BYTES,
  VERIFICATION_DOCUMENT_LABELS,
  getAllowedDocumentTypesForCategory,
  getCategoryRule,
  validateCategoryDocuments,
  type VerificationDocumentType,
} from "@/lib/verification-tiers";
import {
  CheckCircle2,
  FileCheck,
  Info,
  Loader2,
  Lock,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export interface QueuedVerificationDoc {
  localId: string;
  documentType: VerificationDocumentType;
  file: File;
  status: "queued" | "uploading" | "uploaded" | "error";
  uploadedDocId?: string;
  error?: string;
}

export interface ServerVerificationDoc {
  id: string;
  documentType: string;
  originalName: string;
  mimeType?: string;
  fileSizeBytes: number;
  createdAt: string;
}

interface MultiDocumentUploaderProps {
  tier: "RED" | "GOLD";
  category: string;
  queuedDocs: QueuedVerificationDoc[];
  serverDocs: ServerVerificationDoc[];
  canRemoveServerDocs: boolean;
  disabled?: boolean;
  onQueueFile: (docType: VerificationDocumentType, file: File) => void;
  onRemoveQueued: (localId: string) => void;
  onDeleteServerDoc: (documentId: string) => Promise<void> | void;
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function MultiDocumentUploader({
  tier,
  category,
  queuedDocs,
  serverDocs,
  canRemoveServerDocs,
  disabled = false,
  onQueueFile,
  onRemoveQueued,
  onDeleteServerDoc,
}: MultiDocumentUploaderProps) {
  const rule = getCategoryRule(tier, category);
  const allowedDocTypes = getAllowedDocumentTypesForCategory(tier, category);
  const [selectedDocType, setSelectedDocType] = useState<VerificationDocumentType>(
    allowedDocTypes[0] || (tier === "RED" ? "SHOP_ACT_REGISTRATION" : "GOVT_GAZETTE_APPOINTMENT")
  );
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const effectiveDocType: VerificationDocumentType =
    allowedDocTypes.includes(selectedDocType)
      ? selectedDocType
      : allowedDocTypes[0] || (tier === "RED" ? "SHOP_ACT_REGISTRATION" : "GOVT_GAZETTE_APPOINTMENT");

  // Only count queued docs that have not already finished transferring into serverDocs, or all unique active items
  const activeQueuedDocs = queuedDocs.filter((q) => !q.uploadedDocId);
  const totalDocCount = serverDocs.length + activeQueuedDocs.length;
  const maxDocs = rule?.maxDocuments ?? (tier === "RED" ? 3 : 5);
  const minDocs = rule?.minDocuments ?? (tier === "RED" ? 1 : 2);
  const atLimit = totalDocCount >= maxDocs;

  const combinedTypes = [
    ...serverDocs.map((d) => d.documentType),
    ...activeQueuedDocs.map((d) => d.documentType),
  ];
  const readiness = validateCategoryDocuments(tier, category, combinedTypes);

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (atLimit) {
      toast.error(`Maximum ${maxDocs} documents allowed for ${tier === "RED" ? "Red Tick" : "Gold Tick"}.`);
      return;
    }

    if (file.size > MAX_VERIFICATION_DOCUMENT_BYTES) {
      toast.error(`"${file.name}" exceeds the 3 MB per-file limit.`);
      return;
    }

    const mime = file.type.split(";")[0].trim().toLowerCase();
    if (!(ALLOWED_VERIFICATION_MIME_TYPES as readonly string[]).includes(mime)) {
      toast.error("Unsupported file format. Upload JPEG, PNG, WebP, or PDF only.");
      return;
    }

    onQueueFile(effectiveDocType, file);
  };

  const handleRemoveServer = async (documentId: string) => {
    setDeletingId(documentId);
    try {
      await onDeleteServerDoc(documentId);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold text-white">
            Supporting Verification Documents ({minDocs}–{maxDocs} required)
          </h4>
          <p className="text-[11px] text-zinc-400">
            JPEG, PNG, WebP, or PDF • Max 3 MB per document • Uploaded sequentially &amp; encrypted
          </p>
        </div>
        <span
          className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${
            readiness.valid
              ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
              : "bg-zinc-800 text-zinc-300 border-zinc-700"
          }`}
        >
          {totalDocCount} / {maxDocs} selected
        </span>
      </div>

      {/* Category-specific requirement summary */}
      {rule && (
        <div
          className={`flex items-start gap-2.5 p-3 rounded-2xl border text-xs ${
            readiness.valid
              ? "bg-emerald-950/30 border-emerald-500/30 text-emerald-300"
              : "bg-amber-950/25 border-amber-500/30 text-amber-200"
          }`}
        >
          <Info className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <span className="font-semibold block">Category Document Requirement</span>
            <p className="opacity-90">{rule.requirementSummary}</p>
            {!readiness.valid && totalDocCount > 0 && readiness.error && (
              <p className="text-amber-300 font-medium pt-0.5">{readiness.error}</p>
            )}
          </div>
        </div>
      )}

      {/* Document Type + File Picker */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
        <div className="space-y-1.5">
          <Label className="text-xs text-zinc-400">Document Type to Add</Label>
          <select
            value={effectiveDocType}
            disabled={disabled || atLimit}
            onChange={(e) => setSelectedDocType(e.target.value as VerificationDocumentType)}
            className="w-full bg-zinc-800 border border-zinc-700 text-white rounded-xl text-xs p-2.5 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50"
          >
            {allowedDocTypes.map((docType) => (
              <option key={docType} value={docType}>
                {VERIFICATION_DOCUMENT_LABELS[docType] || docType}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            className={`flex items-center justify-center gap-2 w-full rounded-xl border-2 border-dashed px-4 py-2.5 text-xs font-semibold transition ${
              disabled || atLimit
                ? "border-zinc-800 bg-zinc-900/40 text-zinc-500 cursor-not-allowed"
                : "border-zinc-700 hover:border-blue-500/60 bg-zinc-950/60 text-zinc-200 cursor-pointer"
            }`}
          >
            <Upload className="h-4 w-4 text-blue-400 shrink-0" />
            <span>{atLimit ? `Limit Reached (${maxDocs} Max)` : "Choose File (Max 3 MB)"}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              disabled={disabled || atLimit}
              onChange={handleFilePick}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      {/* Already Encrypted Draft Documents on Server */}
      {serverDocs.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Uploaded Encrypted Draft Documents
          </p>
          {serverDocs.map((doc) => (
            <div
              key={doc.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-950/20 px-3.5 py-2.5 text-xs"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <div className="font-semibold text-white truncate">
                    {VERIFICATION_DOCUMENT_LABELS[doc.documentType as VerificationDocumentType] ||
                      doc.documentType}
                  </div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    {doc.originalName} • {formatFileSize(doc.fileSizeBytes)} •{" "}
                    <span className="text-emerald-400 font-medium">Encrypted &amp; Saved</span>
                  </div>
                </div>
              </div>

              {canRemoveServerDocs && !disabled && (
                <button
                  type="button"
                  disabled={deletingId === doc.id}
                  onClick={() => handleRemoveServer(doc.id)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-500/10 transition shrink-0 disabled:opacity-50"
                  title="Remove document from draft"
                >
                  {deletingId === doc.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Client-Queued Documents Waiting / Uploading */}
      {activeQueuedDocs.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Documents Ready for Sequential Upload
          </p>
          {activeQueuedDocs.map((item) => (
            <div
              key={item.localId}
              className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-xs ${
                item.status === "error"
                  ? "border-red-500/35 bg-red-950/25"
                  : item.status === "uploading"
                    ? "border-blue-500/35 bg-blue-950/25"
                    : "border-zinc-800 bg-zinc-900/70"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {item.status === "uploading" ? (
                  <Loader2 className="h-4 w-4 text-blue-400 animate-spin shrink-0" />
                ) : item.status === "error" ? (
                  <XCircle className="h-4 w-4 text-red-400 shrink-0" />
                ) : (
                  <FileCheck className="h-4 w-4 text-zinc-300 shrink-0" />
                )}

                <div className="min-w-0">
                  <div className="font-semibold text-white truncate">
                    {VERIFICATION_DOCUMENT_LABELS[item.documentType] || item.documentType}
                  </div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    {item.file.name} • {formatFileSize(item.file.size)} •{" "}
                    {item.status === "uploading" ? (
                      <span className="text-blue-400 font-medium">Encrypting &amp; uploading...</span>
                    ) : item.status === "error" ? (
                      <span className="text-red-400 font-medium">{item.error || "Upload failed"}</span>
                    ) : (
                      <span className="text-zinc-300">Ready to upload</span>
                    )}
                  </div>
                </div>
              </div>

              {!disabled && item.status !== "uploading" && (
                <button
                  type="button"
                  onClick={() => onRemoveQueued(item.localId)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-500/10 transition shrink-0"
                  title="Remove file"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Privacy Guarantee */}
      <div className="flex items-start gap-2 p-2.5 rounded-xl bg-zinc-950/70 border border-zinc-800 text-[11px] text-zinc-400">
        <Lock className="h-3.5 w-3.5 mt-0.5 shrink-0 text-emerald-400" />
        <span>
          <strong>Strict Privacy Guarantee:</strong> Each document is uploaded individually,
          encrypted with AES-256-GCM inside private storage, never published publicly, and viewable
          only by authorized Admin reviewers.
        </span>
      </div>
    </div>
  );
}
