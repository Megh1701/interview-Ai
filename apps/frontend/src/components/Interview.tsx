import { useEffect, useRef, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useInterviewSession } from "../hooks/useInterviewSession";
import { useFaceTracking } from "../hooks/useFaceTracking";
import { useFullScreenProctoring } from "../hooks/useFullScreenProctoring";
import { CodeSandbox } from "./CodeSandbox";
import {
  Play,
  Square,
  Mic,
  ArrowLeft,
  RefreshCw,
  MessageSquare,
  Volume2,
  ShieldAlert,
  Code2,
  CheckCircle2,
  Terminal,
  GripVertical,
} from "lucide-react";

import { ThemeToggle } from "../context/ThemeContext";

const SPEECH_THRESHOLD = 15;
const SPEECH_DURATION_MS = 800;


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
    prepareInterview,
    beginInterview,
    stopInterview,
    cleanUpWebRTC,
    resetSession,
    localStream,
    audioLevel,
  } = useInterviewSession(id);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  useFaceTracking(videoRef, status === "running");

  const { warnings, isViolating, isFullscreen, enterFullscreen } = useFullScreenProctoring({
    isActive: status === "running" || status === "waiting",
    maxWarnings: 3,
    onViolationLimitReached: () => stopInterview(3),
  });

  const handleStopInterview = () => {
    stopInterview(warnings);
  };

  const speechStartRef = useRef<number | null>(null);
  const hasTriggeredRef = useRef(false);

  useEffect(() => {
    if (status !== "waiting" || hasTriggeredRef.current) return;
    if (audioLevel >= SPEECH_THRESHOLD) {
      if (speechStartRef.current === null) {
        speechStartRef.current = Date.now();
      } else if (Date.now() - speechStartRef.current >= SPEECH_DURATION_MS) {
        hasTriggeredRef.current = true;
        toast.success("Voice detected — starting interview...", { duration: 2500 });
        beginInterview();
      }
    } else {
      speechStartRef.current = null;
    }
  }, [audioLevel, status, beginInterview]);

  useEffect(() => {
    if (status === "idle") {
      hasTriggeredRef.current = false;
      speechStartRef.current = null;
    }
  }, [status]);

  const handleStartInterview = async () => {
    await enterFullscreen();
    await prepareInterview(async () => {
      await enterFullscreen();
    });
  };

  useEffect(() => {
    if (status === "completed" && id) {
      navigate(`/interview/${id}/result`);
    }
  }, [status, id, navigate]);

  // Monochrome audio bars
  const renderAudioBars = () => {
    const barCount = 24;
    const bars = [];
    for (let i = 0; i < barCount; i++) {
      const normalizedLevel = Math.min(audioLevel / 60, 1);
      const barHeight = Math.max(
        4,
        Math.sin((i / barCount) * Math.PI) * normalizedLevel * 48 +
          Math.random() * normalizedLevel * 8,
      );
      const isActive = normalizedLevel > 0.15;
      bars.push(
        <div
          key={i}
          className="rounded-full transition-all duration-75"
          style={{
            width: "2px",
            height: `${barHeight}px`,
            backgroundColor: isActive
              ? audioLevel >= SPEECH_THRESHOLD ? "#fff" : "#71717a"
              : "#27272a",
            opacity: isActive ? 0.9 : 0.3,
          }}
        />,
      );
    }
    return bars;
  };

  const isHUDMode = status === "running" || status === "waiting";

  // ═══════════════════════════════════════════════════
  // FULLSCREEN SPLIT LAYOUT — Voice Interview + Code
  // ═══════════════════════════════════════════════════
  if (isHUDMode) {
    return (
      <div className="fixed inset-0 w-screen h-screen z-50 bg-black text-white flex flex-col overflow-hidden font-sans">
        <audio ref={audioRef} autoPlay />

        {/* ── TOP BAR ── */}
        <header className="flex items-center justify-between px-4 h-11 border-b border-[#1a1a1a] shrink-0 bg-[#0a0a0a]">
          <div className="flex items-center gap-2.5">
            <Link
              to="/"
              onClick={cleanUpWebRTC}
              className="p-1 rounded border border-[#262626] hover:bg-[#1a1a1a] text-zinc-500 hover:text-white transition-colors"
            >
              <ArrowLeft className="h-3 w-3" />
            </Link>
            <div className="h-4 w-px bg-[#262626]" />
            <span className="text-xs font-medium text-zinc-300 tracking-tight">Interview Studio</span>
            <span className="text-[9px] font-mono text-zinc-600">#{id?.slice(-8)}</span>
          </div>

          {/* Mode Switcher Toggle */}
          <div className="flex items-center p-0.5 bg-[#111] border border-[#222] rounded-lg">
            <button
              onClick={() => navigate(`/interview/${id}`)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-medium bg-white text-black shadow-sm font-semibold transition-all cursor-pointer"
            >
              <Mic className="h-3 w-3" />
              Voice AI
            </button>
            <button
              onClick={() => navigate(`/coding/${id}`)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-medium text-zinc-400 hover:text-white transition-all cursor-pointer"
            >
              <Code2 className="h-3 w-3" />
              Code Sandbox
            </button>
          </div>

          <div className="flex items-center gap-2">
            {status === "waiting" && (
              <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-[#111] border border-[#262626] text-zinc-500 flex items-center gap-1.5 animate-pulse">
                <span className="w-1 h-1 rounded-full bg-zinc-400" />
                Listening
              </span>
            )}
            {status === "running" && (
              <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-[#111] border border-[#262626] text-white flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                Live
              </span>
            )}
            {warnings > 0 && (
              <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-[#111] border border-[#262626] text-zinc-400">
                ⚠ {warnings}/3
              </span>
            )}
            <ThemeToggle />
            <button
              onClick={handleStopInterview}
              disabled={isLoading}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-medium bg-[#111] hover:bg-[#1a1a1a] text-zinc-400 hover:text-white border border-[#262626] transition-colors cursor-pointer disabled:opacity-50"
            >
              {isLoading ? <RefreshCw className="h-2.5 w-2.5 animate-spin" /> : <Square className="h-2.5 w-2.5" />}
              End
            </button>
          </div>
        </header>



        {/* ── MAIN REALTIME VOICE INTERVIEW STAGE ── */}
        <div className="flex-1 flex flex-col items-center justify-center relative overflow-hidden bg-black p-4 md:p-6">
          <div className="w-full max-w-2xl flex flex-col h-full justify-between py-4">

            {/* AI Avatar / Voice Visualizer Header */}
            <div className="flex flex-col items-center justify-center gap-4 py-6">
              <div
                className="w-24 h-24 rounded-full flex items-center justify-center transition-all duration-300 relative shadow-2xl"
                style={{
                  backgroundColor:
                    status === "running"
                      ? "rgba(255,255,255,0.08)"
                      : audioLevel >= SPEECH_THRESHOLD
                      ? "rgba(255,255,255,0.12)"
                      : "rgba(255,255,255,0.03)",
                  border: `1px solid ${
                    status === "running"
                      ? "rgba(255,255,255,0.3)"
                      : audioLevel >= SPEECH_THRESHOLD
                      ? "rgba(255,255,255,0.25)"
                      : "rgba(255,255,255,0.08)"
                  }`,
                }}
              >
                <Mic className="h-10 w-10 text-white" />
                {status === "running" && (
                  <span className="absolute inset-0 rounded-full border border-white/20 animate-ping" />
                )}
              </div>

              {/* Audio waveform bars */}
              <div className="flex items-center gap-[3px] h-10">
                {renderAudioBars()}
              </div>

              {/* Dynamic Status Title */}
              <div className="text-center space-y-1">
                <p className="text-base font-medium text-white tracking-tight">
                  {status === "waiting"
                    ? audioLevel >= SPEECH_THRESHOLD
                      ? "Voice detected — starting interview..."
                      : "Say something to begin"
                    : "AI Technical Interviewer"}
                </p>
                <p className="text-xs text-zinc-500 font-mono">
                  {status === "waiting"
                    ? "Speak into your microphone or click Begin Now"
                    : "Listening & speaking in real-time"}
                </p>
              </div>

              {status === "waiting" && (
                <button
                  onClick={beginInterview}
                  disabled={isLoading}
                  className="flex items-center gap-2 px-5 py-2.5 bg-white text-black text-xs font-medium rounded-lg hover:bg-zinc-200 transition-colors cursor-pointer disabled:opacity-50 mt-2"
                >
                  {isLoading ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5 fill-black" />
                  )}
                  Begin Interview Now
                </button>
              )}
            </div>

            {/* Transcript Log Box */}
            <div className="flex-1 min-h-[220px] max-h-[360px] bg-[#0a0a0a] border border-[#1a1a1a] rounded-xl flex flex-col overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#1a1a1a] bg-[#111]">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-3.5 w-3.5 text-zinc-500" />
                  <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
                    Live Dialogue Transcript
                  </span>
                </div>
                <span className="text-[9px] font-mono text-zinc-600 px-2 py-0.5 rounded bg-black border border-[#1a1a1a]">
                  Auto-synced
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-zinc-600 gap-2">
                    <Volume2 className="h-5 w-5 stroke-[1.5]" />
                    <p className="text-xs font-mono">Dialogue will stream here in real time...</p>
                  </div>
                ) : (
                  messages.map((m, idx) => (
                    <div
                      key={idx}
                      className={`flex flex-col max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        m.role === "user"
                          ? "self-end bg-[#161616] border border-[#262626] text-white"
                          : "self-start bg-[#0a0a0a] border border-[#1a1a1a] text-zinc-300"
                      }`}
                    >
                      <span className="text-[8px] font-mono uppercase text-zinc-600 mb-1">
                        {m.role === "user" ? "You" : "AI Interviewer"}
                      </span>
                      <p className="whitespace-pre-wrap">{m.text}</p>
                    </div>
                  ))
                )}
                <div ref={messagesEndRef} />
              </div>
            </div>

          </div>
        </div>


        {/* ── Floating Webcam ── */}
        {localStream && (
          <div className="fixed bottom-3 left-3 w-32 h-24 rounded-lg overflow-hidden border border-[#262626] z-40 bg-black shadow-xl">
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
            <div className="absolute top-1 left-1 px-1 py-0.5 rounded bg-black/70 text-[7px] font-mono text-zinc-400 flex items-center gap-1">
              <span className="w-1 h-1 rounded-full bg-white animate-pulse" />
              You
            </div>
          </div>
        )}

        {/* ── Fullscreen Overlay / Violation Prompt ── */}
        {(isViolating || !isFullscreen) && (
          <div
            onClick={enterFullscreen}
            className="fixed inset-0 bg-black/90 backdrop-blur-md flex items-center justify-center z-[100] cursor-pointer"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-[#0a0a0a] rounded-xl border border-[#262626] p-6 max-w-sm w-full mx-4 flex flex-col items-center text-center gap-4 shadow-2xl"
            >
              <div className="w-12 h-12 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
                <ShieldAlert className="h-6 w-6 text-white" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white mb-1">
                  Full Screen Required
                </h3>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Screen share approved! Click below or tap anywhere on screen to enter full screen and proceed.
                </p>
                {warnings > 0 && (
                  <span className="inline-block text-[9px] font-mono text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded px-2 py-0.5 mt-2">
                    ⚠ {warnings}/3 Proctoring Warning(s)
                  </span>
                )}
              </div>
              <div className="flex flex-col gap-2 w-full">
                <button
                  onClick={enterFullscreen}
                  className="w-full py-2.5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors cursor-pointer"
                >
                  Enter Fullscreen Mode
                </button>
                <button
                  onClick={handleStopInterview}
                  className="w-full py-2 rounded-lg bg-[#111] text-zinc-400 hover:text-white border border-[#262626] text-[11px] transition-colors cursor-pointer"
                >
                  End Session
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ═══════════════════════════════════════
  // IDLE — Setup Checklist
  // ═══════════════════════════════════════
  if (status === "idle") {
    return (
      <div className="w-full max-w-lg mx-auto px-4 py-10 font-sans">
        <audio ref={audioRef} autoPlay />
        <div className="bg-[#0a0a0a] border border-[#1a1a1a] rounded-xl overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#1a1a1a]">
            <div className="flex items-center gap-3">
              <Link to="/" onClick={cleanUpWebRTC} className="p-1.5 rounded-lg border border-[#262626] hover:bg-[#1a1a1a] text-zinc-500 hover:text-white transition-colors">
                <ArrowLeft className="h-3.5 w-3.5" />
              </Link>
              <div>
                <h2 className="text-sm font-medium text-white tracking-tight">Interview Studio</h2>
                <p className="text-[9px] font-mono text-zinc-600">Session {id?.slice(-8)}</p>
              </div>
            </div>
            <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-[#111] border border-[#1a1a1a] text-zinc-600">Ready</span>
          </div>

          {/* Steps */}
          <div className="px-5 py-5 space-y-2">
            <p className="text-[10px] font-mono text-zinc-600 uppercase tracking-wider mb-3">Pre-flight</p>
            {[
              { n: "01", title: "Camera & Mic", desc: "Grant browser access" },
              { n: "02", title: "Screen Share", desc: "Select entire screen for proctoring" },
              { n: "03", title: "Fullscreen", desc: "Auto-enters after share approval" },
              { n: "04", title: "Voice Start", desc: "Speak to trigger interview automatically", hl: true },
              { n: "05", title: "AI Interview + Code", desc: "Split-screen: voice interview on left, code sandbox on right" },
            ].map((s) => (
              <div key={s.n} className={`flex gap-3 items-start p-2.5 rounded-lg border transition-colors ${s.hl ? "bg-[#111] border-[#262626]" : "border-[#141414] hover:border-[#1a1a1a]"}`}>
                <span className="w-5 h-5 rounded bg-[#161616] border border-[#222] text-[9px] font-mono text-zinc-500 flex items-center justify-center shrink-0 mt-0.5">{s.n}</span>
                <div>
                  <p className="text-[11px] font-medium text-white">{s.title}</p>
                  <p className="text-[10px] text-zinc-500 mt-0.5">{s.desc}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Note + Action */}
          <div className="px-5 pb-5 space-y-2.5">
            <div className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-[#111] border border-[#1a1a1a]">
              <Terminal className="h-3 w-3 text-zinc-600 shrink-0" />
              <p className="text-[10px] text-zinc-500"><span className="text-zinc-400">Tip:</span> Stable connection required. Proctored session.</p>
            </div>
            <button
              onClick={handleStartInterview}
              disabled={isLoading}
              className="w-full flex items-center justify-center gap-2 bg-white text-black font-medium py-2.5 rounded-lg hover:bg-zinc-200 transition-colors cursor-pointer disabled:opacity-50 text-xs"
            >
              {isLoading ? <><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Initializing...</> : <><Play className="h-3.5 w-3.5 fill-black" /> Launch Interview</>}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════
  // COMPLETED
  // ═══════════════════════════════════════
  if (status === "completed") {
    return (
      <div className="w-full max-w-lg mx-auto px-4 py-10 font-sans">
        <audio ref={audioRef} autoPlay />
        <div className="bg-[#0a0a0a] border border-[#1a1a1a] rounded-xl overflow-hidden">
          <div className="flex flex-col items-center p-6 text-center border-b border-[#1a1a1a]">
            <div className="w-10 h-10 bg-[#111] border border-[#222] rounded-full flex items-center justify-center mb-2">
              <CheckCircle2 className="h-5 w-5 text-white" />
            </div>
            <h3 className="text-sm font-medium text-white">Session Complete</h3>
            <p className="text-[10px] font-mono text-zinc-500 mt-1">Redirecting to results...</p>
          </div>
          <div className="p-5 space-y-3">
            <h4 className="text-[9px] font-mono text-zinc-600 uppercase tracking-wider flex items-center gap-1.5">
              <MessageSquare className="h-3 w-3" /> Transcript ({dbMessages.length})
            </h4>
            <div className="flex flex-col gap-1.5 max-h-[200px] overflow-y-auto border border-[#1a1a1a] rounded-lg p-2.5 bg-black">
              {dbMessages.length === 0 ? (
                <p className="text-[10px] text-zinc-600 font-mono text-center py-4">No exchanges.</p>
              ) : (
                dbMessages.map((m) => (
                  <div key={m.id} className={`flex flex-col max-w-[85%] rounded-lg px-2 py-1.5 border text-[11px] ${m.role === "user" ? "self-end bg-[#111] border-[#222] text-white" : "self-start bg-[#0a0a0a] border-[#1a1a1a] text-zinc-400"}`}>
                    <span className="text-[7px] font-mono uppercase text-zinc-600">{m.role === "user" ? "You" : "AI"}</span>
                    <p className="whitespace-pre-wrap">{m.text}</p>
                  </div>
                ))
              )}
            </div>
          </div>
          <div className="flex gap-2 px-5 pb-5">
            <button onClick={resetSession} className="flex-1 py-2 text-[11px] text-zinc-500 bg-[#111] border border-[#1a1a1a] rounded-lg hover:text-white transition-colors cursor-pointer">Restart</button>
            <Link to="/" className="flex-1 py-2 text-[11px] text-black bg-white rounded-lg hover:bg-zinc-200 transition-colors cursor-pointer text-center">Home</Link>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
