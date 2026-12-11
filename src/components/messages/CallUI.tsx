"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Phone, PhoneOff, Mic, MicOff, Video, VideoOff, Volume2 } from "lucide-react";
import { toast } from "sonner";

export interface CallUser {
  id: string;
  username?: string | null;
  name?: string | null;
  image?: string | null;
}

export interface CallRecord {
  id: string;
  callerId: string;
  receiverId: string;
  status: string;
  type: "AUDIO" | "VIDEO" | string;
  createdAt?: string;
  updatedAt?: string;
  endedAt?: string | null;
}

interface CallSignalRecord {
  id: string;
  callId: string;
  senderId: string;
  type: string;
  payload: string;
  createdAt: string;
}

interface CallUIProps {
  currentUserId: string;
  recipient: CallUser | null;
  call: CallRecord;
  onEndCall: () => void;
}

const RTC_CONFIGURATION: RTCConfiguration = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
};

const TERMINAL_STATUSES = new Set(["REJECTED", "ENDED", "MISSED", "FAILED"]);
const SIGNAL_LOOKBACK_MS = 2000;
const RING_TIMEOUT_MS = 35000;

function parseSignalPayload(rawPayload: unknown): Record<string, unknown> | null {
  try {
    const parsed = typeof rawPayload === "string" ? JSON.parse(rawPayload) : rawPayload;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return null;
  }
  return null;
}

export default function CallUI({ currentUserId, recipient, call, onEndCall }: CallUIProps) {
  const [status, setStatus] = useState<string>(call.status);
  const [connectionState, setConnectionState] = useState<"connecting" | "connected" | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(call.type === "AUDIO");
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const pendingOutgoingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const seenSignalIdsRef = useRef<Set<string>>(new Set());
  const signalCursorRef = useRef<string | null>(null);
  const statusIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const signalIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const ringTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mountSessionRef = useRef(0);
  const isMountedRef = useRef(true);
  const webrtcStartedRef = useRef(false);
  const sdpSentRef = useRef(false);
  const isTerminatedRef = useRef(false);
  const signalChainRef = useRef<Promise<void>>(Promise.resolve());

  const isCaller = call.callerId === currentUserId;
  const isVideoCall = call.type === "VIDEO";

  const tryPlayElement = useCallback(async (element: HTMLMediaElement | null) => {
    if (!element) return;
    try {
      await element.play();
      if (isMountedRef.current) {
        setAutoplayBlocked(false);
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "NotAllowedError" && isMountedRef.current) {
        setAutoplayBlocked(true);
      }
    }
  }, []);

  const attachStreamsToElements = useCallback(() => {
    if (localVideoRef.current && localStreamRef.current) {
      if (localVideoRef.current.srcObject !== localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
    }

    if (isVideoCall) {
      if (remoteVideoRef.current && remoteStreamRef.current) {
        if (remoteVideoRef.current.srcObject !== remoteStreamRef.current) {
          remoteVideoRef.current.srcObject = remoteStreamRef.current;
        }
        void tryPlayElement(remoteVideoRef.current);
      }
    } else if (remoteAudioRef.current && remoteStreamRef.current) {
      if (remoteAudioRef.current.srcObject !== remoteStreamRef.current) {
        remoteAudioRef.current.srcObject = remoteStreamRef.current;
      }
      void tryPlayElement(remoteAudioRef.current);
    }
  }, [isVideoCall, tryPlayElement]);

  const cleanup = useCallback(() => {
    if (statusIntervalRef.current) {
      clearInterval(statusIntervalRef.current);
      statusIntervalRef.current = null;
    }

    if (signalIntervalRef.current) {
      clearInterval(signalIntervalRef.current);
      signalIntervalRef.current = null;
    }

    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }

    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((track) => track.stop());
      remoteStreamRef.current = null;
    }

    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }

    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }

    pendingIceCandidatesRef.current = [];
    pendingOutgoingIceRef.current = [];
    seenSignalIdsRef.current.clear();
    signalCursorRef.current = null;
    sdpSentRef.current = false;
    webrtcStartedRef.current = false;
    signalChainRef.current = Promise.resolve();
  }, []);

  const sendSignal = useCallback(
    async (type: "OFFER" | "ANSWER" | "ICE" | "HANGUP", payload: unknown) => {
      try {
        await fetch(`/api/calls/${call.id}/signal`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type, payload }),
        });
      } catch (err: unknown) {
        console.error(`Failed to send ${type} signal:`, err);
      }
    },
    [call.id]
  );

  const flushOutgoingIceCandidates = useCallback(
    async (expectedSession: number) => {
      if (pendingOutgoingIceRef.current.length === 0) return;

      const queued = [...pendingOutgoingIceRef.current];
      pendingOutgoingIceRef.current = [];

      for (const candidateJson of queued) {
        if (
          !isMountedRef.current ||
          isTerminatedRef.current ||
          mountSessionRef.current !== expectedSession
        ) {
          return;
        }
        await sendSignal("ICE", candidateJson);
      }
    },
    [sendSignal]
  );

  const finishLocally = useCallback(
    (message?: string) => {
      if (isTerminatedRef.current) return;
      isTerminatedRef.current = true;
      if (message) {
        toast.info(message);
      }
      cleanup();
      if (isMountedRef.current) {
        onEndCall();
      }
    },
    [cleanup, onEndCall]
  );

  const terminateCall = useCallback(
    async (
      targetStatus: "ENDED" | "REJECTED" | "MISSED" | "FAILED",
      reason: "ended" | "rejected" | "missed" | "failed"
    ) => {
      if (isTerminatedRef.current) return;
      isTerminatedRef.current = true;
      cleanup();

      try {
        await Promise.allSettled([
          fetch(`/api/calls/${call.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: targetStatus }),
          }),
          sendSignal("HANGUP", { reason }),
        ]);
      } finally {
        if (isMountedRef.current) {
          onEndCall();
        }
      }
    },
    [call.id, cleanup, onEndCall, sendSignal]
  );

  const flushPendingIceCandidates = useCallback(async (pc: RTCPeerConnection) => {
    if (!pc.remoteDescription || pendingIceCandidatesRef.current.length === 0) return;

    const queued = [...pendingIceCandidatesRef.current];
    pendingIceCandidatesRef.current = [];

    for (const candidateInit of queued) {
      if (isTerminatedRef.current || pcRef.current !== pc) return;
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidateInit));
      } catch (err: unknown) {
        console.error("Error adding queued ICE candidate:", err);
      }
    }
  }, []);

  const processIncomingSignal = useCallback(
    async (signal: CallSignalRecord, expectedSession: number) => {
      if (
        !isMountedRef.current ||
        isTerminatedRef.current ||
        mountSessionRef.current !== expectedSession
      ) {
        return;
      }
      if (seenSignalIdsRef.current.has(signal.id)) return;
      seenSignalIdsRef.current.add(signal.id);

      const payload = parseSignalPayload(signal.payload);
      if (!payload) return;

      if (signal.type === "HANGUP") {
        const message =
          payload.reason === "rejected"
            ? "Call declined"
            : payload.reason === "missed"
              ? "Call missed"
              : payload.reason === "failed"
                ? "Call failed"
                : "Call ended";
        finishLocally(message);
        return;
      }

      const pc = pcRef.current;
      if (!pc) {
        if (signal.type === "ICE" && typeof payload.candidate === "string") {
          pendingIceCandidatesRef.current.push(payload as unknown as RTCIceCandidateInit);
        }
        return;
      }

      if (signal.type === "OFFER") {
        if (isCaller) return;
        if (typeof payload.sdp !== "string" || typeof payload.type !== "string") return;
        if (pc.signalingState !== "stable" || pc.remoteDescription) return;

        try {
          await pc.setRemoteDescription(
            new RTCSessionDescription({ type: payload.type as RTCSdpType, sdp: payload.sdp })
          );
          if (
            !isMountedRef.current ||
            isTerminatedRef.current ||
            mountSessionRef.current !== expectedSession ||
            pcRef.current !== pc
          ) {
            return;
          }
          await flushPendingIceCandidates(pc);

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await sendSignal("ANSWER", answer);
          sdpSentRef.current = true;
          await flushOutgoingIceCandidates(expectedSession);
        } catch (err: unknown) {
          console.error("Failed to handle OFFER:", err);
          toast.error("Failed to connect call");
          void terminateCall("FAILED", "failed");
        }
        return;
      }

      if (signal.type === "ANSWER") {
        if (!isCaller) return;
        if (typeof payload.sdp !== "string" || typeof payload.type !== "string") return;
        if (pc.signalingState !== "have-local-offer") return;

        try {
          await pc.setRemoteDescription(
            new RTCSessionDescription({ type: payload.type as RTCSdpType, sdp: payload.sdp })
          );
          if (
            !isMountedRef.current ||
            isTerminatedRef.current ||
            mountSessionRef.current !== expectedSession ||
            pcRef.current !== pc
          ) {
            return;
          }
          await flushPendingIceCandidates(pc);
        } catch (err: unknown) {
          console.error("Failed to handle ANSWER:", err);
          toast.error("Failed to connect call");
          void terminateCall("FAILED", "failed");
        }
        return;
      }

      if (signal.type === "ICE") {
        if (typeof payload.candidate !== "string") return;
        const candidateInit = payload as unknown as RTCIceCandidateInit;

        if (!pc.remoteDescription) {
          pendingIceCandidatesRef.current.push(candidateInit);
          return;
        }

        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidateInit));
        } catch (err: unknown) {
          console.error("Failed to add ICE candidate:", err);
        }
      }
    },
    [
      finishLocally,
      flushOutgoingIceCandidates,
      flushPendingIceCandidates,
      isCaller,
      sendSignal,
      terminateCall,
    ]
  );

  const pollSignals = useCallback(
    async (expectedSession: number) => {
      if (
        !isMountedRef.current ||
        isTerminatedRef.current ||
        mountSessionRef.current !== expectedSession
      ) {
        return;
      }

      try {
        let cursorParam = "";
        if (signalCursorRef.current) {
          const cursorMs = new Date(signalCursorRef.current).getTime();
          if (!Number.isNaN(cursorMs)) {
            const lookbackIso = new Date(Math.max(0, cursorMs - SIGNAL_LOOKBACK_MS)).toISOString();
            cursorParam = `?after=${encodeURIComponent(lookbackIso)}`;
          }
        }

        const res = await fetch(`/api/calls/${call.id}/signal${cursorParam}`);
        if (!res.ok) return;
        if (
          !isMountedRef.current ||
          isTerminatedRef.current ||
          mountSessionRef.current !== expectedSession
        ) {
          return;
        }

        const data = (await res.json()) as { signals?: CallSignalRecord[] };
        const signals = data.signals;
        if (!Array.isArray(signals) || signals.length === 0) return;

        let maxCreatedAtMs = signalCursorRef.current
          ? new Date(signalCursorRef.current).getTime()
          : -Infinity;
        for (const sig of signals) {
          if (!sig?.createdAt) continue;
          const sigMs = new Date(sig.createdAt).getTime();
          if (!Number.isNaN(sigMs) && sigMs >= maxCreatedAtMs) {
            maxCreatedAtMs = sigMs;
            signalCursorRef.current = sig.createdAt;
          }
        }

        signalChainRef.current = signalChainRef.current.then(async () => {
          for (const signal of signals) {
            if (
              !isMountedRef.current ||
              isTerminatedRef.current ||
              mountSessionRef.current !== expectedSession
            ) {
              break;
            }
            await processIncomingSignal(signal, expectedSession);
          }
        });
        await signalChainRef.current;
      } catch {
        // Ignore transient signal polling errors
      }
    },
    [call.id, processIncomingSignal]
  );

  const startSignalPolling = useCallback(
    (expectedSession: number) => {
      if (signalIntervalRef.current) return;
      void pollSignals(expectedSession);
      signalIntervalRef.current = setInterval(() => {
        void pollSignals(expectedSession);
      }, 1000);
    },
    [pollSignals]
  );

  const setupPeerConnectionAndMedia = useCallback(
    async (expectedSession: number) => {
      const pc = new RTCPeerConnection(RTC_CONFIGURATION);
      pcRef.current = pc;

      pc.onicecandidate = (event) => {
        if (
          !event.candidate ||
          !isMountedRef.current ||
          isTerminatedRef.current ||
          mountSessionRef.current !== expectedSession ||
          pcRef.current !== pc
        ) {
          return;
        }
        const candidateJson = event.candidate.toJSON();
        if (!sdpSentRef.current) {
          pendingOutgoingIceRef.current.push(candidateJson);
          return;
        }
        void sendSignal("ICE", candidateJson);
      };

      pc.ontrack = (event) => {
        if (
          !isMountedRef.current ||
          isTerminatedRef.current ||
          mountSessionRef.current !== expectedSession ||
          pcRef.current !== pc
        ) {
          return;
        }

        let remoteStream = event.streams?.[0];
        if (!remoteStream) {
          remoteStream = remoteStreamRef.current ?? new MediaStream();
          if (!remoteStream.getTracks().some((t) => t.id === event.track.id)) {
            remoteStream.addTrack(event.track);
          }
        }

        remoteStreamRef.current = remoteStream;
        attachStreamsToElements();
      };

      pc.onconnectionstatechange = () => {
        if (
          !isMountedRef.current ||
          isTerminatedRef.current ||
          mountSessionRef.current !== expectedSession ||
          pcRef.current !== pc
        ) {
          return;
        }
        if (pc.connectionState === "connected") {
          setConnectionState("connected");
        } else if (pc.connectionState === "connecting") {
          setConnectionState("connecting");
        } else if (pc.connectionState === "failed") {
          toast.error("Call connection failed");
          void terminateCall("FAILED", "failed");
        }
      };

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: isVideoCall,
      });

      if (
        !isMountedRef.current ||
        isTerminatedRef.current ||
        mountSessionRef.current !== expectedSession
      ) {
        stream.getTracks().forEach((track) => track.stop());
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.close();
        if (pcRef.current === pc) pcRef.current = null;
        return null;
      }

      localStreamRef.current = stream;
      attachStreamsToElements();

      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      return pc;
    },
    [attachStreamsToElements, isVideoCall, sendSignal, terminateCall]
  );

  const startCallerWebRTC = useCallback(async () => {
    if (webrtcStartedRef.current || isTerminatedRef.current || !isMountedRef.current) return;
    const expectedSession = mountSessionRef.current;
    webrtcStartedRef.current = true;
    setConnectionState("connecting");

    try {
      const pc = await setupPeerConnectionAndMedia(expectedSession);
      if (
        !pc ||
        !isMountedRef.current ||
        isTerminatedRef.current ||
        mountSessionRef.current !== expectedSession
      ) {
        return;
      }

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (
        !isMountedRef.current ||
        isTerminatedRef.current ||
        mountSessionRef.current !== expectedSession ||
        pcRef.current !== pc
      ) {
        return;
      }

      await sendSignal("OFFER", offer);
      sdpSentRef.current = true;
      await flushOutgoingIceCandidates(expectedSession);

      startSignalPolling(expectedSession);
    } catch (err: unknown) {
      if (
        !isMountedRef.current ||
        isTerminatedRef.current ||
        mountSessionRef.current !== expectedSession
      ) {
        return;
      }
      console.error("Caller WebRTC setup error:", err);
      toast.error("Could not access camera/microphone");
      void terminateCall("FAILED", "failed");
    }
  }, [
    flushOutgoingIceCandidates,
    sendSignal,
    setupPeerConnectionAndMedia,
    startSignalPolling,
    terminateCall,
  ]);

  const startReceiverWebRTC = useCallback(async () => {
    if (webrtcStartedRef.current || isTerminatedRef.current || !isMountedRef.current) return;
    const expectedSession = mountSessionRef.current;
    webrtcStartedRef.current = true;
    setConnectionState("connecting");

    try {
      const pc = await setupPeerConnectionAndMedia(expectedSession);
      if (
        !pc ||
        !isMountedRef.current ||
        isTerminatedRef.current ||
        mountSessionRef.current !== expectedSession
      ) {
        return;
      }

      startSignalPolling(expectedSession);
    } catch (err: unknown) {
      if (
        !isMountedRef.current ||
        isTerminatedRef.current ||
        mountSessionRef.current !== expectedSession
      ) {
        return;
      }
      console.error("Receiver WebRTC setup error:", err);
      toast.error("Could not access camera/microphone");
      void terminateCall("FAILED", "failed");
    }
  }, [setupPeerConnectionAndMedia, startSignalPolling, terminateCall]);

  // Mount lifecycle: MUST be declared first so Strict Mode remount resets session before other effects
  useEffect(() => {
    const nextSession = mountSessionRef.current + 1;
    mountSessionRef.current = nextSession;
    isMountedRef.current = true;
    webrtcStartedRef.current = false;
    sdpSentRef.current = false;

    return () => {
      isMountedRef.current = false;
      mountSessionRef.current += 1;
      cleanup();
    };
  }, [cleanup]);

  // Attach streams whenever video/audio elements mount or update
  useEffect(() => {
    attachStreamsToElements();
  }, [status, attachStreamsToElements]);

  // Start caller WebRTC once on mount when call is active
  useEffect(() => {
    if (
      isCaller &&
      (status === "RINGING" || status === "ACCEPTED") &&
      !webrtcStartedRef.current &&
      !isTerminatedRef.current
    ) {
      void startCallerWebRTC();
    }
  }, [isCaller, status, startCallerWebRTC]);

  // Poll specific call status for accept, reject, end, or missed
  useEffect(() => {
    if ((status !== "RINGING" && status !== "ACCEPTED") || isTerminatedRef.current) return;
    const expectedSession = mountSessionRef.current;

    const checkStatus = async () => {
      if (
        !isMountedRef.current ||
        isTerminatedRef.current ||
        mountSessionRef.current !== expectedSession
      ) {
        return;
      }
      try {
        const res = await fetch(`/api/calls/${call.id}`);
        if (!res.ok) return;
        const data = (await res.json()) as { call?: CallRecord };
        if (
          !data.call ||
          !isMountedRef.current ||
          isTerminatedRef.current ||
          mountSessionRef.current !== expectedSession
        ) {
          return;
        }

        const remoteStatus = data.call.status;
        setStatus((prev) => {
          if (TERMINAL_STATUSES.has(prev)) return prev;
          if (prev === "ACCEPTED" && remoteStatus === "RINGING") return prev;
          return remoteStatus;
        });

        if (remoteStatus === "REJECTED") {
          finishLocally("Call declined");
        } else if (remoteStatus === "ENDED") {
          finishLocally("Call ended");
        } else if (remoteStatus === "MISSED") {
          finishLocally("Call missed");
        } else if (remoteStatus === "FAILED") {
          finishLocally("Call failed");
        }
      } catch {
        // Ignore transient status polling errors
      }
    };

    void checkStatus();
    statusIntervalRef.current = setInterval(() => {
      void checkStatus();
    }, 1200);

    return () => {
      if (statusIntervalRef.current) {
        clearInterval(statusIntervalRef.current);
        statusIntervalRef.current = null;
      }
    };
  }, [call.id, status, finishLocally]);

  // Caller-side unanswered ring timeout -> marks call MISSED
  useEffect(() => {
    if (!isCaller || status !== "RINGING" || isTerminatedRef.current) return;
    const expectedSession = mountSessionRef.current;

    ringTimeoutRef.current = setTimeout(() => {
      if (
        !isMountedRef.current ||
        isTerminatedRef.current ||
        mountSessionRef.current !== expectedSession
      ) {
        return;
      }
      toast.info("No answer");
      void terminateCall("MISSED", "missed");
    }, RING_TIMEOUT_MS);

    return () => {
      if (ringTimeoutRef.current) {
        clearTimeout(ringTimeoutRef.current);
        ringTimeoutRef.current = null;
      }
    };
  }, [isCaller, status, terminateCall]);

  const acceptCall = async () => {
    if (isTerminatedRef.current) return;
    const expectedSession = mountSessionRef.current;
    try {
      const res = await fetch(`/api/calls/${call.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "ACCEPTED" }),
      });

      if (
        !isMountedRef.current ||
        isTerminatedRef.current ||
        mountSessionRef.current !== expectedSession
      ) {
        return;
      }

      if (!res.ok) {
        toast.error("Call is no longer available");
        finishLocally();
        return;
      }

      setStatus("ACCEPTED");
      await startReceiverWebRTC();
    } catch {
      toast.error("Failed to accept call");
    }
  };

  const endCall = () => {
    void terminateCall("ENDED", "ended");
  };

  const rejectCall = () => {
    void terminateCall("REJECTED", "rejected");
  };

  const toggleMute = () => {
    setIsMuted((prev) => {
      const next = !prev;
      if (localStreamRef.current) {
        localStreamRef.current.getAudioTracks().forEach((track) => {
          track.enabled = !next;
        });
      }
      return next;
    });
  };

  const toggleVideo = () => {
    setIsVideoOff((prev) => {
      const next = !prev;
      if (localStreamRef.current) {
        localStreamRef.current.getVideoTracks().forEach((track) => {
          track.enabled = !next;
        });
      }
      return next;
    });
  };

  const handleEnableAudio = () => {
    if (isVideoCall) {
      void tryPlayElement(remoteVideoRef.current);
    } else {
      void tryPlayElement(remoteAudioRef.current);
    }
  };

  const statusText =
    status === "RINGING"
      ? isCaller
        ? "Calling..."
        : "Incoming Call..."
      : connectionState === "connected"
        ? "Connected"
        : "Connecting...";

  return (
    <div className="fixed inset-0 bg-black/95 z-[100] flex flex-col items-center justify-center p-4">
      {/* Remote audio playback for audio calls */}
      {!isVideoCall && (
        <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      )}

      {/* Video UI (when accepted and video call) */}
      {status === "ACCEPTED" && isVideoCall && (
        <div className="absolute inset-0 w-full h-full">
          <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
          <div className="absolute bottom-32 right-4 w-32 h-48 bg-zinc-900 rounded-xl overflow-hidden border border-white/20 shadow-2xl z-10">
            <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
          </div>
          {connectionState !== "connected" && (
            <div className="absolute top-6 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-black/60 border border-white/10 text-white/80 text-sm z-10">
              {statusText}
            </div>
          )}
        </div>
      )}

      {/* Audio UI / Ringing UI */}
      {(status === "RINGING" || !isVideoCall) && (
        <div className="flex flex-col items-center justify-center space-y-8 z-10 mb-20">
          <Avatar className="h-32 w-32 border-4 border-white/10 shadow-2xl">
            <AvatarImage src={recipient?.image || ""} />
            <AvatarFallback className="text-4xl">{recipient?.username?.[0]?.toUpperCase()}</AvatarFallback>
          </Avatar>
          <div className="text-center">
            <h2 className="text-3xl font-bold text-white mb-2">{recipient?.name || recipient?.username}</h2>
            <p className="text-white/60 text-lg">{statusText}</p>
          </div>
        </div>
      )}

      {/* Autoplay fallback button if browser blocked unmuted remote audio */}
      {autoplayBlocked && (
        <div className="absolute top-16 z-20">
          <Button
            onClick={handleEnableAudio}
            className="rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/20 backdrop-blur gap-2"
          >
            <Volume2 className="w-4 h-4" />
            Tap to enable audio
          </Button>
        </div>
      )}

      {/* Controls */}
      <div className="absolute bottom-12 flex items-center justify-center gap-6 w-full z-10">
        {status === "RINGING" && !isCaller ? (
          <>
            <Button onClick={rejectCall} className="h-16 w-16 rounded-full bg-red-500 hover:bg-red-600 border-none">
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
              onClick={toggleMute}
              className={`h-14 w-14 rounded-full border-white/20 bg-zinc-800/80 backdrop-blur ${isMuted ? "text-red-500" : "text-white"}`}
            >
              {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
            </Button>

            {isVideoCall && (
              <Button
                variant="outline"
                onClick={toggleVideo}
                className={`h-14 w-14 rounded-full border-white/20 bg-zinc-800/80 backdrop-blur ${isVideoOff ? "text-red-500" : "text-white"}`}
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
