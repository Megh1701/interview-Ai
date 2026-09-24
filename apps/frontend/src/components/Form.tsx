import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { useState, useRef } from "react";
import { toast } from "sonner";
import { Upload, FileText, X, Code2, CheckCircle2, ArrowRight, GitBranch, Mic, Shield, Terminal, Zap, Braces } from "lucide-react";
import axios from "axios";
import { BACKEND_URL } from "@/lib/config";
import { useNavigate } from "react-router-dom";
import { ThemeToggle } from "../context/ThemeContext";

export function Form() {

  const navigate = useNavigate();

  const [githubUrl, setGithuburl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      if (
        selectedFile.type === "application/pdf" ||
        selectedFile.name.endsWith(".pdf")
      ) {
        setFile(selectedFile);
      } else {
        toast.error("Please upload a PDF file only");
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
      }
    }
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(true);
  }

  function handleDragLeave() {
    setIsDragging(false);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile) {
      if (
        droppedFile.type === "application/pdf" ||
        droppedFile.name.endsWith(".pdf")
      ) {
        setFile(droppedFile);
      } else {
        toast.error("Please upload a PDF file only");
      }
    }
  }

  const [selectedMode, setSelectedMode] = useState<"realtime" | "coding">("realtime");

  async function handleSubmit() {
    if (!githubUrl || !file) {
      toast.error("Please enter both GitHub link and resume PDF");
      return;
    }

    try {
      setIsSubmitting(true);
      const formData = new FormData();

      formData.append("githubUrl", githubUrl);
      formData.append("resume", file);

      const res = await axios.post(`${BACKEND_URL}/api/v1/start`, formData);

      if (res.data.status === "success") {
        toast.success("Assessment session created!");
        if (selectedMode === "realtime") {
          navigate(`/interview/${res.data.id}`);
        } else {
          navigate(`/coding/${res.data.id}`);
        }
      }
    } catch (error: any) {
      console.error(error);
      toast.error(error?.response?.data?.message || "Failed to start assessment session");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="w-full flex flex-col gap-0 relative z-10 font-sans">
      {/* Hero */}
      <div className="flex flex-col items-center text-center gap-4 mb-8 relative">
        <div className="absolute right-0 top-0">
          <ThemeToggle />
        </div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#111] border border-[#222] text-zinc-400 text-[10px] font-mono tracking-wide">
          <Zap className="h-3 w-3 text-white" />
          AI-Powered Assessment Platform
        </div>

        <h1 className="text-4xl md:text-5xl font-semibold text-white tracking-[-0.04em] leading-[1.1]">
          Interview<br />
          <span className="text-zinc-500">Studio</span>
        </h1>
        <p className="text-[13px] text-zinc-500 max-w-sm leading-relaxed">
          Select your interview mode. Tailored to your GitHub repositories and resume profile.
        </p>
      </div>

      {/* Card */}
      <div className="bg-[#0a0a0a] border border-[#1a1a1a] rounded-xl overflow-hidden shadow-2xl">
        <div className="p-5 space-y-4">
          {/* GitHub Input */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider flex items-center gap-1.5">
              <GitBranch className="h-3 w-3" />
              GitHub URL
            </label>
            <Input
              type="url"
              placeholder="https://github.com/username/repo"
              value={githubUrl}
              onChange={(e) => setGithuburl(e.target.value)}
              className="w-full bg-black border-[#1a1a1a] text-white placeholder:text-zinc-700 rounded-lg py-2.5 px-3 focus-visible:ring-1 focus-visible:ring-[#333] focus-visible:border-[#333] text-xs font-mono transition-all"
            />
          </div>

          {/* Resume Dropzone */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider flex items-center gap-1.5">
              <FileText className="h-3 w-3" />
              Resume (PDF)
            </label>
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`flex items-center justify-between border rounded-lg p-3 transition-all cursor-pointer ${
                file
                  ? "border-[#262626] bg-[#111]"
                  : isDragging
                  ? "border-[#333] bg-[#111]"
                  : "border-[#1a1a1a] border-dashed bg-black hover:border-[#262626]"
              }`}
            >
              <div className="flex items-center gap-2.5 overflow-hidden">
                {file ? (
                  <>
                    <div className="p-1.5 rounded bg-[#1a1a1a] border border-[#262626] shrink-0">
                      <CheckCircle2 className="h-3 w-3 text-white" />
                    </div>
                    <div className="truncate">
                      <p className="text-xs font-medium text-white truncate">{file.name}</p>
                      <p className="text-[10px] text-zinc-600 font-mono">
                        {(file.size / (1024 * 1024)).toFixed(2)} MB
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="p-1.5 rounded bg-[#111] border border-[#1a1a1a] shrink-0">
                      <Upload className="h-3 w-3 text-zinc-500" />
                    </div>
                    <div>
                      <p className="text-xs text-zinc-300">Drop PDF or click to upload</p>
                      <p className="text-[10px] text-zinc-600 font-mono">Max 10MB</p>
                    </div>
                  </>
                )}
              </div>

              {file ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  className="p-1 rounded hover:bg-[#1a1a1a] text-zinc-600 hover:text-white transition-colors"
                >
                  <X className="h-3 w-3" />
                </button>
              ) : (
                <span className="text-[8px] font-mono text-zinc-600 px-1.5 py-0.5 rounded bg-[#111] border border-[#1a1a1a] shrink-0 uppercase tracking-wider">
                  PDF
                </span>
              )}

              <input ref={fileInputRef} type="file" accept=".pdf" onChange={handleFile} className="hidden" />
            </div>
          </div>

          {/* Mode Selection */}
          <div className="space-y-2 pt-2">
            <label className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider flex items-center gap-1.5">
              <Zap className="h-3 w-3" />
              Select Assessment Mode
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              {/* Mode 1: Realtime Voice AI */}
              <div
                onClick={() => setSelectedMode("realtime")}
                className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between ${
                  selectedMode === "realtime"
                    ? "bg-[#111] border-white text-white shadow-lg"
                    : "bg-black border-[#1a1a1a] text-zinc-400 hover:border-[#262626] hover:text-zinc-200"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className={`p-1.5 rounded-lg ${selectedMode === "realtime" ? "bg-white text-black" : "bg-[#111] text-zinc-400 border border-[#222]"}`}>
                      <Mic className="h-3.5 w-3.5" />
                    </div>
                    {selectedMode === "realtime" && (
                      <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                    )}
                  </div>
                  <p className="text-xs font-semibold text-white mb-0.5">Real-time Voice AI</p>
                  <p className="text-[10px] text-zinc-500 leading-tight">
                    Proctored AI conversation. Pure voice interview without coding sandbox.
                  </p>
                </div>
                <div className="mt-3 text-[8px] font-mono uppercase tracking-wider text-zinc-500 pt-2 border-t border-[#1a1a1a]">
                  Proctored • Voice
                </div>
              </div>

              {/* Mode 2: Code Sandbox Test */}
              <div
                onClick={() => setSelectedMode("coding")}
                className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between ${
                  selectedMode === "coding"
                    ? "bg-[#111] border-white text-white shadow-lg"
                    : "bg-black border-[#1a1a1a] text-zinc-400 hover:border-[#262626] hover:text-zinc-200"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className={`p-1.5 rounded-lg ${selectedMode === "coding" ? "bg-white text-black" : "bg-[#111] text-zinc-400 border border-[#222]"}`}>
                      <Code2 className="h-3.5 w-3.5" />
                    </div>
                    {selectedMode === "coding" && (
                      <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                    )}
                  </div>
                  <p className="text-xs font-semibold text-white mb-0.5">Code Sandbox Test</p>
                  <p className="text-[10px] text-zinc-500 leading-tight">
                    AI assignments one-by-one. Code solution, run & submit tests.
                  </p>
                </div>
                <div className="mt-3 text-[8px] font-mono uppercase tracking-wider text-zinc-500 pt-2 border-t border-[#1a1a1a]">
                  IDE • Test Suite
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Action Button */}
        <div className="px-5 pb-5 pt-1">
          <Button
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="w-full bg-white text-black hover:bg-zinc-200 font-medium py-5 rounded-lg text-xs transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isSubmitting ? (
              "Creating Session..."
            ) : (
              <>
                {selectedMode === "realtime" ? "Launch Voice AI Interview" : "Start Code Sandbox Test"}
                <ArrowRight className="h-3.5 w-3.5" />
              </>
            )}
          </Button>
        </div>

        {/* Features footer */}
        <div className="grid grid-cols-4 border-t border-[#1a1a1a]">
          {[
            { icon: Mic, label: "Voice AI" },
            { icon: Code2, label: "Code Sandbox" },
            { icon: GitBranch, label: "GitHub" },
            { icon: Shield, label: "Proctored" },
          ].map((f) => (
            <div key={f.label} className="flex flex-col items-center gap-1.5 py-3 text-center border-r border-[#1a1a1a] last:border-r-0">
              <f.icon className="h-3.5 w-3.5 text-zinc-500" />
              <span className="text-[9px] font-mono text-zinc-600">{f.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

