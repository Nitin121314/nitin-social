"use client";

import { useState } from "react";
import { dismissReportAction, resolveReportAction, deleteReportedContentAction, banUserAction } from "@/app/actions/admin";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

export function AdminReportActions({ report }: { report: any }) {
  const [loading, setLoading] = useState(false);

  const handleDismiss = async () => {
    setLoading(true);
    try {
      await dismissReportAction(report.id);
      toast.success("Report dismissed");
    } catch (e: any) {
      toast.error(e.message || "Error");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteContent = async () => {
    if (!confirm("Delete this reported content permanently?")) return;
    setLoading(true);
    try {
      await deleteReportedContentAction(report.id, report.entityType, report.entityId);
      toast.success("Content deleted & report resolved");
    } catch (e: any) {
      toast.error(e.message || "Error");
    } finally {
      setLoading(false);
    }
  };

  const handleBanUser = async () => {
    if (!report.reportedId) {
      toast.error("No user associated with this report.");
      return;
    }
    if (!confirm("Ban this user permanently?")) return;
    
    setLoading(true);
    try {
      await banUserAction(report.reportedId);
      await resolveReportAction(report.id);
      toast.success("User banned & report resolved");
    } catch (e: any) {
      toast.error(e.message || "Error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex gap-2">
      <Button 
        onClick={handleBanUser} 
        disabled={loading || !report.reportedId}
        size="sm"
        className="bg-red-500 hover:bg-red-600 text-white shadow-sm"
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Ban User"}
      </Button>
      
      {report.entityType !== "USER" && (
        <Button 
          onClick={handleDeleteContent} 
          disabled={loading}
          size="sm"
          className="bg-orange-500 hover:bg-orange-600 text-white shadow-sm"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Delete Content"}
        </Button>
      )}

      <Button 
        onClick={handleDismiss} 
        disabled={loading}
        size="sm"
        variant="outline"
        className="bg-transparent border-white/10 hover:bg-white/10 text-white"
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Dismiss"}
      </Button>
    </div>
  );
}
