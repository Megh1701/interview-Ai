import React, { useEffect, useState } from "react";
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

  const loadingSteps = [
    "Retrieving voice interview transcript...",
    "Correlating resume details and GitHub repositories...",
    "Running AI evaluation and scoring with Ollama Qwen...",
    "Structuring feedback report and final assessment...",
  ];

  // Rotate loading steps for visual appeal while backend is calculating
  useEffect(() => {
    if (!loading) return;
    const interval = setInterval(() => {
      setLoadingStep((prev) =>
        prev < loadingSteps.length - 1 ? prev + 1 : prev,
      );
    }, 4500);
    return () => clearInterval(interval);
  }, [loading]);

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

        // 1. Trigger or retrieve analysis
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

        // 2. Fetch transcript messages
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

  if (loading) {
    return (
      <div className="w-full max-w-xl bg-white border border-slate-200/80 shadow-2xl rounded-3xl p-8 flex flex-col items-center justify-center gap-6 relative z-10 text-center animate-in fade-in zoom-in-95 duration-300">
        <div className="relative w-24 h-24 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full border-4 border-slate-100 border-t-slate-900 animate-spin" />
          <Activity className="h-8 w-8 text-slate-800 animate-pulse" />
        </div>

        <div className="space-y-2">
          <h3 className="text-xl font-bold text-slate-800">
            Analyzing Performance
          </h3>
          <p className="text-sm text-slate-500 font-medium animate-pulse min-h-[20px]">
            {loadingSteps[loadingStep]}
          </p>
        </div>

        <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
          <div
            className="bg-slate-900 h-full rounded-full transition-all duration-1000 ease-out"
            style={{
              width: `${((loadingStep + 1) / loadingSteps.length) * 100}%`,
            }}
          />
        </div>
        <p className="text-xs text-slate-400">
          This may take a moment depending on Ollama's local response time.
        </p>
      </div>
    );
  }

  if (error || !result) {
    return (
      <div className="w-full max-w-lg bg-white border border-slate-200/80 shadow-2xl rounded-3xl p-8 flex flex-col items-center justify-center gap-6 relative z-10 text-center">
        <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center shadow-inner">
          <AlertTriangle className="h-8 w-8" />
        </div>
        <div className="space-y-2">
          <h3 className="text-xl font-bold text-slate-800">Analysis Failed</h3>
          <p className="text-sm text-slate-500 leading-relaxed">
            {error || "Could not retrieve the result report."}
          </p>
        </div>
        <div className="flex gap-4 w-full">
          <Link
            to="/"
            className="flex-1 flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3.5 px-6 rounded-xl transition-all duration-200 cursor-pointer text-sm"
          >
            <Home className="h-4 w-4" />
            Home
          </Link>
          <button
            onClick={() => window.location.reload()}
            className="flex-1 flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-bold py-3.5 px-6 rounded-xl transition-all duration-200 cursor-pointer text-sm"
          >
            <RefreshCw className="h-4 w-4" />
            Retry Analysis
          </button>
        </div>
      </div>
    );
  }

  // Separate improvement plan if it was appended
  const feedbackParts = result.feedback.split("### Improvement Plan");
  const mainFeedback = feedbackParts[0]?.trim();
  const improvementPlanMarkdown = feedbackParts[1]
    ? feedbackParts[1].trim()
    : "";

  // Parse markdown lists
  const parsedImprovementPlan = improvementPlanMarkdown
    .split("\n")
    .map((line) => line.replace(/^-\s+/, "").trim())
    .filter((line) => line.length > 0);

  const getScoreColorClass = (score: number) => {
    if (score >= 8) return "text-emerald-600 bg-emerald-50 border-emerald-200";
    if (score >= 6) return "text-amber-600 bg-amber-50 border-amber-200";
    return "text-rose-600 bg-rose-50 border-rose-200";
  };

  const getScoreStrokeClass = (score: number) => {
    if (score >= 8) return "stroke-emerald-500";
    if (score >= 6) return "stroke-amber-500";
    return "stroke-rose-500";
  };

  return (
    <div className="w-full max-w-3xl bg-white border border-slate-200/80 shadow-2xl rounded-3xl overflow-hidden p-6 md:p-8 flex flex-col gap-8 relative z-10 transition-all duration-300">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-slate-100 pb-5 gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="p-2 hover:bg-slate-100 rounded-full text-slate-500 hover:text-slate-700 transition-colors"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h2 className="text-2xl font-black text-slate-800 tracking-tight flex items-center gap-2">
              Interview Scorecard
              <Award className="h-5 w-5 text-indigo-500" />
            </h2>
            <p className="text-xs font-mono text-slate-400 mt-0.5">
              Session: {result.sessionId}
            </p>
          </div>
        </div>
        <div className="text-xs text-slate-400 font-medium md:text-right">
          Completed:{" "}
          {new Date(result.createdAt).toLocaleDateString(undefined, {
            dateStyle: "medium",
          })}{" "}
          at{" "}
          {new Date(result.createdAt).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </div>
      </div>

      {/* Metrics Section */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Overall Score Circle */}
        <div className="bg-slate-50 border border-slate-100 rounded-2xl p-5 flex flex-col items-center justify-center relative overflow-hidden group hover:shadow-md transition-shadow">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
            Overall Rating
          </span>
          <div className="relative w-28 h-28 flex items-center justify-center">
            <svg className="w-full h-full transform -rotate-90">
              <circle
                cx="56"
                cy="56"
                r="48"
                className="stroke-slate-200/60"
                strokeWidth="8"
                fill="transparent"
              />
              <circle
                cx="56"
                cy="56"
                r="48"
                className={`${getScoreStrokeClass(result.overallScore)} transition-all duration-1000`}
                strokeWidth="8"
                fill="transparent"
                strokeDasharray={2 * Math.PI * 48}
                strokeDashoffset={
                  2 * Math.PI * 48 * (1 - result.overallScore / 10)
                }
                strokeLinecap="round"
              />
            </svg>
            <div className="absolute flex flex-col items-center">
              <span className="text-3xl font-black text-slate-800 leading-none">
                {result.overallScore}
              </span>
              <span className="text-[10px] text-slate-400 font-bold uppercase">
                out of 10
              </span>
            </div>
          </div>
        </div>

        {/* Technical Score */}
        <div className="bg-slate-50 border border-slate-100 rounded-2xl p-5 flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Technical Depth
            </span>
            <BookOpen className="h-4 w-4 text-slate-400" />
          </div>
          <div className="my-3">
            <span className="text-4xl font-black text-slate-800">
              {result.technicalScore}
            </span>
            <span className="text-sm font-semibold text-slate-400">/10</span>
          </div>
          <div className="w-full bg-slate-200/60 h-2 rounded-full overflow-hidden">
            <div
              className="bg-slate-900 h-full rounded-full"
              style={{ width: `${result.technicalScore * 10}%` }}
            />
          </div>
        </div>

        {/* Communication Score */}
        <div className="bg-slate-50 border border-slate-100 rounded-2xl p-5 flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Voice Confidence
            </span>
            <Star className="h-4 w-4 text-slate-400" />
          </div>
          <div className="my-3">
            <span className="text-4xl font-black text-slate-800">
              {result.communicationScore}
            </span>
            <span className="text-sm font-semibold text-slate-400">/10</span>
          </div>
          <div className="w-full bg-slate-200/60 h-2 rounded-full overflow-hidden">
            <div
              className="bg-slate-900 h-full rounded-full"
              style={{ width: `${result.communicationScore * 10}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main Feedback & General Assessment */}
      <div className="border border-slate-100 rounded-2xl p-5 md:p-6 bg-slate-50/30">
        <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-3 flex items-center gap-1.5">
          <FileText className="h-4 w-4 text-slate-500" />
          Evaluator's Feedback & Recommendation
        </h4>
        <p className="text-slate-600 text-sm leading-relaxed whitespace-pre-line">
          {mainFeedback || "No general feedback was provided."}
        </p>
      </div>

      {/* Strengths & Weaknesses Column */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Strengths */}
        <div className="border border-emerald-100 bg-emerald-50/20 rounded-2xl p-5">
          <h4 className="text-sm font-bold text-emerald-800 uppercase tracking-wider mb-4 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Key Strengths
          </h4>
          <ul className="space-y-3">
            {Array.isArray(result.strengths) && result.strengths.length > 0 ? (
              result.strengths.map((str, idx) => (
                <li
                  key={idx}
                  className="flex gap-2.5 items-start text-xs md:text-sm text-slate-700 leading-relaxed"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 mt-2" />
                  {str}
                </li>
              ))
            ) : (
              <li className="text-sm text-slate-400 italic">
                No specific strengths listed.
              </li>
            )}
          </ul>
        </div>

        {/* Weaknesses */}
        <div className="border border-amber-100 bg-amber-50/20 rounded-2xl p-5">
          <h4 className="text-sm font-bold text-amber-800 uppercase tracking-wider mb-4 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Areas to Improve
          </h4>
          <ul className="space-y-3">
            {Array.isArray(result.weaknesses) &&
            result.weaknesses.length > 0 ? (
              result.weaknesses.map((weak, idx) => (
                <li
                  key={idx}
                  className="flex gap-2.5 items-start text-xs md:text-sm text-slate-700 leading-relaxed"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0 mt-2" />
                  {weak}
                </li>
              ))
            ) : (
              <li className="text-sm text-slate-400 italic">
                No developmental areas listed.
              </li>
            )}
          </ul>
        </div>
      </div>

      {/* Improvement Plan (Stepped Layout) */}
      {parsedImprovementPlan.length > 0 && (
        <div className="border border-indigo-100/80 bg-indigo-50/10 rounded-2xl p-5 md:p-6">
          <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-5 flex items-center gap-2">
            <Award className="h-4 w-4 text-indigo-500" />
            Actionable Improvement Plan
          </h4>
          <div className="flex flex-col gap-4">
            {parsedImprovementPlan.map((step, idx) => (
              <div key={idx} className="flex gap-4 items-start">
                <span className="flex items-center justify-center w-6 h-6 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <p className="text-slate-600 text-sm leading-relaxed">{step}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Persisted Dialogue Logs Accordion */}
      <div className="border border-slate-200/60 rounded-2xl overflow-hidden">
        <button
          onClick={() => setShowLogs(!showLogs)}
          className="w-full flex items-center justify-between p-4 bg-slate-50 hover:bg-slate-100/80 transition-colors text-slate-700 text-left font-bold text-sm cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-slate-500" />
            View Complete Dialogue Transcript ({messages.length} exchanges)
          </span>
          <span className="text-slate-400 text-xs font-mono">
            {showLogs ? "Hide" : "Show"}
          </span>
        </button>

        {showLogs && (
          <div className="p-4 border-t border-slate-100 flex flex-col gap-4 max-h-[300px] overflow-y-auto bg-slate-50/30">
            {messages.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-6">
                No conversational exchanges recorded in this session.
              </p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col max-w-[85%] rounded-2xl px-4 py-3 shadow-xs border ${
                    m.role === "user"
                      ? "self-end bg-slate-900 border-slate-900 text-white rounded-tr-none"
                      : "self-start bg-slate-100/80 border-slate-200/50 text-slate-800 rounded-tl-none"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1 justify-between">
                    <span
                      className={`text-[9px] font-bold uppercase tracking-wider ${
                        m.role === "user" ? "text-slate-300" : "text-slate-500"
                      }`}
                    >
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
        )}
      </div>

      {/* Navigation / Actions */}
      <div className="flex flex-col sm:flex-row gap-4 border-t border-slate-100 pt-6 mt-2">
        <Link
          to="/"
          className="flex-1 flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3.5 px-6 rounded-xl transition-all duration-200 cursor-pointer text-sm"
        >
          <Home className="h-4 w-4" />
          Back to Dashboard
        </Link>
        <button
          onClick={handleRetake}
          disabled={restarting}
          className="flex-1 flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-bold py-3.5 px-6 rounded-xl transition-all duration-200 cursor-pointer text-sm text-center disabled:opacity-50"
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
