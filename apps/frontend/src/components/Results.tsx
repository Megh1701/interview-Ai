import React, { useEffect, useState, useRef } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { BACKEND_URL } from "@/lib/config";
import {
  Award,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  MessageSquare,
  RefreshCw,
  Home,
  Star,
  Activity,
  FileText,
  ChevronDown,
  ChevronUp,
  Mic,
  Target,
  TrendingUp,
  Sparkles,
  BarChart3,
  Lightbulb,
  ArrowUpRight,
} from "lucide-react";

interface ResultData {
  id: string;
  overallScore: number;
  technicalScore: number;
  communicationScore: number;
  strengths: string[];
  weaknesses: string[];
  feedback: string;
  sessionId: string;
  createdAt: string;
}

interface Message {
  id: string;
  role: string;
  text: string;
  createdAt: string;
}

interface ScoreReasons {
  overall: string;
  technical: string;
  communication: string;
  generalAssessment: string;
  improvementPlan: string[];
}

// Parse the structured feedback into per-score reasons
function parseScoreReasons(feedback: string): ScoreReasons {
  const result: ScoreReasons = {
    overall: "",
    technical: "",
    communication: "",
    generalAssessment: "",
    improvementPlan: [],
  };

  if (!feedback) return result;

  const overallMatch = feedback.match(
    /### Overall Score Reason\n([\s\S]*?)(?=###|$)/,
  );
  if (overallMatch) {
    result.overall = overallMatch[1]!.trim();
  }

  const technicalMatch = feedback.match(
    /### Technical Score Reason\n([\s\S]*?)(?=###|$)/,
  );
  if (technicalMatch) {
    result.technical = technicalMatch[1]!.trim();
  }

  const communicationMatch = feedback.match(
    /### Voice Confidence Score Reason\n([\s\S]*?)(?=###|$)/,
  );
  if (communicationMatch) {
    result.communication = communicationMatch[1]!.trim();
  }

  const assessmentMatch = feedback.match(
    /### General Assessment\n([\s\S]*?)(?=### Improvement Plan|$)/,
  );
  if (assessmentMatch) {
    result.generalAssessment = assessmentMatch[1]!.trim();
  } else {
    const hasStructured =
      feedback.includes("### Overall Score Reason") ||
      feedback.includes("### Technical Score Reason") ||
      feedback.includes("### Voice Confidence Score Reason");
    if (!hasStructured) {
      const parts = feedback.split("### Improvement Plan");
      result.generalAssessment = parts[0]?.trim() || "";
    }
  }

  const planMatch = feedback.match(/### Improvement Plan\n([\s\S]*?)$/);
  if (planMatch) {
    result.improvementPlan = planMatch[1]!
      .split("\n")
      .map((line) => line.replace(/^-\s+/, "").trim())
      .filter((line) => line.length > 0);
  }

  return result;
}

// Score color utility
function getScoreColor(score: number): { text: string; bg: string; border: string; glow: string; ring: string } {
  if (score >= 8) return { text: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/20", glow: "shadow-emerald-500/5", ring: "#34d399" };
  if (score >= 6) return { text: "text-amber-400", bg: "bg-amber-500/10", border: "border-amber-500/20", glow: "shadow-amber-500/5", ring: "#fbbf24" };
  if (score >= 4) return { text: "text-orange-400", bg: "bg-orange-500/10", border: "border-orange-500/20", glow: "shadow-orange-500/5", ring: "#fb923c" };
  return { text: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/20", glow: "shadow-red-500/5", ring: "#f87171" };
}

function getScoreLabel(score: number): string {
  if (score >= 9) return "Exceptional";
  if (score >= 8) return "Strong";
  if (score >= 6) return "Competent";
  if (score >= 4) return "Developing";
  if (score >= 2) return "Needs Work";
  return "Critical";
}

// Animated counter hook
function useAnimatedCounter(target: number, duration: number = 1200, delay: number = 0): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    const timeout = setTimeout(() => {
      const start = performance.now();
      const animate = (now: number) => {
        const elapsed = now - start;
        const progress = Math.min(elapsed / duration, 1);
        // ease-out cubic
        const eased = 1 - Math.pow(1 - progress, 3);
        setValue(Math.round(eased * target * 10) / 10);
        if (progress < 1) requestAnimationFrame(animate);
      };
      requestAnimationFrame(animate);
    }, delay);
    return () => clearTimeout(timeout);
  }, [target, duration, delay]);
  return value;
}

// Animated circular ring
function ScoreRing({ score, size = 120, strokeWidth = 7, delay = 0 }: { score: number; size?: number; strokeWidth?: number; delay?: number }) {
  const [progress, setProgress] = useState(0);
  const colors = getScoreColor(score);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const animatedScore = useAnimatedCounter(score, 1200, delay);

  useEffect(() => {
    const timeout = setTimeout(() => {
      setProgress(score / 10);
    }, delay + 100);
    return () => clearTimeout(timeout);
  }, [score, delay]);

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg className="w-full h-full transform -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          className="stroke-[#1a1a1a]"
          strokeWidth={strokeWidth}
          fill="transparent"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={colors.ring}
          strokeWidth={strokeWidth}
          fill="transparent"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - progress)}
          strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 1.2s cubic-bezier(0.4, 0, 0.2, 1)", filter: `drop-shadow(0 0 6px ${colors.ring}40)` }}
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className={`text-3xl font-bold tracking-tight leading-none ${colors.text}`}>
          {Math.round(animatedScore)}
        </span>
        <span className="text-[9px] text-zinc-500 font-mono uppercase mt-1">
          out of 10
        </span>
      </div>
    </div>
  );
}

export const Results = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [restarting, setRestarting] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [result, setResult] = useState<ResultData | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showLogs, setShowLogs] = useState(false);
  const [mounted, setMounted] = useState(false);

  const [expandedScores, setExpandedScores] = useState<{
    overall: boolean;
    technical: boolean;
    communication: boolean;
  }>({
    overall: false,
    technical: false,
    communication: false,
  });

  const toggleScore = (key: "overall" | "technical" | "communication") => {
    setExpandedScores((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const loadingSteps = [
    "Retrieving voice interview transcript...",
    "Correlating resume details and GitHub repositories...",
    "Running AI evaluation and scoring with Ollama Qwen...",
    "Analyzing voice confidence and communication patterns...",
    "Structuring feedback report and final assessment...",
  ];

  useEffect(() => {
    if (!loading) return;
    const interval = setInterval(() => {
      setLoadingStep((prev) =>
        prev < loadingSteps.length - 1 ? prev + 1 : prev,
      );
    }, 4500);
    return () => clearInterval(interval);
  }, [loading]);

  useEffect(() => {
    if (!loading && result) {
      setTimeout(() => setMounted(true), 100);
    }
  }, [loading, result]);

  const handleRetake = async () => {
    if (!id) return;
    try {
      setRestarting(true);
      const res = await fetch(
        `${BACKEND_URL}/api/v1/Interviewsession/${id}/restart`,
        {
          method: "POST",
        },
      );
      if (res.ok) {
        const data = await res.json();
        navigate(`/interview/${data.id}`);
      } else {
        throw new Error("Failed to restart interview session");
      }
    } catch (err) {
      console.error(err);
      alert("Failed to clone and start a new interview session.");
    } finally {
      setRestarting(false);
    }
  };

  useEffect(() => {
    const fetchAndAnalyze = async () => {
      if (!id) return;
      try {
        setLoading(true);
        setError(null);

        const analyzeRes = await fetch(
          `${BACKEND_URL}/api/v1/Interviewsession/${id}/analyze`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
          },
        );

        if (!analyzeRes.ok) {
          throw new Error("Failed to analyze interview result");
        }

        const data = await analyzeRes.json();
        setResult(data.result);

        const msgsRes = await fetch(
          `${BACKEND_URL}/api/v1/Interviewsession/${id}/messages`,
        );
        if (msgsRes.ok) {
          const msgsData = await msgsRes.json();
          setMessages(msgsData.messages || []);
        }
      } catch (err: any) {
        console.error(err);
        setError(
          err.message ||
          "An unexpected error occurred during results analysis.",
        );
      } finally {
        setLoading(false);
      }
    };

    fetchAndAnalyze();
  }, [id]);

  // ─── LOADING STATE ───
  if (loading) {
    return (
      <div className="w-full max-w-xl bg-[#0a0a0a] border border-[#1a1a1a] rounded-2xl p-10 flex flex-col items-center justify-center gap-7 relative z-10 text-center animate-in fade-in zoom-in-95 duration-300">
        <div className="relative w-24 h-24 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full border-2 border-[#1a1a1a] border-t-white animate-spin" />
          <Activity className="h-8 w-8 text-white animate-pulse" />
        </div>

        <div className="space-y-2.5">
          <h3 className="text-xl font-semibold tracking-tight text-white">
            Evaluating Performance
          </h3>
          <p className="text-xs text-zinc-400 font-mono animate-pulse min-h-[20px] max-w-sm mx-auto">
            {loadingSteps[loadingStep]}
          </p>
        </div>

        <div className="w-full max-w-xs bg-[#141414] border border-[#1a1a1a] h-1.5 rounded-full overflow-hidden">
          <div
            className="bg-white h-full rounded-full transition-all duration-1000 ease-out"
            style={{
              width: `${((loadingStep + 1) / loadingSteps.length) * 100}%`,
            }}
          />
        </div>
        <p className="text-[11px] text-zinc-600 font-mono">
          Vercel AI Engine • Evaluating audio transcript & repository metrics
        </p>
      </div>
    );
  }

  // ─── ERROR STATE ───
  if (error || !result) {
    return (
      <div className="w-full max-w-lg bg-[#0a0a0a] border border-[#1a1a1a] rounded-2xl p-8 flex flex-col items-center justify-center gap-6 relative z-10 text-center">
        <div className="w-14 h-14 bg-red-950/30 text-red-400 border border-red-900/50 rounded-full flex items-center justify-center">
          <AlertTriangle className="h-7 w-7" />
        </div>
        <div className="space-y-2">
          <h3 className="text-xl font-semibold text-white tracking-tight">Analysis Failed</h3>
          <p className="text-xs text-zinc-400 leading-relaxed font-mono max-w-sm">
            {error || "Could not retrieve the result report."}
          </p>
        </div>
        <div className="flex gap-3 w-full">
          <Link
            to="/"
            className="flex-1 flex items-center justify-center gap-2 bg-[#141414] hover:bg-[#1a1a1a] text-zinc-300 border border-[#1a1a1a] font-medium py-3 px-5 rounded-xl transition-all duration-200 cursor-pointer text-xs"
          >
            <Home className="h-4 w-4" />
            Home
          </Link>
          <button
            onClick={() => window.location.reload()}
            className="flex-1 flex items-center justify-center gap-2 bg-white hover:bg-zinc-200 text-black font-semibold py-3 px-5 rounded-xl transition-all duration-200 cursor-pointer text-xs"
          >
            <RefreshCw className="h-4 w-4" />
            Retry Analysis
          </button>
        </div>
      </div>
    );
  }

  const scoreReasons = parseScoreReasons(result.feedback);
  const overallColors = getScoreColor(result.overallScore);
  const technicalColors = getScoreColor(result.technicalScore);
  const communicationColors = getScoreColor(result.communicationScore);

  return (
    <div
      className={`w-full max-w-4xl bg-[#0a0a0a] border border-[#1a1a1a] rounded-2xl overflow-hidden flex flex-col relative z-10 font-sans transition-all duration-500 ${mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"}`}
    >
      {/* ═══ HEADER ═══ */}
      <div className="flex flex-col md:flex-row md:items-center justify-between px-6 md:px-8 py-5 border-b border-[#141414] bg-[#080808]">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="p-2 bg-[#111] border border-[#1a1a1a] hover:bg-[#1a1a1a] hover:border-[#333] rounded-lg text-zinc-500 hover:text-white transition-all duration-200"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h2 className="text-lg font-semibold text-white tracking-tight flex items-center gap-2">
              Interview Evaluation Scorecard
              <Award className="h-4 w-4 text-zinc-500" />
            </h2>
            <p className="text-[11px] font-mono text-zinc-600 mt-0.5">
              ID: {result.sessionId}
            </p>
          </div>
        </div>
        <div className="text-[11px] font-mono text-zinc-500 md:text-right mt-2 md:mt-0 flex items-center gap-2 md:justify-end">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#111] border border-[#1a1a1a]">
            Completed:{" "}
            {new Date(result.createdAt).toLocaleDateString(undefined, {
              dateStyle: "medium",
            })}{" "}
            at{" "}
            {new Date(result.createdAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
        </div>
      </div>

      {/* ═══ SCORE CARDS ═══ */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-0 md:gap-0 border-b border-[#141414]">

        {/* Overall Score */}
        <div className="flex flex-col border-b md:border-b-0 md:border-r border-[#141414]">
          <div className="flex-1 p-6 flex flex-col items-center justify-center gap-3">
            <div className="flex items-center gap-1.5 mb-1">
              <Target className="h-3.5 w-3.5 text-zinc-400" />
              <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
                Overall Rating
              </span>
            </div>
            <ScoreRing score={result.overallScore} size={130} delay={200} />
            <div className="flex flex-col items-center gap-1">
              <span className={`text-[10px] font-mono ${overallColors.text} px-2 py-0.5 rounded-full ${overallColors.bg} ${overallColors.border} border`}>
                {getScoreLabel(result.overallScore)}
              </span>
            </div>
          </div>
          {scoreReasons.overall && (
            <div className="border-t border-[#141414]">
              <button
                onClick={() => toggleScore("overall")}
                className="w-full flex items-center justify-between px-5 py-2.5 text-[11px] font-mono cursor-pointer transition-all duration-200 text-zinc-500 hover:text-white hover:bg-[#111]"
              >
                <span className="flex items-center gap-1.5">
                  <BarChart3 className="h-3 w-3" />
                  Score Breakdown
                </span>
                {expandedScores.overall ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              <div
                className="overflow-hidden transition-all duration-300 ease-in-out"
                style={{ maxHeight: expandedScores.overall ? "400px" : "0px", opacity: expandedScores.overall ? 1 : 0 }}
              >
                <div className="px-5 py-3.5 text-xs text-zinc-300 leading-relaxed bg-[#080808] border-t border-[#111] font-sans">
                  {scoreReasons.overall}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Technical Score */}
        <div className="flex flex-col border-b md:border-b-0 md:border-r border-[#141414]">
          <div className="flex-1 p-6 flex flex-col items-center justify-center gap-3">
            <div className="flex items-center gap-1.5 mb-1">
              <BookOpen className="h-3.5 w-3.5 text-zinc-400" />
              <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
                Technical Depth
              </span>
            </div>
            <ScoreRing score={result.technicalScore} size={130} delay={400} />
            <div className="flex flex-col items-center gap-1">
              <span className={`text-[10px] font-mono ${technicalColors.text} px-2 py-0.5 rounded-full ${technicalColors.bg} ${technicalColors.border} border`}>
                {getScoreLabel(result.technicalScore)}
              </span>
            </div>
          </div>
          {scoreReasons.technical && (
            <div className="border-t border-[#141414]">
              <button
                onClick={() => toggleScore("technical")}
                className="w-full flex items-center justify-between px-5 py-2.5 text-[11px] font-mono cursor-pointer transition-all duration-200 text-zinc-500 hover:text-white hover:bg-[#111]"
              >
                <span className="flex items-center gap-1.5">
                  <BarChart3 className="h-3 w-3" />
                  Score Breakdown
                </span>
                {expandedScores.technical ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              <div
                className="overflow-hidden transition-all duration-300 ease-in-out"
                style={{ maxHeight: expandedScores.technical ? "400px" : "0px", opacity: expandedScores.technical ? 1 : 0 }}
              >
                <div className="px-5 py-3.5 text-xs text-zinc-300 leading-relaxed bg-[#080808] border-t border-[#111] font-sans">
                  {scoreReasons.technical}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Communication / Voice Score */}
        <div className="flex flex-col">
          <div className="flex-1 p-6 flex flex-col items-center justify-center gap-3">
            <div className="flex items-center gap-1.5 mb-1">
              <Mic className="h-3.5 w-3.5 text-zinc-400" />
              <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
                Voice Confidence
              </span>
            </div>
            <ScoreRing score={result.communicationScore} size={130} delay={600} />
            <div className="flex flex-col items-center gap-1">
              <span className={`text-[10px] font-mono ${communicationColors.text} px-2 py-0.5 rounded-full ${communicationColors.bg} ${communicationColors.border} border`}>
                {getScoreLabel(result.communicationScore)}
              </span>
            </div>
          </div>
          {scoreReasons.communication && (
            <div className="border-t border-[#141414]">
              <button
                onClick={() => toggleScore("communication")}
                className="w-full flex items-center justify-between px-5 py-2.5 text-[11px] font-mono cursor-pointer transition-all duration-200 text-zinc-500 hover:text-white hover:bg-[#111]"
              >
                <span className="flex items-center gap-1.5">
                  <BarChart3 className="h-3 w-3" />
                  Score Breakdown
                </span>
                {expandedScores.communication ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              <div
                className="overflow-hidden transition-all duration-300 ease-in-out"
                style={{ maxHeight: expandedScores.communication ? "400px" : "0px", opacity: expandedScores.communication ? 1 : 0 }}
              >
                <div className="px-5 py-3.5 text-xs text-zinc-300 leading-relaxed bg-[#080808] border-t border-[#111] font-sans">
                  {scoreReasons.communication}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ═══ EVALUATOR SUMMARY ═══ */}
      <div className="px-6 md:px-8 py-6 border-b border-[#141414]">
        <div className="bg-[#0d0d0d] border border-[#1a1a1a] rounded-xl p-5 md:p-6">
          <h4 className="text-xs font-mono text-zinc-400 uppercase tracking-wider mb-4 flex items-center gap-2">
            <FileText className="h-4 w-4 text-zinc-500" />
            Evaluator Summary & Assessment
          </h4>
          <p className="text-zinc-300 text-[13px] leading-[1.7] whitespace-pre-line font-sans">
            {scoreReasons.generalAssessment || "No general feedback was provided."}
          </p>
        </div>
      </div>

      {/* ═══ STRENGTHS & WEAKNESSES ═══ */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-0 border-b border-[#141414]">
        {/* Strengths */}
        <div className="px-6 md:px-8 py-6 md:border-r border-b md:border-b-0 border-[#141414]">
          <h4 className="text-xs font-mono text-zinc-300 uppercase tracking-wider mb-4 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            Key Strengths
            <span className="ml-auto text-[9px] font-mono text-emerald-500/80 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
              VERIFIED
            </span>
          </h4>
          <ul className="space-y-3">
            {Array.isArray(result.strengths) && result.strengths.length > 0 ? (
              result.strengths.map((str, idx) => (
                <li
                  key={idx}
                  className="flex gap-3 items-start text-[13px] text-zinc-300 leading-relaxed"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 mt-2" />
                  {str}
                </li>
              ))
            ) : (
              <li className="text-xs text-zinc-600 italic font-mono">
                No specific strengths recorded.
              </li>
            )}
          </ul>
        </div>

        {/* Weaknesses */}
        <div className="px-6 md:px-8 py-6">
          <h4 className="text-xs font-mono text-zinc-300 uppercase tracking-wider mb-4 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            Areas to Improve
            <span className="ml-auto text-[9px] font-mono text-amber-500/80 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
              ACTIONABLE
            </span>
          </h4>
          <ul className="space-y-3">
            {Array.isArray(result.weaknesses) &&
              result.weaknesses.length > 0 ? (
              result.weaknesses.map((weak, idx) => (
                <li
                  key={idx}
                  className="flex gap-3 items-start text-[13px] text-zinc-300 leading-relaxed"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0 mt-2" />
                  {weak}
                </li>
              ))
            ) : (
              <li className="text-xs text-zinc-600 italic font-mono">
                No developmental areas recorded.
              </li>
            )}
          </ul>
        </div>
      </div>

      {/* ═══ IMPROVEMENT PLAN ═══ */}
      {scoreReasons.improvementPlan.length > 0 && (
        <div className="px-6 md:px-8 py-6 border-b border-[#141414]">
          <h4 className="text-xs font-mono text-zinc-300 uppercase tracking-wider mb-5 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-sky-500" />
            Recommended Roadmap
          </h4>
          <div className="flex flex-col gap-3">
            {scoreReasons.improvementPlan.map((step, idx) => (
              <div
                key={idx}
                className="flex gap-3.5 items-start group"
              >
                <span className="flex items-center justify-center w-6 h-6 rounded-md bg-[#111] border border-[#1a1a1a] text-zinc-400 text-[10px] font-mono shrink-0 mt-0.5 group-hover:bg-[#1a1a1a] group-hover:text-white group-hover:border-[#333] transition-all duration-200">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <p className="text-zinc-300 text-[13px] leading-relaxed">{step}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ═══ SESSION TRANSCRIPT ═══ */}
      <div className="border-b border-[#141414]">
        <button
          onClick={() => setShowLogs(!showLogs)}
          className="w-full flex items-center justify-between px-6 md:px-8 py-4 hover:bg-[#0d0d0d] transition-colors text-zinc-400 text-left font-mono text-xs cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <MessageSquare className="h-4 w-4 text-zinc-500" />
            Session Transcript Logs
            <span className="text-[10px] text-zinc-600 bg-[#111] border border-[#1a1a1a] px-2 py-0.5 rounded-full">
              {messages.length} exchanges
            </span>
          </span>
          <span className="text-zinc-600 text-[10px] font-mono px-2 py-0.5 rounded bg-[#111] border border-[#1a1a1a]">
            {showLogs ? "COLLAPSE" : "EXPAND"}
          </span>
        </button>

        <div
          className="overflow-hidden transition-all duration-300"
          style={{ maxHeight: showLogs ? "400px" : "0px" }}
        >
          <div className="px-6 md:px-8 pb-5 flex flex-col gap-3 max-h-[320px] overflow-y-auto">
            {messages.length === 0 ? (
              <p className="text-xs text-zinc-600 font-mono text-center py-6">
                No conversational transcript recorded in this session.
              </p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col max-w-[85%] rounded-xl p-3.5 border text-xs leading-relaxed ${m.role === "user"
                    ? "self-end bg-[#111] border-[#222] text-white"
                    : "self-start bg-[#080808] border-[#1a1a1a] text-zinc-300"
                    }`}
                >
                  <div className="flex items-center gap-2 mb-1.5 justify-between">
                    <span
                      className={`text-[9px] font-mono uppercase tracking-wider ${m.role === "user" ? "text-zinc-400" : "text-zinc-600"
                        }`}
                    >
                      {m.role === "user" ? "Candidate" : "Interviewer AI"}
                    </span>
                    <span className="text-[9px] font-mono text-zinc-600">
                      {new Date(m.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap">{m.text}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ═══ ACTIONS ═══ */}
      <div className="flex flex-col sm:flex-row gap-3 px-6 md:px-8 py-5 bg-[#080808]">
        <Link
          to="/"
          className="flex-1 flex items-center justify-center gap-2 bg-[#111] hover:bg-[#1a1a1a] text-zinc-400 hover:text-white border border-[#1a1a1a] hover:border-[#333] font-medium py-3 px-5 rounded-xl transition-all duration-200 cursor-pointer text-xs"
        >
          <Home className="h-4 w-4" />
          Dashboard
        </Link>
        <button
          onClick={handleRetake}
          disabled={restarting}
          className="flex-1 flex items-center justify-center gap-2 bg-white hover:bg-zinc-200 text-black font-semibold py-3 px-5 rounded-xl transition-all duration-200 cursor-pointer text-xs disabled:opacity-50"
        >
          {restarting ? (
            <RefreshCw className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          Retake Interview
        </button>
      </div>
    </div>
  );
};
