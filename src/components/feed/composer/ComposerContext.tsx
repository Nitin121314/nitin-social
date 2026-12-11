"use client";

import React, { createContext, useCallback, useContext, useState } from "react";

export type MediaType = "IMAGE" | "VIDEO";
export type PostType = "PHOTO" | "VIDEO" | "REEL" | "TEXT" | null;

export interface TextElement {
  id: string;
  text: string;
  font: string;
  color: string;
  x: number;
  y: number;
  size: number;
}

export interface OverlayElement {
  id: string;
  url: string; // Blob URL
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MediaEditState {
  filter: string;
  adjustments: {
    brightness: number;
    contrast: number;
    saturation: number;
    vignette: number; warmth?: number; fade?: number;
  };
  ratio: "original" | "square" | "landscape";
  textElements: TextElement[];
  overlays: OverlayElement[];
}

export interface MediaItem {
  id: string; // local uuid
  originalFile: File;
  originalUrl: string; // blob URL
  type: MediaType;
  editState: MediaEditState;
}

interface ComposerContextValue {
  step: "SELECT_TYPE" | "SELECT_MEDIA" | "EDIT" | "DETAILS" | "UPLOADING";
  setStep: (step: "SELECT_TYPE" | "SELECT_MEDIA" | "EDIT" | "DETAILS" | "UPLOADING") => void;
  postType: PostType;
  setPostType: (type: PostType) => void;
  
  mediaItems: MediaItem[];
  setMediaItems: React.Dispatch<React.SetStateAction<MediaItem[]>>;
  currentMediaIndex: number;
  setCurrentMediaIndex: (idx: number) => void;
  
  caption: string;
  setCaption: (caption: string) => void;
  location: string;
  setLocation: (location: string) => void;
  
  audio: { id: string, title: string, duration: number } | null;
  setAudio: (audio: any) => void;
  
  poll: { question: string, options: string[], expiresInDays: number } | null;
  setPoll: (poll: any) => void;
  
  collaborators: { userId: string, username: string, x?: number, y?: number }[];
  setCollaborators: React.Dispatch<React.SetStateAction<any[]>>;
  
  settings: { disableComments: boolean; hideLikeCount: boolean };
  setSettings: React.Dispatch<React.SetStateAction<{ disableComments: boolean; hideLikeCount: boolean }>>;

  resetComposer: () => void;
}

const ComposerContext = createContext<ComposerContextValue | null>(null);

export const useComposer = () => {
  const ctx = useContext(ComposerContext);
  if (!ctx) throw new Error("useComposer must be used within ComposerProvider");
  return ctx;
};

export const ComposerProvider = ({ children }: { children: React.ReactNode }) => {
  const [step, setStep] = useState<ComposerContextValue["step"]>("SELECT_TYPE");
  const [postType, setPostType] = useState<PostType>(null);
  
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [currentMediaIndex, setCurrentMediaIndex] = useState(0);
  
  const [caption, setCaption] = useState("");
  const [location, setLocation] = useState("");
  
  const [audio, setAudio] = useState(null);
  const [poll, setPoll] = useState(null);
  const [collaborators, setCollaborators] = useState<any[]>([]);
  
  const [settings, setSettings] = useState({ disableComments: false, hideLikeCount: false });

  const resetComposer = useCallback(() => {
    setStep("SELECT_TYPE");
    setPostType(null);
    setMediaItems([]);
    setCurrentMediaIndex(0);
    setCaption("");
    setLocation("");
    setAudio(null);
    setPoll(null);
    setCollaborators([]);
    setSettings({ disableComments: false, hideLikeCount: false });
  }, []);

  return (
    <ComposerContext.Provider
      value={{
        step, setStep,
        postType, setPostType,
        mediaItems, setMediaItems,
        currentMediaIndex, setCurrentMediaIndex,
        caption, setCaption,
        location, setLocation,
        audio, setAudio,
        poll, setPoll,
        collaborators, setCollaborators,
        settings, setSettings,
        resetComposer
      }}
    >
      {children}
    </ComposerContext.Provider>
  );
};

