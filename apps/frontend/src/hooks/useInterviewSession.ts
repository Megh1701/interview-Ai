import { useRef, useState, useEffect } from "react";
import { toast } from "sonner";
import { BACKEND_URL } from "@/lib/config";

export interface Message {
  role: "user" | "assistant";
  text: string;
  timestamp: string;
}

export interface DbMessage {
  id: string;
  role: string;
  text: string;
  createdAt: string;
}

export const useInterviewSession = (id: string | undefined) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const webcamRecorderRef = useRef<MediaRecorder | null>(null);
  const webcamRecordedChunksRef = useRef<Blob[]>([]);

  const [status, setStatus] = useState<"idle" | "waiting" | "running" | "completed">(
    "idle",
  );
  const [messages, setMessages] = useState<Message[]>([]);
  const [dbMessages, setDbMessages] = useState<DbMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);

  const messagesRef = useRef<Message[]>([]);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const onScreenShareGrantedRef = useRef<(() => void | Promise<void>) | null>(null);

  const addMessage = (role: "user" | "assistant", text: string) => {
    const newMsg: Message = {
      role,
      text,
      timestamp: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }),
    };
    messagesRef.current = [...messagesRef.current, newMsg];
    setMessages([...messagesRef.current]);

    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 100);
  };

  const getSupportedMimeType = () => {
    const types = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
      "video/mp4",
    ];
    return types.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
  };

  // Phase 1: Prepare interview — get mic/camera, screen share, enter fullscreen
  // Sets status to "waiting" (waiting for user to speak)
  const prepareInterview = async (
    onScreenShareGranted?: () => void | Promise<void>,
  ) => {
    if (!id) return;
    try {
      if (status === "running" || status === "waiting") return;
      setIsLoading(true);
      setMessages([]);
      messagesRef.current = [];

      // Store the callback for later use in beginInterview
      onScreenShareGrantedRef.current = onScreenShareGranted || null;

      // Get webcam + mic
      const localStreamObj = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: true,
      });

      localStreamRef.current = localStreamObj;
      setLocalStream(localStreamObj);

      // Start screen recording
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });

      screenStreamRef.current = screenStream;
      recordedChunksRef.current = [];

      const mimeType = getSupportedMimeType();
      const recorder = new MediaRecorder(
        screenStream,
        mimeType ? { mimeType } : undefined,
      );

      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      // Enter fullscreen after screen share
      if (onScreenShareGranted) {
        await onScreenShareGranted();
      }

      recorder.start(1000);

      screenStream.getVideoTracks()[0]?.addEventListener("ended", () => {
        toast.error("Screen sharing stopped. Please share your screen again.");
      });

      // Start webcam recording
      webcamRecordedChunksRef.current = [];
      const webcamRecorder = new MediaRecorder(
        localStreamObj,
        mimeType ? { mimeType } : undefined,
      );
      webcamRecorderRef.current = webcamRecorder;

      webcamRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          webcamRecordedChunksRef.current.push(event.data);
        }
      };

      webcamRecorder.start(1000);

      // Set up audio analysis for voice detection
      const audioContext = new AudioContext();
      audioContextRef.current = audioContext;
      const source = audioContext.createMediaStreamSource(localStreamObj);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.8;
      source.connect(analyser);
      analyserRef.current = analyser;

      // Start monitoring audio levels
      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const monitorAudio = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        // Calculate average volume
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i]!;
        }
        const avg = sum / dataArray.length;
        setAudioLevel(avg);
        animFrameRef.current = requestAnimationFrame(monitorAudio);
      };
      monitorAudio();

      setStatus("waiting");
    } catch (error) {
      console.error("Error preparing interview:", error);
      toast.error(
        "Failed to prepare interview. Please allow camera, microphone, and screen access.",
      );
      cleanUpWebRTC();
    } finally {
      setIsLoading(false);
    }
  };

  // Phase 2: Begin the actual interview — connect to OpenAI Realtime
  const beginInterview = async () => {
    if (!id) return;
    if (status !== "waiting") return;

    try {
      setIsLoading(true);

      // Stop audio level monitoring (no longer needed)
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
        audioContextRef.current = null;
      }
      analyserRef.current = null;
      setAudioLevel(0);

      // Set up WebSocket sideband
      const wsUrl = BACKEND_URL.replace(/^http/, "ws");
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log("WebSocket sideband connection opened");
        ws.send(
          JSON.stringify({
            type: "init",
            sessionId: id,
          }),
        );
      };

      ws.onerror = (err) => {
        console.error("WebSocket sideband connection error:", err);
      };

      // Create RTCPeerConnection
      const pc = new RTCPeerConnection();
      pcRef.current = pc;

      pc.ontrack = (e) => {
        if (audioRef.current) {
          audioRef.current.srcObject = e.streams[0] ?? null;
          audioRef.current
            .play()
            .catch((err) => console.error("Error playing audio track:", err));
        }
      };

      const dc = pc.createDataChannel("oai-events");
      dataChannelRef.current = dc;

      dc.onopen = () => {
        console.log("Realtime Data Channel is open");
      };

      dc.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          console.log(data);

          if (
            data.type ===
            "conversation.item.input_audio_transcription.completed"
          ) {
            const transcript = data.transcript?.trim();
            if (transcript) {
              console.log(`[USER] ${transcript}`);
              addMessage("user", transcript);

              if (
                wsRef.current &&
                wsRef.current.readyState === WebSocket.OPEN
              ) {
                wsRef.current.send(
                  JSON.stringify({
                    type: "message",
                    role: "user",
                    text: transcript,
                  }),
                );
              }
            }
          }

          if (
            data.type === "response.audio_transcript.done" ||
            data.type === "response.output_audio_transcript.done"
          ) {
            const transcript = data.transcript?.trim();
            if (transcript) {
              console.log(`[AI] ${transcript}`);
              addMessage("assistant", transcript);

              if (
                wsRef.current &&
                wsRef.current.readyState === WebSocket.OPEN
              ) {
                wsRef.current.send(
                  JSON.stringify({
                    type: "message",
                    role: "assistant",
                    text: transcript,
                  }),
                );
              }

              const lowerTranscript = transcript.toLowerCase();
              const isConclusion =
                lowerTranscript.includes("conclude") ||
                lowerTranscript.includes("concludes") ||
                lowerTranscript.includes("interview is completed") ||
                lowerTranscript.includes("interview is complete") ||
                lowerTranscript.includes("concluding");

              if (isConclusion) {
                console.log("Auto-conclusion detected. Ending interview...");
                setTimeout(() => {
                  stopInterview();
                }, 3000);
              }
            }
          }
        } catch (err) {
          console.error("Error processing DataChannel event:", err);
        }
      };

      // Add existing local stream tracks to peer connection
      const localStreamObj = localStreamRef.current;
      if (localStreamObj) {
        localStreamObj.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamObj);
        });
      }

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const sdpResponse = await fetch(
        `${BACKEND_URL}/api/v1/Interviewsession/${id}`,
        {
          method: "POST",
          body: offer.sdp,
          headers: {
            "Content-Type": "application/sdp",
          },
        },
      );

      const sdpText = await sdpResponse.text();

      if (!sdpResponse.ok || !sdpText.startsWith("v=")) {
        throw new Error("Invalid SDP response received from backend server");
      }

      await pc.setRemoteDescription({
        type: "answer",
        sdp: sdpText,
      });

      setStatus("running");
    } catch (error) {
      console.error("Error starting interview:", error);
      toast.error("Failed to connect to interview server.");
      cleanUpWebRTC();
      setStatus("idle");
    } finally {
      setIsLoading(false);
    }
  };

  // Legacy: combined start (used as fallback)
  const startInterview = async (
    onScreenShareGranted?: () => void | Promise<void>,
  ) => {
    await prepareInterview(onScreenShareGranted);
  };

  const cleanUpWebRTC = () => {
    // Stop audio monitoring
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    setAudioLevel(0);

    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    setLocalStream(null);

    screenStreamRef.current?.getTracks().forEach((track) => track.stop());
    screenStreamRef.current = null;

    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    recorderRef.current = null;

    if (webcamRecorderRef.current && webcamRecorderRef.current.state !== "inactive") {
      webcamRecorderRef.current.stop();
    }
    webcamRecorderRef.current = null;

    dataChannelRef.current?.close();
    dataChannelRef.current = null;

    wsRef.current?.close();
    wsRef.current = null;

    pcRef.current?.close();
    pcRef.current = null;

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.srcObject = null;
    }
  };

  const stopRecorder = (
    recorder: MediaRecorder | null,
    chunks: Blob[],
    stream: MediaStream | null,
  ): Promise<Blob | null> =>
    new Promise((resolve) => {
      if (!recorder || recorder.state === "inactive") {
        stream?.getTracks().forEach((track) => track.stop());
        // Even if recorder is inactive, we might have chunks from ondataavailable
        if (chunks.length > 0) {
          resolve(new Blob(chunks, { type: "video/webm" }));
        } else {
          resolve(null);
        }
        return;
      }

      // Override ondataavailable to ensure we capture ALL final chunks
      // This is critical — the original handler pushes to the ref, but we
      // also push to our local chunks array reference to be safe
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      recorder.onstop = () => {
        console.log(`[StopRecorder] Recorder stopped. Total chunks: ${chunks.length}, Total size: ${chunks.reduce((acc, c) => acc + c.size, 0)} bytes`);
        const blob =
          chunks.length > 0
            ? new Blob(chunks, {
                type: recorder.mimeType || "video/webm",
              })
            : null;
        stream?.getTracks().forEach((track) => track.stop());
        resolve(blob);
      };

      // Flush any pending data first
      try {
        if (recorder.state === "recording") {
          recorder.requestData();
        }
      } catch {
        // requestData may not be supported in all browsers
      }

      // Wait a bit for the flush to complete, then stop
      // This ensures ondataavailable fires from requestData before we call stop()
      setTimeout(() => {
        try {
          if (recorder.state !== "inactive") {
            recorder.stop();
          } else {
            // Already stopped somehow — resolve with what we have
            const blob =
              chunks.length > 0
                ? new Blob(chunks, { type: recorder.mimeType || "video/webm" })
                : null;
            stream?.getTracks().forEach((track) => track.stop());
            resolve(blob);
          }
        } catch (err) {
          console.error("[StopRecorder] Error stopping recorder:", err);
          const blob =
            chunks.length > 0
              ? new Blob(chunks, { type: "video/webm" })
              : null;
          stream?.getTracks().forEach((track) => track.stop());
          resolve(blob);
        }
      }, 200);
    });

  const stopRecordingAndGetBlobs = (): Promise<{
    screenBlob: Blob | null;
    webcamBlob: Blob | null;
  }> =>
    Promise.all([
      stopRecorder(
        recorderRef.current,
        recordedChunksRef.current,
        screenStreamRef.current,
      ),
      stopRecorder(
        webcamRecorderRef.current,
        webcamRecordedChunksRef.current,
        null,
      ),
    ]).then(([screenBlob, webcamBlob]) => {
      recorderRef.current = null;
      webcamRecorderRef.current = null;
      screenStreamRef.current = null;
      return { screenBlob, webcamBlob };
    });

  const stopInterview = async (warningsCount?: number) => {
    if (!id) return;
    setIsLoading(true);

    const { screenBlob, webcamBlob } = await stopRecordingAndGetBlobs();
    console.log(
      "Recording blobs:",
      screenBlob ? `${(screenBlob.size / 1024).toFixed(1)} KB screen` : "no screen",
      webcamBlob ? `${(webcamBlob.size / 1024).toFixed(1)} KB webcam` : "no webcam",
    );
    cleanUpWebRTC();

    try {
      // 1. Instantly stop session in DB
      const response = await fetch(
        `${BACKEND_URL}/api/v1/Interviewsession/${id}/stop`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messages: [],
            warnings: typeof warningsCount === "number" ? warningsCount : 0,
          }),
        },
      );

      if (response.ok) {
        const msgsResponse = await fetch(
          `${BACKEND_URL}/api/v1/Interviewsession/${id}/messages`,
        );
        if (msgsResponse.ok) {
          const data = await msgsResponse.json();
          setDbMessages(data.messages || []);
        }
      }

      // 2. Immediately mark status completed so candidate navigates to Results right away
      setStatus("completed");
      setIsLoading(false);

      // 3. Parallel Background Upload — non-blocking fire-and-forget
      if (screenBlob || webcamBlob) {
        const formData = new FormData();
        const screenSizeKB = screenBlob ? (screenBlob.size / 1024).toFixed(1) : "0";
        const webcamSizeKB = webcamBlob ? (webcamBlob.size / 1024).toFixed(1) : "0";
        console.log(`[Background Upload] Screen: ${screenSizeKB} KB, Webcam: ${webcamSizeKB} KB`);

        if (screenBlob && screenBlob.size > 0) {
          formData.append("recording", screenBlob, "recording.webm");
        }
        if (webcamBlob && webcamBlob.size > 0) {
          formData.append("webcam", webcamBlob, "webcam.webm");
        }

        if (formData.has("recording") || formData.has("webcam")) {
          toast.loading("Saving session recordings in background...", {
            id: "upload-recording",
          });

          // Non-blocking fetch
          fetch(`${BACKEND_URL}/api/v1/Interviewsession/${id}/upload`, {
            method: "POST",
            body: formData,
          })
            .then(async (res) => {
              const data = await res.json().catch(() => ({}));
              if (res.ok) {
                toast.success("Interview recordings saved to Cloudinary.", {
                  id: "upload-recording",
                });
                console.log("Cloudinary Upload Success:", data);
              } else {
                toast.dismiss("upload-recording");
                console.warn("Background upload response error:", data);
              }
            })
            .catch((err) => {
              toast.dismiss("upload-recording");
              console.error("Background upload network error:", err);
            });
        }
      }
    } catch (error) {
      console.error(
        "Error stopping interview session:",
        error,
      );
      setStatus("completed");
      setIsLoading(false);
    }
  };

  const resetSession = () => {
    setStatus("idle");
    setMessages([]);
    messagesRef.current = [];
    setDbMessages([]);
  };

  useEffect(() => {
    return () => {
      cleanUpWebRTC();
    };
  }, []);

  return {
    status,
    messages,
    dbMessages,
    isLoading,
    audioRef,
    messagesEndRef,
    startInterview,
    prepareInterview,
    beginInterview,
    stopInterview,
    cleanUpWebRTC,
    resetSession,
    localStream,
    audioLevel,
  };
};
