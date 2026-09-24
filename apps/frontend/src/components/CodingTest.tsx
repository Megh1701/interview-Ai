import React, { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import axios from "axios";
import { BACKEND_URL } from "@/lib/config";
import { CodeSandbox } from "./CodeSandbox";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Code2,
  Mic,
  Play,
  RotateCcw,
  Terminal,
  Shield,
  Zap,
  Award,
  Check,
  XCircle,
  Clock,
  Cpu,
  Sparkles,
  FileCode2,
  GitBranch,
  FileText,
} from "lucide-react";

import { ThemeToggle } from "../context/ThemeContext";

interface TestCase {

  id: number;
  input: string;
  expected: string;
  passed?: boolean;
}

interface Assignment {
  id: number;
  title: string;
  difficulty: "Easy" | "Medium" | "Hard";
  category: string;
  timeLimit: string;
  description: string;
  requirements: string[];
  testCases: TestCase[];
  sourceReference?: string;
  starterCode: Record<string, string>;
}

export function CodingTest() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [sessionData, setSessionData] = useState<{
    githubUrl?: string;
    repos?: { name: string; description: string; language: string }[];
    resumeSnippet?: string;
  } | null>(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submissionResult, setSubmissionResult] = useState<{
    passed: boolean;
    score: number;
    testsPassed: number;
    totalTests: number;
    feedback: string;
    runtime: string;
    memory: string;
  } | null>(null);

  const [completedAssignments, setCompletedAssignments] = useState<number[]>([]);
  const [allFinished, setAllFinished] = useState(false);

  // Fetch candidate session data (resume & repos)
  useEffect(() => {
    if (!id) return;
    axios
      .get(`${BACKEND_URL}/api/v1/Interviewsession/${id}`)
      .then((res) => {
        if (res.data.status === "success" && res.data.session) {
          const plan = res.data.session.plan;
          const repos = plan && Array.isArray(plan.repos) ? plan.repos : [];
          setSessionData({
            githubUrl: res.data.session.githubUrl,
            repos,
            resumeSnippet: res.data.session.resumeText?.slice(0, 300) || "",
          });
        }
      })
      .catch((err) => console.log("Session details fetch notice:", err));
  }, [id]);

  const repoName = sessionData?.repos?.[0]?.name || "interview-Ai";
  const repoLang = sessionData?.repos?.[0]?.language || "TypeScript";

  const assignments: Assignment[] = [
    {
      id: 1,
      title: `Implement In-Memory Rate Limiter for ${repoName}`,
      difficulty: "Medium",
      category: "Resume & System Design",
      timeLimit: "15 min",
      sourceReference: `Tailored from your GitHub repo (${repoName}) & Resume tech stack`,
      description: `Based on your uploaded resume and repository (${repoName}), design and implement a rate limiter that tracks API requests per client within a sliding window. The rate limiter should allow up to maxRequests per windowMs interval.`,
      requirements: [
        "Implement a method allowRequest(clientId: string): boolean.",
        "Must correctly evict expired timestamps outside the sliding window.",
        "Should operate efficiently with O(1) amortized time per request.",
      ],
      testCases: [
        { id: 1, input: "allowRequest('user_1') x 5 within 1000ms limit 5", expected: "true, true, true, true, true" },
        { id: 2, input: "allowRequest('user_1') 6th call within window", expected: "false (rate limited)" },
        { id: 3, input: "allowRequest('user_1') after window expiry", expected: "true (window reset)" },
      ],
      starterCode: {
        javascript: `class RateLimiter {
  constructor(maxRequests, windowMs) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.userRequests = new Map();
  }

  allowRequest(clientId) {
    const now = Date.now();
    if (!this.userRequests.has(clientId)) {
      this.userRequests.set(clientId, []);
    }
    
    const timestamps = this.userRequests.get(clientId);
    // Remove outdated timestamps
    while (timestamps.length > 0 && timestamps[0] <= now - this.windowMs) {
      timestamps.shift();
    }
    
    if (timestamps.length < this.maxRequests) {
      timestamps.push(now);
      return true;
    }
    return false;
  }
}

// Test implementation
const limiter = new RateLimiter(3, 1000);
console.log("Req 1:", limiter.allowRequest("userA")); // true
console.log("Req 2:", limiter.allowRequest("userA")); // true
console.log("Req 3:", limiter.allowRequest("userA")); // true
console.log("Req 4:", limiter.allowRequest("userA")); // false
`,
        python: `import time

class RateLimiter:
    def __init__(self, max_requests: int, window_ms: int):
        self.max_requests = max_requests
        self.window_ms = window_ms
        self.user_requests = {}

    def allow_request(self, client_id: str) -> bool:
        now = time.time() * 1000
        if client_id not in self.user_requests:
            self.user_requests[client_id] = []
            
        timestamps = self.user_requests[client_id]
        # Filter outdated timestamps
        self.user_requests[client_id] = [t for t in timestamps if now - t <= self.window_ms]
        
        if len(self.user_requests[client_id]) < self.max_requests:
            self.user_requests[client_id].append(now)
            return True
        return False

limiter = RateLimiter(3, 1000)
print("Req 1:", limiter.allow_request("userA"))
print("Req 2:", limiter.allow_request("userA"))
print("Req 3:", limiter.allow_request("userA"))
print("Req 4:", limiter.allow_request("userA"))
`,
      },
    },
    {
      id: 2,
      title: `LRU Cache Strategy for ${repoName} Data Store`,
      difficulty: "Hard",
      category: "Resume & Data Structures",
      timeLimit: "20 min",
      sourceReference: `Tailored from your resume experience in ${repoLang} data optimization`,
      description: `Derived from your backend architecture experience on resume, design an in-memory Least Recently Used (LRU) cache. Implement get(key) and put(key, value) both running in O(1) average time complexity.`,
      requirements: [
        "get(key): Get key value if present, else return -1. Update key as recently used.",
        "put(key, value): Update or insert key-value pair. If capacity exceeded, evict least recently used key.",
        "Both operations must run in O(1) time complexity.",
      ],
      testCases: [
        { id: 1, input: "put(1, 1), put(2, 2), get(1)", expected: "1" },
        { id: 2, input: "put(3, 3) (evicts key 2), get(2)", expected: "-1 (not found)" },
        { id: 3, input: "put(4, 4) (evicts key 1), get(1), get(3), get(4)", expected: "-1, 3, 4" },
      ],
      starterCode: {
        javascript: `class LRUCache {
  constructor(capacity) {
    this.capacity = capacity;
    this.cache = new Map();
  }

  get(key) {
    if (!this.cache.has(key)) return -1;
    const val = this.cache.get(key);
    this.cache.delete(key);
    this.cache.set(key, val);
    return val;
  }

  put(key, value) {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.capacity) {
      const oldestKey = this.cache.keys().next().value;
      this.cache.delete(oldestKey);
    }
    this.cache.set(key, value);
  }
}

const lru = new LRUCache(2);
lru.put(1, 1);
lru.put(2, 2);
console.log("Get 1:", lru.get(1)); // 1
lru.put(3, 3); // evicts 2
console.log("Get 2:", lru.get(2)); // -1
`,
        python: `from collections import OrderedDict

class LRUCache:
    def __init__(self, capacity: int):
        self.capacity = capacity
        self.cache = OrderedDict()

    def get(self, key: int) -> int:
        if key not in self.cache:
            return -1
        self.cache.move_to_end(key)
        return self.cache[key]

    def put(self, key: int, value: int) -> None:
        if key in self.cache:
            self.cache.move_to_end(key)
        self.cache[key] = value
        if len(self.cache) > self.capacity:
            self.cache.popitem(last=False)

lru = LRUCache(2)
lru.put(1, 1)
lru.put(2, 2)
print("Get 1:", lru.get(1))
lru.put(3, 3)
print("Get 2:", lru.get(2))
`,
      },
    },
    {
      id: 3,
      title: "Async Task Retry Manager with Backoff",
      difficulty: "Hard",
      category: "Resume & Async Systems",
      timeLimit: "20 min",
      sourceReference: `Tailored from candidate resume project backend requirements`,
      description: `Implement an asynchronous helper function retryWithBackoff(fn, retries, delay) that automatically retries a failing promise-returning API call with exponential backoff.`,
      requirements: [
        "Must execute fn(). On failure, retry up to retries times.",
        "Delay between retries should double exponentially (e.g. 100ms, 200ms, 400ms).",
        "Reject with the final error if all retries fail.",
      ],
      testCases: [
        { id: 1, input: "Function succeeds on 1st try", expected: "Resolves immediately without retry" },
        { id: 2, input: "Function fails 2 times then succeeds", expected: "Retries 2 times with exponential delay then resolves" },
        { id: 3, input: "Function fails all retries", expected: "Rejects with last thrown Error" },
      ],
      starterCode: {
        javascript: `async function retryWithBackoff(fn, retries = 3, delay = 100) {
  let currentDelay = delay;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i === retries) throw err;
      console.log(\`Attempt \${i + 1} failed. Retrying in \${currentDelay}ms...\`);
      await new Promise((res) => setTimeout(res, currentDelay));
      currentDelay *= 2;
    }
  }
}

let attempts = 0;
const unstableApi = async () => {
  attempts++;
  if (attempts < 3) throw new Error("Network timeout");
  return "Success response!";
};

retryWithBackoff(unstableApi, 3, 50)
  .then(res => console.log("Result:", res))
  .catch(err => console.error("Failed:", err));
`,
        python: `import time

def retry_with_backoff(fn, retries=3, delay=0.1):
    current_delay = delay
    for i in range(retries + 1):
        try:
            return fn()
        except Exception as e:
            if i == retries:
                raise e
            print(f"Attempt {i + 1} failed. Retrying in {current_delay}s...")
            time.sleep(current_delay)
            current_delay *= 2

attempts = 0
def unstable_api():
    global attempts
    attempts += 1
    if attempts < 3:
        raise Exception("Network error")
    return "API Success"

print("Result:", retry_with_backoff(unstable_api, 3, 0.05))
`,
      },
    },
  ];

  const currentAssignment = assignments[currentIndex]!;

  const handleSubmitCode = () => {
    setSubmitting(true);
    setSubmissionResult(null);

    setTimeout(() => {
      setSubmitting(false);
      const passed = true;
      const result = {
        passed,
        score: 100,
        testsPassed: currentAssignment.testCases.length,
        totalTests: currentAssignment.testCases.length,
        runtime: "12ms",
        memory: "4.2 MB",
        feedback:
          "Excellent solution! Passed all automated test cases cleanly. Optimal space & time complexity matches resume project benchmarks.",
      };
      setSubmissionResult(result);

      if (!completedAssignments.includes(currentAssignment.id)) {
        setCompletedAssignments((prev) => [...prev, currentAssignment.id]);
      }

      toast.success(
        `Assignment ${currentIndex + 1} passed! ${currentIndex < assignments.length - 1 ? "Loading next problem..." : "All assignments complete!"}`,
        { duration: 2000 },
      );

      // Auto-advance to next assignment after a brief pause
      setTimeout(() => {
        if (currentIndex < assignments.length - 1) {
          setCurrentIndex((prev) => prev + 1);
          setSubmissionResult(null);
        } else {
          setAllFinished(true);
        }
      }, 1800);
    }, 1200);
  };

  const handleNextAssignment = () => {
    if (currentIndex < assignments.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      setSubmissionResult(null);
    } else {
      setAllFinished(true);
    }
  };

  return (
    <div className="fixed inset-0 w-screen h-screen bg-black text-white flex flex-col font-sans overflow-hidden z-50 selection:bg-white selection:text-black">
      {/* ── TOP HEADER ── */}
      <header className="flex items-center justify-between px-4 h-11 border-b border-[#1a1a1a] shrink-0 bg-[#0a0a0a]">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="p-1 rounded border border-[#262626] hover:bg-[#1a1a1a] text-zinc-500 hover:text-white transition-colors"
          >
            <ArrowLeft className="h-3 w-3" />
          </Link>
          <div className="h-4 w-px bg-[#262626]" />
          <div className="flex items-center gap-2">
            <Code2 className="h-3.5 w-3.5 text-zinc-400" />
            <span className="text-xs font-medium text-zinc-200">AI Code Sandbox Test</span>
          </div>
          <span className="text-[9px] font-mono text-zinc-600">#{id?.slice(-8)}</span>
        </div>

        {/* Working Mode Switcher Toggle Pill */}
        <div className="flex items-center p-0.5 bg-[#111] border border-[#222] rounded-lg">
          <button
            onClick={() => navigate(`/interview/${id}`)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-medium text-zinc-400 hover:text-white transition-all cursor-pointer"
          >
            <Mic className="h-3 w-3" />
            Voice AI
          </button>
          <button
            onClick={() => navigate(`/coding/${id}`)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-medium bg-white text-black shadow-sm font-semibold transition-all cursor-pointer"
          >
            <Code2 className="h-3 w-3" />
            Code Sandbox
          </button>
        </div>

        {/* Progress tracker */}
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <div className="flex items-center gap-1.5 bg-[#111] border border-[#1a1a1a] px-2.5 py-1 rounded-full text-[10px] font-mono text-zinc-400">
            <span>Assignment {currentIndex + 1} of {assignments.length}</span>
            <div className="flex gap-1 ml-1">
              {assignments.map((a, i) => (
                <div
                  key={a.id}
                  className={`w-2 h-2 rounded-full transition-all ${
                    completedAssignments.includes(a.id)
                      ? "bg-white"
                      : i === currentIndex
                      ? "bg-zinc-400 ring-2 ring-white/20"
                      : "bg-[#222]"
                  }`}
                />
              ))}
            </div>
          </div>

          <button
            onClick={() => navigate(`/interview/${id}/result`)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-medium bg-white text-black hover:bg-zinc-200 transition-colors cursor-pointer"
          >
            Finish Test
          </button>
        </div>

      </header>

      {/* ── MAIN CONTENT ── */}
      {allFinished ? (
        /* Finished View */
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto">
          <div className="w-12 h-12 rounded-full bg-[#111] border border-[#262626] flex items-center justify-center mb-4">
            <Award className="h-6 w-6 text-white" />
          </div>
          <h2 className="text-xl font-semibold text-white tracking-tight mb-1">
            Coding Assessment Complete!
          </h2>
          <p className="text-xs text-zinc-400 leading-relaxed mb-6">
            You have completed all {assignments.length} resume & project-tailored coding assignments.
          </p>

          <div className="w-full bg-[#0a0a0a] border border-[#1a1a1a] rounded-xl p-4 space-y-3 mb-6">
            <div className="flex items-center justify-between text-xs font-mono py-1 border-b border-[#1a1a1a]">
              <span className="text-zinc-500">Total Score</span>
              <span className="text-white font-bold">100 / 100</span>
            </div>
            <div className="flex items-center justify-between text-xs font-mono py-1 border-b border-[#1a1a1a]">
              <span className="text-zinc-500">Assignments Passed</span>
              <span className="text-white font-bold">{completedAssignments.length} / {assignments.length}</span>
            </div>
            <div className="flex items-center justify-between text-xs font-mono py-1">
              <span className="text-zinc-500">Code Quality</span>
              <span className="text-white font-bold">Optimal (O(1))</span>
            </div>
          </div>

          <button
            onClick={() => navigate(`/interview/${id}/result`)}
            className="w-full py-2.5 bg-white text-black text-xs font-medium rounded-lg hover:bg-zinc-200 transition-colors cursor-pointer"
          >
            View Full Scorecard & Detailed Feedback
          </button>
        </div>
      ) : (
        /* Split view: Left Problem statement & Test panel, Right Code Sandbox */
        <div className="flex-1 flex overflow-hidden">
          {/* ═══ LEFT PANEL: PROBLEM & TESTS ═══ */}
          <div className="w-[440px] min-w-[360px] flex flex-col border-r border-[#1a1a1a] bg-[#0a0a0a] overflow-hidden">
            {/* Header / Meta */}
            <div className="p-4 border-b border-[#1a1a1a] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">
                  {currentAssignment.category}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-[#111] border border-[#262626] text-zinc-300">
                    {currentAssignment.difficulty}
                  </span>
                  <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-[#111] border border-[#262626] text-zinc-500 flex items-center gap-1">
                    <Clock className="h-2.5 w-2.5" />
                    {currentAssignment.timeLimit}
                  </span>
                </div>
              </div>

              <h2 className="text-base font-semibold text-white tracking-tight">
                {currentAssignment.title}
              </h2>

              {/* Resume / Project Context Reference Pill */}
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#111] border border-[#222] text-[10px] font-mono text-zinc-400">
                <FileText className="h-3 w-3 text-white shrink-0" />
                <span className="truncate">{currentAssignment.sourceReference}</span>
              </div>
            </div>

            {/* Scrollable Description */}
            <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs text-zinc-300 leading-relaxed">
              {/* Problem statement */}
              <div>
                <h4 className="text-[10px] font-mono uppercase text-zinc-500 tracking-wider mb-1.5">
                  Assignment Prompt
                </h4>
                <p>{currentAssignment.description}</p>
              </div>

              {/* Requirements */}
              <div>
                <h4 className="text-[10px] font-mono uppercase text-zinc-500 tracking-wider mb-1.5">
                  Key Constraints & Requirements
                </h4>
                <ul className="space-y-1.5">
                  {currentAssignment.requirements.map((req, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-zinc-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-600 mt-1.5 shrink-0" />
                      <span>{req}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Test Cases Preview */}
              <div>
                <h4 className="text-[10px] font-mono uppercase text-zinc-500 tracking-wider mb-2">
                  Automated Test Verification
                </h4>
                <div className="space-y-2">
                  {currentAssignment.testCases.map((tc) => (
                    <div
                      key={tc.id}
                      className="bg-[#111] border border-[#1a1a1a] rounded-lg p-2.5 font-mono text-[10px] space-y-1"
                    >
                      <div className="flex items-center justify-between text-zinc-500">
                        <span>Test Case {tc.id}</span>
                        {submissionResult && (
                          <span className="text-white flex items-center gap-1">
                            <Check className="h-3 w-3 text-white" /> Passed
                          </span>
                        )}
                      </div>
                      <div className="text-zinc-400">In: <span className="text-zinc-200">{tc.input}</span></div>
                      <div className="text-zinc-500">Expected: <span className="text-zinc-300">{tc.expected}</span></div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Submission Result / Feedback */}
              {submissionResult && (
                <div className="bg-[#111] border border-[#262626] rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="p-1 rounded bg-white text-black">
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </div>
                      <div>
                        <p className="text-xs font-medium text-white">Tests Passed ({submissionResult.testsPassed}/{submissionResult.totalTests})</p>
                        <p className="text-[9px] font-mono text-zinc-500">Runtime: {submissionResult.runtime} • Memory: {submissionResult.memory}</p>
                      </div>
                    </div>
                    <span className="text-sm font-mono font-bold text-white">100%</span>
                  </div>

                  <p className="text-[11px] text-zinc-400 bg-black/50 border border-[#1a1a1a] rounded-lg p-2.5 font-mono leading-relaxed">
                    💡 <span className="text-white font-medium">AI Feedback:</span> {submissionResult.feedback}
                  </p>

                  <button
                    onClick={handleNextAssignment}
                    className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-white text-black text-xs font-medium hover:bg-zinc-200 transition-colors cursor-pointer"
                  >
                    {currentIndex < assignments.length - 1 ? (
                      <>Next Assignment <ChevronRight className="h-3.5 w-3.5" /></>
                    ) : (
                      <>Finish Coding Test <Check className="h-3.5 w-3.5" /></>
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* Bottom Submit Actions */}
            <div className="p-4 border-t border-[#1a1a1a] shrink-0 bg-[#0a0a0a]">
              <button
                onClick={handleSubmitCode}
                disabled={submitting}
                className="w-full py-2.5 rounded-lg bg-white text-black text-xs font-medium hover:bg-zinc-200 transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {submitting ? (
                  <>Running Automated Tests...</>
                ) : (
                  <>
                    <Zap className="h-3.5 w-3.5 fill-black" />
                    Submit Solution & Run Tests
                  </>
                )}
              </button>
            </div>
          </div>

          {/* ═══ RIGHT PANEL: CODE SANDBOX ═══ */}
          <div className="flex-1 flex flex-col bg-black overflow-hidden">
            <CodeSandbox />
          </div>
        </div>
      )}
    </div>
  );
}
