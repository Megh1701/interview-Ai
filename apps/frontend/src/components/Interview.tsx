import { useEffect, useRef } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useInterviewSession } from "../hooks/useInterviewSession";
import { useFaceTracking } from "../hooks/useFaceTracking";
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
  const navigate = useNavigate();
  const {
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
  } = useInterviewSession(id);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  useFaceTracking(videoRef, status === "running");

  useEffect(() => {
    if (status === "completed" && id) {
      navigate(`/interview/${id}/result`);
    }
  }, [status, id, navigate]);

  return (
    <div className="w-full max-w-2xl bg-white border border-slate-200/80 shadow-2xl rounded-3xl overflow-hidden p-6 md:p-8 flex flex-col gap-6 relative z-10 transition-all duration-300">
      <audio ref={audioRef} autoPlay />

      {status === "running" && localStream && (
        <div className="fixed bottom-6 right-6 w-44 h-44 rounded-2xl overflow-hidden border-4 border-white shadow-2xl z-50 bg-slate-950 aspect-square animate-in fade-in zoom-in duration-300">
          <video
            ref={(el) => {
              videoRef.current = el;
              if (el) el.srcObject = localStream;
            }}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover transform -scale-x-100"
          />
        </div>
      )}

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
                    className={`flex flex-col max-w-[85%] rounded-2xl px-4 py-3 shadow-xs border ${
                      m.role === "user"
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

          <div className="flex gap-3">
            <button
              onClick={resetSession}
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
