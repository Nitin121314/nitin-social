"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

interface FollowButtonProps {
  targetUserId: string;
  initialIsFollowing: boolean;
}

export default function FollowButton({ targetUserId, initialIsFollowing }: FollowButtonProps) {
  const [isFollowing, setIsFollowing] = useState(initialIsFollowing);
  const [loading, setLoading] = useState(false);

  const handleFollowToggle = async () => {
    setLoading(true);
    // Optimistic update
    setIsFollowing(!isFollowing);

    try {
      const res = await fetch(`/api/users/${targetUserId}/follow`, {
        method: isFollowing ? "DELETE" : "POST",
      });

      if (!res.ok) {
        // Revert on error
        setIsFollowing(isFollowing);
      }
    } catch {
      setIsFollowing(isFollowing);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button 
      variant={isFollowing ? "secondary" : "default"} 
      className="h-8 font-semibold w-24"
      onClick={handleFollowToggle}
      disabled={loading}
    >
      {isFollowing ? "Following" : "Follow"}
    </Button>
  );
}
