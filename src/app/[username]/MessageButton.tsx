"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { startConversationAction } from "@/app/actions/messages";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

export default function MessageButton({ targetUserId }: { targetUserId: string }) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleMessage = async () => {
    setLoading(true);
    try {
      const convId = await startConversationAction(targetUserId);
      router.push(`/messages/${convId}`);
    } catch (error: any) {
      toast.error(error.message || "Failed to start conversation");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      variant="secondary"
      className="h-9 font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/10 rounded-xl transition-all"
      onClick={handleMessage}
      disabled={loading}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Message"}
    </Button>
  );
}
