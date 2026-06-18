import { useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { BACKEND_URL } from "@/lib/config";
import {
  Play,
  Square,
  Mic,
  CheckCircle2,
  ArrowLeft,
  RefreshCw,
  MessageSquare,
  Sparkles,
  Volume2,
} from "lucide-react";

export const Interview = () => {
  const { id } = useParams<{ id: string }>();

  const audioRef = useRef<HTMLAudioElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [status, setStatus] = useState<"idle" | "running" | "completed">(
    "idle",
  );
  const [messages, setMessages] = useState<
    { role: "user" | "assistant"; text: string; timestamp: string }[]
  >([]);
  const [dbMessages, setDbMessages] = useState<
    { id: string; role: string; text: string; createdAt: string }[]
  >([]);
  const [isLoading, setIsLoading] = useState(false);

  const messagesRef = useRef<
    { role: "user" | "assistant"; text: string; timestamp: string }[]
  >([]);

  const addMessage = (role: "user" | "assistant", text: string) => {
    const newMsg = {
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

    // Auto-scroll to bottom of transcripts
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 100);
  };

  const startInterview = async () => {
    try {
      if (status === "running") return;
      setIsLoading(true);
      setMessages([]);
      messagesRef.current = [];

      // 1. Establish WebSocket sideband connection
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
          console.log(data); // Requirement 3: Log all incoming events

          // Requirement 4: Capture USER transcripts
          if (data.type === "conversation.item.input_audio_transcription.completed") {
            const transcript = data.transcript?.trim();
            if (transcript) {
              // Requirement 9: Log transcript before sending to backend
              console.log(`[USER] ${transcript}`);

              addMessage("user", transcript);

              // Requirement 7 & 4: Relays transcript over WebSocket sideband
              if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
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

          // Requirement 5: Capture AI transcripts
          if (data.type === "response.audio_transcript.done") {
            const transcript = data.transcript?.trim();
            if (transcript) {
              // Requirement 9: Log transcript before sending to backend
              console.log(`[AI] ${transcript}`);

              addMessage("assistant", transcript);

              // Requirement 7 & 5: Relays transcript over WebSocket sideband
              if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                wsRef.current.send(
                  JSON.stringify({
                    type: "message",
                    role: "assistant",
                    text: transcript,
                  }),
                );
              }
            }
          }
        } catch (err) {
          console.error("Error processing DataChannel event:", err);
        }
      };

      const localStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });

      localStreamRef.current = localStream;

      // Add local audio tracks to the peer connection
      localStream.getTracks().forEach((track) => {
        pc.addTrack(track, localStream);
      });

      // Create local SDP offer
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      // Submit offer to backend to negotiate with OpenAI Realtime calls API
      const sdpResponse = await fetch(
        `${BACKEND_URL}/api/v1/Interviewsession`,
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

      // Complete signaling handshake with answer SDP
      await pc.setRemoteDescription({
        type: "answer",
        sdp: sdpText,
      });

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

  const stopInterview = async () => {
    setIsLoading(true);
    cleanUpWebRTC();

    try {
      // Signal call termination and update session status to COMPLETED
      const response = await fetch(
        `${BACKEND_URL}/api/v1/Interviewsession/${id}/stop`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messages: [], // Already saved in real time via WS sideband!
          }),
        },
      );

      if (response.ok) {
        // Fetch saved messages from the database to prove they are correctly persisted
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

  return (
    <div className="w-full max-w-2xl bg-white border border-slate-200/80 shadow-2xl rounded-3xl overflow-hidden p-6 md:p-8 flex flex-col gap-6 relative z-10 transition-all duration-300">
      <audio ref={audioRef} autoPlay />

      {/* Header section */}
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="p-2 hover:bg-slate-100 rounded-full text-slate-500 hover:text-slate-700 transition-colors"
            onClick={cleanUpWebRTC}
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-1.5">
              AI Technical Interview
              <Sparkles className="h-4 w-4 text-amber-500 fill-amber-500 animate-pulse" />
            </h2>
            <p className="text-xs font-mono text-slate-400">Session ID: {id}</p>
          </div>
        </div>

        {/* Status badges */}
        {status === "idle" && (
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
            Idle
          </span>
        )}
        {status === "running" && (
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-red-50 text-red-600 border border-red-100 flex items-center gap-1.5 animate-pulse">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
            Live call
          </span>
        )}
        {status === "completed" && (
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100">
            Finished
          </span>
        )}
      </div>

      {/* Main interactive state panels */}
      {status === "idle" && (
        <div className="flex flex-col gap-6 py-4">
          <div className="bg-slate-50 border border-slate-100 rounded-2xl p-5 text-slate-600 text-sm leading-relaxed">
            <p className="font-semibold text-slate-800 mb-2">
              Instructions before starting:
            </p>
            <ul className="list-disc list-inside space-y-1.5">
              <li>Please allow access to your microphone when prompted.</li>
              <li>
                The AI Technical Interviewer will speak with you in real time.
              </li>
              <li>Ensure you are in a quiet room with stable connection.</li>
              <li>
                Press the button below when you are ready to begin the voice
                session.
              </li>
            </ul>
          </div>

          <button
            onClick={startInterview}
            disabled={isLoading}
            className="w-full flex items-center justify-center gap-3 bg-black hover:bg-black text-white font-bold py-4 px-6 rounded-xl shadow-lg hover:shadow-xl active:scale-98 transition-all duration-300 transform hover:-translate-y-0.5 cursor-pointer disabled:opacity-50"
          >
            {isLoading ? (
              <>
                <RefreshCw className="h-5 w-5 animate-spin" />
                Connecting Peer Connection...
              </>
            ) : (
              <>
                <Play className="h-5 w-5 fill-white" />
                Start Technical Interview
              </>
            )}
          </button>
        </div>
      )}

      {status === "running" && (
        <div className="flex flex-col gap-5">
          {/* Live Waveform Indicator Card */}
          <div className="flex flex-col items-center justify-center p-6 bg-slate-50 border border-slate-100 rounded-2xl shadow-inner relative overflow-hidden">
            <div className="absolute inset-0 flex items-center justify-center opacity-5 pointer-events-none">
              <div className="w-56 h-56 bg-red-500 rounded-full animate-ping duration-1500" />
            </div>
            <div className="relative z-10 w-16 h-16 bg-red-50 text-red-600 rounded-full flex items-center justify-center mb-3 shadow-md animate-pulse">
              <Mic className="h-8 w-8 animate-bounce" />
            </div>
            <div className="text-center">
              <h3 className="font-bold text-slate-800 text-lg flex items-center justify-center gap-1.5">
                Calling OpenAI Realtime Server
                <Volume2 className="h-4 w-4 text-emerald-500" />
              </h3>
              <p className="text-xs text-red-500 font-medium flex items-center gap-1.5 justify-center mt-1.5">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                Speech transcription enabled
              </p>
            </div>
          </div>

          {/* Live Transcript Dialogues */}
          <div>
            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
              <MessageSquare className="h-4 w-4" />
              Live Conversation Feed
            </h4>
            <div className="flex flex-col min-h-[240px] max-h-[340px] overflow-y-auto border border-slate-100 rounded-2xl p-4 bg-slate-50/50 gap-4">
              {messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-slate-400 gap-2 py-12">
                  <MessageSquare className="h-8 w-8 stroke-1 text-slate-300 animate-pulse" />
                  <p className="text-sm">
                    Greeting from interviewer AI is loading...
                  </p>
                </div>
              ) : (
                messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-col max-w-[85%] rounded-2xl px-4 py-3 shadow-xs border transition-all duration-300 animate-in fade-in slide-in-from-bottom-2 ${m.role === "user"
                        ? "self-end bg-slate-900 border-slate-900 text-white rounded-tr-none"
                        : "self-start bg-slate-100 border-slate-200/50 text-slate-800 rounded-tl-none"
                      }`}
                  >
                    <div className="flex items-center gap-2 mb-1.5 justify-between">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider ${m.role === "user"
                            ? "text-slate-300"
                            : "text-slate-500"
                          }`}
                      >
                        {m.role === "user" ? "Candidate" : "Interviewer AI"}
                      </span>
                      <span
                        className={`text-[9px] ${m.role === "user"
                            ? "text-slate-400"
                            : "text-slate-400"
                          }`}
                      >
                        {m.timestamp}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">
                      {m.text}
                    </p>
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Only Stop Button Shown When Running */}
          <button
            onClick={stopInterview}
            disabled={isLoading}
            className="w-full flex items-center justify-center gap-3 bg-red-600 hover:bg-red-700 text-white font-bold py-4 px-6 rounded-xl shadow-lg hover:shadow-xl hover:shadow-red-100 active:scale-98 transition-all duration-300 transform hover:-translate-y-0.5 cursor-pointer disabled:opacity-50"
          >
            {isLoading ? (
              <>
                <RefreshCw className="h-5 w-5 animate-spin" />
                Saving Dialogue to Database...
              </>
            ) : (
              <>
                <Square className="h-5 w-5 fill-white" />
                Stop & End Interview
              </>
            )}
          </button>
        </div>
      )}

      {status === "completed" && (
        <div className="flex flex-col gap-6 py-2">
          {/* Completion Confirmation */}
          <div className="flex flex-col items-center justify-center p-6 bg-emerald-50 border border-emerald-100 rounded-2xl text-center shadow-xs">
            <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mb-3">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h3 className="font-bold text-emerald-950 text-lg">
              Interview Completed
            </h3>
            <p className="text-sm text-emerald-700 mt-1">
              Your response transcript has been successfully saved to the
              database.
            </p>
          </div>

          {/* Loaded DB Transcript Display */}
          <div>
            <h4 className="text-sm font-bold text-slate-700 mb-3 flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-emerald-600" />
              Persisted Conversation Log ({dbMessages.length} Messages in DB)
            </h4>
            <div className="flex flex-col gap-4 max-h-[280px] overflow-y-auto border border-slate-200/80 rounded-2xl p-4 bg-white shadow-inner">
              {dbMessages.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-6">
                  No dialogue was recorded in this session.
                </p>
              ) : (
                dbMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col max-w-[85%] rounded-2xl px-4 py-3 shadow-xs border ${m.role === "user"
                        ? "self-end bg-slate-50 border-slate-200 text-slate-800 rounded-tr-none"
                        : "self-start bg-slate-100/40 border-slate-200/50 text-slate-800 rounded-tl-none"
                      }`}
                  >
                    <div className="flex items-center gap-2 mb-1 justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        {m.role === "user" ? "Candidate" : "Interviewer AI"}
                      </span>
                      <span className="text-[9px] text-slate-400">
                        {new Date(m.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">
                      {m.text}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <button
              onClick={() => {
                setStatus("idle");
                setMessages([]);
                messagesRef.current = [];
                setDbMessages([]);
              }}
              className="flex-1 flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3.5 px-6 rounded-xl transition-all duration-200 cursor-pointer"
            >
              Restart Session
            </button>
            <Link
              to="/"
              className="flex-1 flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-bold py-3.5 px-6 rounded-xl transition-all duration-200 cursor-pointer text-center"
            >
              Back to Home
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};
