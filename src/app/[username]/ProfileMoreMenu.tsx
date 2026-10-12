"use client";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { MoreHorizontal, AlertCircle, Ban, BellOff, Lock } from "lucide-react";
import { useState } from "react";

import { ReportDialog } from "@/components/modals/ReportDialog";

interface ProfileMoreMenuProps {
  targetUserId: string;
}

export default function ProfileMoreMenu({ targetUserId }: ProfileMoreMenuProps) {
  const [loading, setLoading] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const handleAction = async (action: 'block' | 'mute' | 'restrict') => {
    setLoading(true);
    try {
      await fetch(`/api/users/${targetUserId}/${action}`, { method: "POST" });
      alert(`User ${action}ed successfully.`); // In reality, use a Toast
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger >
          <Button variant="ghost" size="icon" className="h-8 w-8" disabled={loading}>
            <MoreHorizontal className="h-5 w-5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onClick={() => handleAction('restrict')} className="text-zinc-700 cursor-pointer">
            <Lock className="mr-2 h-4 w-4" />
            <span>Restrict</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => handleAction('mute')} className="text-zinc-700 cursor-pointer">
            <BellOff className="mr-2 h-4 w-4" />
            <span>Mute</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => handleAction('block')} className="text-red-600 cursor-pointer focus:text-red-600">
            <Ban className="mr-2 h-4 w-4" />
            <span>Block</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setReportOpen(true)} className="text-red-600 cursor-pointer focus:text-red-600">
            <AlertCircle className="mr-2 h-4 w-4" />
            <span>Report</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ReportDialog 
        open={reportOpen} 
        onOpenChange={setReportOpen} 
        entityType="USER" 
        entityId={targetUserId}
        reportedId={targetUserId}
      />
    </>
  );
}
