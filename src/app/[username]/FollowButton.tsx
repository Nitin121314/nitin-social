"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export type FollowButtonStatus = "NONE" | "PENDING" | "ACCEPTED";

interface FollowButtonProps {
  targetUserId: string;
  initialStatus?: FollowButtonStatus;
  initialIsFollowing?: boolean;
}

export default function FollowButton({
  targetUserId,
  initialStatus,
  initialIsFollowing = false,
}: FollowButtonProps) {
  const derivedInitialStatus: FollowButtonStatus =
    initialStatus ?? (initialIsFollowing ? "ACCEPTED" : "NONE");

  const [prevPropStatus, setPrevPropStatus] = useState<FollowButtonStatus>(derivedInitialStatus);
  const [followStatus, setFollowStatus] = useState<FollowButtonStatus>(derivedInitialStatus);
  const [loading, setLoading] = useState(false);

  if (derivedInitialStatus !== prevPropStatus) {
    setPrevPropStatus(derivedInitialStatus);
    setFollowStatus(derivedInitialStatus);
  }

  const handleFollowToggle = async () => {
    if (loading) return;
    setLoading(true);
    const previousStatus = followStatus;

    if (previousStatus === "NONE") {
      try {
        const res = await fetch(`/api/users/${targetUserId}/follow`, {
          method: "POST",
        });

        if (!res.ok) {
          setFollowStatus(previousStatus);
          return;
        }

        const data = (await res.json().catch(() => null)) as { status?: string } | null;
        if (data?.status === "PENDING") {
          setFollowStatus("PENDING");
        } else if (data?.status === "ACCEPTED") {
          setFollowStatus("ACCEPTED");
        } else {
          setFollowStatus("ACCEPTED");
        }
      } catch {
        setFollowStatus(previousStatus);
      } finally {
        setLoading(false);
      }
      return;
    }

    // PENDING (cancel request) or ACCEPTED (unfollow)
    setFollowStatus("NONE");
    try {
      const res = await fetch(`/api/users/${targetUserId}/follow`, {
        method: "DELETE",
      });

      if (!res.ok) {
        setFollowStatus(previousStatus);
      }
    } catch {
      setFollowStatus(previousStatus);
    } finally {
      setLoading(false);
    }
  };

  const label =
    followStatus === "ACCEPTED"
      ? "Following"
      : followStatus === "PENDING"
        ? "Requested"
        : "Follow";

  return (
    <Button
      variant={followStatus === "NONE" ? "default" : "secondary"}
      className="h-8 font-semibold min-w-24 px-3"
      onClick={handleFollowToggle}
      disabled={loading}
    >
      {label}
    </Button>
  );
}
