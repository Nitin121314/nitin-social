"use client";

import { useEffect, useState, useRef } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Phone, PhoneOff, Mic, MicOff, Video, VideoOff } from "lucide-react";
import { toast } from "sonner";

interface CallUIProps {
  currentUserId: string;
  recipient: any;
  call: any;
  onEndCall: () => void;
}

export default function CallUI({ currentUserId, recipient, call, onEndCall }: CallUIProps) {
  const [status, setStatus] = useState(call.status);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(call.type === "AUDIO");

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  const pc = useRef<RTCPeerConnection | null>(null);
  const localStream = useRef<MediaStream | null>(null);

  // Poll for call status changes
  useEffect(() => {
    let interval: NodeJS.Timeout;
    const checkStatus = async () => {
      try {
        const res = await fetch(`/api/calls`);
        if (res.ok) {
          const data = await res.json();
          if (data.call && data.call.id === call.id) {
            setStatus(data.call.status);
            if (data.call.status === "ENDED" || data.call.status === "REJECTED" || data.call.status === "MISSED") {
              onEndCall();
            }
          }
        }
      } catch (e) {}
    };

    if (status === "RINGING" || status === "ACCEPTED") {
      interval = setInterval(checkStatus, 3000);
    }
    return () => clearInterval(interval);
  }, [call.id, status, onEndCall]);

  const endCall = async () => {
    try {
      await fetch(`/api/calls/${call.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "ENDED" })
      });
      onEndCall();
    } catch (e) {
      toast.error("Failed to end call");
    }
  };

  const acceptCall = async () => {
    try {
      await fetch(`/api/calls/${call.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "ACCEPTED" })
      });
      setStatus("ACCEPTED");
      startWebRTC();
    } catch (e) {
      toast.error("Failed to accept call");
    }
  };

  const startWebRTC = async () => {
    // In a real app, we would configure STUN/TURN servers here and wire up the `CallSignal` polling.
    // Given the constraints of polling-based WebRTC, this is a placeholder for the actual connection logic.
    toast.info("Connecting to peer...");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: call.type === "VIDEO"
      });
      localStream.current = stream;
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;
    } catch (err) {
      console.error(err);
      toast.error("Could not access camera/microphone");
    }
  };

  const isCaller = call.callerId === currentUserId;

  return (
    <div className="fixed inset-0 bg-black/95 z-[100] flex flex-col items-center justify-center p-4">
      
      {/* Video UI (if applicable and accepted) */}
      {status === "ACCEPTED" && call.type === "VIDEO" && (
        <div className="absolute inset-0 w-full h-full">
          <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
          <div className="absolute bottom-32 right-4 w-32 h-48 bg-zinc-900 rounded-xl overflow-hidden border border-white/20 shadow-2xl z-10">
            <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
          </div>
        </div>
      )}

      {/* Audio UI / Ringing UI */}
      {(status === "RINGING" || call.type === "AUDIO") && (
        <div className="flex flex-col items-center justify-center space-y-8 z-10 mb-20">
          <Avatar className="h-32 w-32 border-4 border-white/10 shadow-2xl">
            <AvatarImage src={recipient?.image || ""} />
            <AvatarFallback className="text-4xl">{recipient?.username?.[0]?.toUpperCase()}</AvatarFallback>
          </Avatar>
          <div className="text-center">
            <h2 className="text-3xl font-bold text-white mb-2">{recipient?.name || recipient?.username}</h2>
            <p className="text-white/60 text-lg">
              {status === "RINGING" ? (isCaller ? "Calling..." : "Incoming Call...") : "Connected"}
            </p>
          </div>
        </div>
      )}

      {/* Controls */}
      <div className="absolute bottom-12 flex items-center justify-center gap-6 w-full z-10">
        
        {status === "RINGING" && !isCaller ? (
          <>
            <Button onClick={endCall} className="h-16 w-16 rounded-full bg-red-500 hover:bg-red-600 border-none">
              <PhoneOff className="w-8 h-8 text-white" />
            </Button>
            <Button onClick={acceptCall} className="h-16 w-16 rounded-full bg-green-500 hover:bg-green-600 border-none animate-bounce">
              <Phone className="w-8 h-8 text-white" />
            </Button>
          </>
        ) : (
          <>
            <Button 
              variant="outline"
              onClick={() => {
                setIsMuted(!isMuted);
                if (localStream.current) {
                  localStream.current.getAudioTracks().forEach(t => t.enabled = isMuted);
                }
              }} 
              className={`h-14 w-14 rounded-full border-white/20 bg-zinc-800/80 backdrop-blur ${isMuted ? 'text-red-500' : 'text-white'}`}
            >
              {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
            </Button>
            
            {call.type === "VIDEO" && (
              <Button 
                variant="outline"
                onClick={() => {
                  setIsVideoOff(!isVideoOff);
                  if (localStream.current) {
                    localStream.current.getVideoTracks().forEach(t => t.enabled = isVideoOff);
                  }
                }} 
                className={`h-14 w-14 rounded-full border-white/20 bg-zinc-800/80 backdrop-blur ${isVideoOff ? 'text-red-500' : 'text-white'}`}
              >
                {isVideoOff ? <VideoOff className="w-6 h-6" /> : <Video className="w-6 h-6" />}
              </Button>
            )}

            <Button onClick={endCall} className="h-14 w-14 rounded-full bg-red-500 hover:bg-red-600 border-none shadow-lg shadow-red-500/20">
              <PhoneOff className="w-6 h-6 text-white" />
            </Button>
          </>
        )}
      </div>

    </div>
  );
}
