"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { ComposerProvider, useComposer } from "./ComposerContext";
import { CreatePostFlow } from "./CreatePostFlow";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ArrowLeft, PlusSquare } from "lucide-react";

function CreatePostPageContent() {
  const router = useRouter();
  const { mediaItems, caption, resetComposer, step } = useComposer();
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);

  const hasUnsavedChanges = mediaItems.length > 0 || caption.trim().length > 0;

  // Protect against accidental browser tab close / refresh
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // Protect against accidental browser back button when unsaved changes exist
  useEffect(() => {
    // Push dummy state to capture popstate
    window.history.pushState({ page: "create" }, "", window.location.href);

    const handlePopState = () => {
      if (hasUnsavedChanges) {
        window.history.pushState({ page: "create" }, "", window.location.href);
        setShowDiscardDialog(true);
      } else {
        resetComposer();
        router.push("/feed");
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [hasUnsavedChanges, resetComposer, router]);

  // Handle visible Back button / Cancel attempt
  const handleBackAttempt = useCallback(() => {
    if (hasUnsavedChanges) {
      setShowDiscardDialog(true);
    } else {
      resetComposer();
      router.push("/feed");
    }
  }, [hasUnsavedChanges, resetComposer, router]);

  const confirmDiscard = () => {
    setShowDiscardDialog(false);
    resetComposer();
    router.push("/feed");
  };

  const getStepTitle = () => {
    switch (step) {
      case "SELECT_TYPE":
        return "Create new post";
      case "SELECT_MEDIA":
        return "Select media";
      case "EDIT":
        return "Edit media";
      case "DETAILS":
      case "UPLOADING":
        return "New post details";
      default:
        return "Create post";
    }
  };

  return (
    <div className="w-full min-h-[calc(100dvh-4rem)] flex flex-col py-4 px-3 sm:px-6 max-w-5xl mx-auto">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between h-14 border-b border-white/10 mb-6 pb-2 shrink-0">
        <Button
          variant="ghost"
          size="sm"
          onClick={handleBackAttempt}
          className="flex items-center gap-2 text-zinc-300 hover:text-white hover:bg-white/10 rounded-xl px-3 transition-colors"
          aria-label="Back to feed"
        >
          <ArrowLeft className="h-5 w-5" />
          <span className="font-medium text-sm hidden sm:inline">Back</span>
        </Button>

        <div className="flex items-center gap-2">
          <PlusSquare className="h-5 w-5 text-white/70 hidden sm:block" />
          <h1 className="text-base sm:text-lg font-bold text-white tracking-tight">
            {getStepTitle()}
          </h1>
        </div>

        {/* Right side balance */}
        <div className="w-16 flex justify-end">
          {hasUnsavedChanges && (
            <button
              type="button"
              onClick={() => setShowDiscardDialog(true)}
              className="text-xs text-red-400 hover:text-red-300 transition-colors font-medium cursor-pointer"
            >
              Discard
            </button>
          )}
        </div>
      </div>

      {/* Main Composer Workspace */}
      <div className="flex-1 flex flex-col items-center justify-center w-full">
        <CreatePostFlow
          isPage
          onRequestClose={handleBackAttempt}
          onComplete={() => {
            router.push("/feed");
            router.refresh();
          }}
        />
      </div>

      {/* Discard Confirmation Dialog */}
      <Dialog open={showDiscardDialog} onOpenChange={setShowDiscardDialog}>
        <DialogContent
          showCloseButton={false}
          className="max-w-sm bg-zinc-950 border border-white/15 text-white rounded-2xl p-6 shadow-2xl"
        >
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-white text-center">
              Discard post?
            </DialogTitle>
            <DialogDescription className="text-zinc-400 text-sm text-center mt-1">
              Your changes will be lost.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-col sm:flex-row gap-2 mt-6">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setShowDiscardDialog(false)}
              className="w-full sm:w-auto text-zinc-300 hover:text-white hover:bg-white/10 rounded-xl"
            >
              Keep editing
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={confirmDiscard}
              className="w-full sm:w-auto bg-red-600 hover:bg-red-700 text-white font-medium rounded-xl"
            >
              Discard
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function CreatePostPageClient() {
  return (
    <ComposerProvider>
      <CreatePostPageContent />
    </ComposerProvider>
  );
}
