"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { submitReportAction } from "@/app/actions/moderation";
import { Loader2 } from "lucide-react";

interface ReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entityType: "USER" | "POST" | "REEL" | "COMMENT" | "MESSAGE";
  entityId: string;
  reportedId?: string; // e.g. the user who created the post
}

const REPORT_REASONS = [
  "Spam",
  "Harassment",
  "Hate or abusive behavior",
  "Nudity/sexual content",
  "Violence",
  "Scam/fraud",
  "Impersonation",
  "Other"
];

export function ReportDialog({ open, onOpenChange, entityType, entityId, reportedId }: ReportDialogProps) {
  const [reason, setReason] = useState<string>(REPORT_REASONS[0]);
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async () => {
    setLoading(true);
    try {
      await submitReportAction({
        entityType,
        entityId,
        reportedId,
        reason,
        description: description.trim() || undefined
      });
      setSubmitted(true);
    } catch (error: any) {
      alert(error.message || "Failed to submit report");
    } finally {
      setLoading(false);
    }
  };

  const resetAndClose = () => {
    onOpenChange(false);
    setTimeout(() => {
      setSubmitted(false);
      setReason(REPORT_REASONS[0]);
      setDescription("");
    }, 200);
  };

  return (
    <Dialog open={open} onOpenChange={resetAndClose}>
      <DialogContent className="sm:max-w-[425px] bg-zinc-950 border border-white/10 text-white shadow-3d rounded-2xl">
        {submitted ? (
          <div className="py-8 flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-16 h-16 bg-blue-500/20 text-blue-500 rounded-full flex items-center justify-center mb-2">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
            </div>
            <DialogTitle className="text-xl font-bold">Report Submitted</DialogTitle>
            <DialogDescription className="text-white/60">
              Thank you for letting us know. Your report helps keep the community safe. We will review it shortly.
            </DialogDescription>
            <Button onClick={resetAndClose} className="mt-4 bg-white text-black hover:bg-zinc-200 w-full rounded-xl font-bold">
              Close
            </Button>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Report {entityType.charAt(0) + entityType.slice(1).toLowerCase()}</DialogTitle>
              <DialogDescription className="text-white/50">
                Why are you reporting this? Your report is anonymous.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 py-4">
              <div className="gap-3 flex flex-col">
                {REPORT_REASONS.map((r) => (
                  <div key={r} className="flex items-center space-x-2 p-2 rounded-lg hover:bg-white/5 transition-colors cursor-pointer" onClick={() => setReason(r)}>
                    <input type="radio" checked={reason === r} onChange={() => setReason(r)} id={`reason-${r}`} className="border-white/50 bg-transparent text-blue-500 w-4 h-4" />
                    <Label htmlFor={`reason-${r}`} className="cursor-pointer font-medium leading-none text-white">
                      {r}
                    </Label>
                  </div>
                ))}
              </div>

              {reason === "Other" && (
                <div className="mt-2">
                  <Label htmlFor="desc" className="text-white/70 text-xs mb-2 block">Optional Description</Label>
                  <Textarea
                    id="desc"
                    placeholder="Provide additional details..."
                    className="bg-black/50 border border-white/10 text-white rounded-xl placeholder:text-white/30 resize-none"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
              )}
            </div>

            <DialogFooter>
              <Button variant="ghost" onClick={resetAndClose} disabled={loading} className="text-white/70 hover:text-white hover:bg-white/10 rounded-xl">
                Cancel
              </Button>
              <Button onClick={handleSubmit} disabled={loading} className="bg-red-600 text-white hover:bg-red-700 rounded-xl font-bold border-none">
                {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                Submit Report
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
