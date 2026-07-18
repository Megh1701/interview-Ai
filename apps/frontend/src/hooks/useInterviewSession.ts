import { useRef, useState, useEffect } from "react";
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

  const [status, setStatus] = useState<"idle" | "running" | "completed">(
    "idle",
  );
  const [messages, setMessages] = useState<Message[]>([]);
  const [dbMessages, setDbMessages] = useState<DbMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);

  const messagesRef = useRef<Message[]>([]);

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

  const startInterview = async () => {
    if (!id) return;
    try {
      if (status === "running") return;
      setIsLoading(true);
      setMessages([]);
      messagesRef.current = [];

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

      const localStreamObj = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: true,
      });

      localStreamRef.current = localStreamObj;
      setLocalStream(localStreamObj);

      localStreamObj.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamObj);
      });

      const startScreenRecording = async () => {
        try {
          const screenStream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: true,
          });

          screenStreamRef.current = screenStream;
          recordedChunksRef.current = [];

          const recorder = new MediaRecorder(screenStream, {
            mimeType: "video/webm",
          });

          recorderRef.current = recorder;

          recorder.ondataavailable = (event) => {
            if (event.data.size > 0) {
              recordedChunksRef.current.push(event.data);
            }
          };

          recorder.start(1000);
        } catch (err) {
          console.warn("Screen share permission denied or failed:", err);
        }
      };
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

      await startScreenRecording();

      setStatus("running");
    } catch (error) {
      console.error("Error starting interview:", error);
      cleanUpWebRTC();
    } finally {
      setIsLoading(false);
    }
  };

  const cleanUpWebRTC = () => {
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    setLocalStream(null);

    screenStreamRef.current?.getTracks().forEach((track) => track.stop());
    screenStreamRef.current = null;

    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    recorderRef.current = null;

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

  const stopRecordingAndGetBlob = (): Promise<Blob | null> => {
    return new Promise((resolve) => {
      const recorder = recorderRef.current;
      const screenStream = screenStreamRef.current;

      if (!recorder || recorder.state === "inactive") {
        resolve(null);
        return;
      }

      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, {
          type: "video/webm",
        });
        resolve(blob);
      };

      recorder.stop();
      screenStream?.getTracks().forEach((track) => track.stop());
      screenStreamRef.current = null;
    });
  };

  const stopInterview = async () => {
    if (!id) return;
    setIsLoading(true);

    const recordingBlob = await stopRecordingAndGetBlob();
    cleanUpWebRTC();

    try {
      const response = await fetch(
        `${BACKEND_URL}/api/v1/Interviewsession/${id}/stop`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messages: [],
          }),
        },
      );

      if (recordingBlob) {
        console.log(
          "Uploading screen recording blob to Cloudinary via backend...",
        );
        const formData = new FormData();
        formData.append("recording", recordingBlob, "recording.webm");

        const uploadResponse = await fetch(
          `${BACKEND_URL}/api/v1/Interviewsession/${id}/upload`,
          {
            method: "POST",
            body: formData,
          },
        );

        if (uploadResponse.ok) {
          console.log("Recording uploaded successfully to Cloudinary");
        } else {
          console.error(
            "Failed to upload recording to backend Cloudinary endpoint",
          );
        }
      }

      if (response.ok) {
        const msgsResponse = await fetch(
          `${BACKEND_URL}/api/v1/Interviewsession/${id}/messages`,
        );
        if (msgsResponse.ok) {
          const data = await msgsResponse.json();
          setDbMessages(data.messages || []);
        }
      } else {
        console.error("Backend error saving interview messages");
      }
    } catch (error) {
      console.error(
        "Network error while trying to stop interview & save messages:",
        error,
      );
    } finally {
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
    stopInterview,
    cleanUpWebRTC,
    resetSession,
    localStream,
  };
};
