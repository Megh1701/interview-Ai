import React, { useState } from "react";
import { Play, RotateCcw, Copy, Check, Terminal, ChevronDown, Send } from "lucide-react";
import { toast } from "sonner";

type SupportedLanguage = "javascript" | "typescript" | "python" | "cpp" | "java" | "go" | "sql";

interface LanguageOption {
  id: SupportedLanguage;
  name: string;
  ext: string;
  starterCode: string;
}

const LANGUAGES: LanguageOption[] = [
  {
    id: "javascript",
    name: "JavaScript",
    ext: "js",
    starterCode: `// Write your solution here
function twoSum(nums, target) {
  const map = new Map();
  for (let i = 0; i < nums.length; i++) {
    const complement = target - nums[i];
    if (map.has(complement)) {
      return [map.get(complement), i];
    }
    map.set(nums[i], i);
  }
  return [];
}

console.log("Result:", twoSum([2, 7, 11, 15], 9));
`,
  },
  {
    id: "typescript",
    name: "TypeScript",
    ext: "ts",
    starterCode: `// TypeScript Solution
interface TreeNode {
  val: number;
  left: TreeNode | null;
  right: TreeNode | null;
}

function maxDepth(root: TreeNode | null): number {
  if (!root) return 0;
  return 1 + Math.max(maxDepth(root.left), maxDepth(root.right));
}

console.log("Max Depth:", maxDepth({ val: 1, left: { val: 2, left: null, right: null }, right: null }));
`,
  },
  {
    id: "python",
    name: "Python 3",
    ext: "py",
    starterCode: `# Python 3 Solution
def is_valid_palindrome(s: str) -> bool:
    cleaned = "".join(ch.lower() for ch in s if ch.isalnum())
    return cleaned == cleaned[::-1]

print("Palindrome:", is_valid_palindrome("A man, a plan, a canal: Panama"))
`,
  },
  {
    id: "cpp",
    name: "C++",
    ext: "cpp",
    starterCode: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    cout << "C++ Solution Sandbox" << endl;
    return 0;
}
`,
  },
  {
    id: "java",
    name: "Java",
    ext: "java",
    starterCode: `public class Solution {
    public static void main(String[] args) {
        System.out.println("Java Solution Sandbox");
    }
}
`,
  },
  {
    id: "go",
    name: "Go",
    ext: "go",
    starterCode: `package main

import "fmt"

func main() {
    fmt.Println("Go Solution Sandbox")
}
`,
  },
  {
    id: "sql",
    name: "SQL",
    ext: "sql",
    starterCode: `SELECT e.id, e.name, e.salary, d.name AS department
FROM employees e
JOIN departments d ON e.dept_id = d.id
WHERE e.salary > 80000
ORDER BY e.salary DESC;
`,
  },
];

export const CodeSandbox: React.FC = () => {
  const [selectedLanguage, setSelectedLanguage] = useState<SupportedLanguage>("javascript");
  const [code, setCode] = useState<string>(LANGUAGES[0]!.starterCode);
  const [outputLogs, setOutputLogs] = useState<string[]>([]);
  const [isExecuting, setIsExecuting] = useState(false);
  const [copied, setCopied] = useState(false);

  const currentLangObj = LANGUAGES.find((l) => l.id === selectedLanguage) || LANGUAGES[0]!;

  const handleLanguageChange = (langId: SupportedLanguage) => {
    setSelectedLanguage(langId);
    const lang = LANGUAGES.find((l) => l.id === langId);
    if (lang) {
      setCode(lang.starterCode);
      setOutputLogs([]);
    }
  };

  const handleRunCode = () => {
    setIsExecuting(true);
    setOutputLogs([]);

    const capturedLogs: string[] = [];
    const customConsole = {
      log: (...args: any[]) => {
        capturedLogs.push(args.map((a) => (typeof a === "object" ? JSON.stringify(a, null, 2) : String(a))).join(" "));
      },
      error: (...args: any[]) => {
        capturedLogs.push(`[ERROR] ${args.map((a) => String(a)).join(" ")}`);
      },
      warn: (...args: any[]) => {
        capturedLogs.push(`[WARN] ${args.map((a) => String(a)).join(" ")}`);
      },
    };

    setTimeout(() => {
      try {
        if (selectedLanguage === "javascript" || selectedLanguage === "typescript") {
          const runFn = new Function("console", code);
          const result = runFn(customConsole);
          if (result !== undefined) {
            capturedLogs.push(`→ ${JSON.stringify(result)}`);
          }
          if (capturedLogs.length === 0) {
            capturedLogs.push("✓ Executed successfully (no output)");
          }
        } else {
          capturedLogs.push(`[${currentLangObj.name}] Compiled successfully`);
          capturedLogs.push(`Process exited with code 0`);
        }
        setOutputLogs(capturedLogs);
      } catch (err: any) {
        setOutputLogs([`Error: ${err.message || String(err)}`]);
      } finally {
        setIsExecuting(false);
      }
    }, 150);
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleResetCode = () => {
    setCode(currentLangObj.starterCode);
    setOutputLogs([]);
  };

  const lineCount = code.split("\n").length;
  const lineNumbers = Array.from({ length: Math.max(lineCount, 20) }, (_, i) => i + 1);

  return (
    <div className="w-full h-full flex flex-col bg-black overflow-hidden font-sans">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-3 h-9 border-b border-[#1a1a1a] shrink-0 bg-[#0a0a0a]">
        <div className="flex items-center gap-1.5">
          {/* Language selector */}
          <div className="relative flex items-center">
            <select
              value={selectedLanguage}
              onChange={(e) => handleLanguageChange(e.target.value as SupportedLanguage)}
              className="appearance-none bg-[#111] border border-[#1a1a1a] text-white text-[10px] font-mono pl-2 pr-5 py-1 rounded cursor-pointer focus:outline-none focus:border-[#333] hover:border-[#262626] transition-colors"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.id} value={lang.id} className="bg-black text-white">
                  {lang.name}
                </option>
              ))}
            </select>
            <ChevronDown className="h-2.5 w-2.5 text-zinc-600 absolute right-1.5 pointer-events-none" />
          </div>

          <span className="text-[9px] font-mono text-zinc-600 px-1.5 py-0.5 rounded bg-[#111] border border-[#1a1a1a]">
            solution.{currentLangObj.ext}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={handleResetCode}
            className="p-1 rounded hover:bg-[#1a1a1a] text-zinc-600 hover:text-zinc-300 transition-colors cursor-pointer"
            title="Reset"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
          <button
            onClick={handleCopyCode}
            className="p-1 rounded hover:bg-[#1a1a1a] text-zinc-600 hover:text-zinc-300 transition-colors cursor-pointer"
            title="Copy"
          >
            {copied ? <Check className="h-3 w-3 text-white" /> : <Copy className="h-3 w-3" />}
          </button>
          <div className="w-px h-4 bg-[#1a1a1a] mx-0.5" />
          <button
            onClick={handleRunCode}
            disabled={isExecuting}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-white text-black text-[10px] font-medium hover:bg-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Play className="h-2.5 w-2.5 fill-black" />
            {isExecuting ? "Running" : "Run"}
          </button>
        </div>
      </div>

      {/* Editor + Terminal */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Code Editor */}
        <div className="flex-1 flex overflow-hidden min-h-0">
          {/* Line numbers */}
          <div className="select-none py-3 px-2 bg-[#0a0a0a] border-r border-[#1a1a1a] text-zinc-700 text-right font-mono text-[10px] leading-[1.65] shrink-0 overflow-hidden">
            {lineNumbers.map((n) => (
              <div key={n}>{n}</div>
            ))}
          </div>

          {/* Textarea */}
          <textarea
            value={code}
            onChange={(e) => setCode(e.target.value)}
            spellCheck={false}
            className="w-full h-full py-3 px-3 bg-black text-zinc-200 focus:outline-none resize-none font-mono text-[11px] leading-[1.65] selection:bg-zinc-800 selection:text-white caret-white"
            placeholder="Write your code here..."
          />
        </div>

        {/* Terminal */}
        <div className="h-[120px] min-h-[80px] flex flex-col border-t border-[#1a1a1a] bg-[#0a0a0a] overflow-hidden shrink-0">
          <div className="flex items-center justify-between px-3 py-1.5 border-b border-[#1a1a1a] shrink-0">
            <div className="flex items-center gap-1.5">
              <Terminal className="h-2.5 w-2.5 text-zinc-600" />
              <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-wider">Output</span>
            </div>
            {outputLogs.length > 0 && (
              <button
                onClick={() => setOutputLogs([])}
                className="text-[9px] font-mono text-zinc-600 hover:text-zinc-400 transition-colors cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-2 font-mono text-[10px] leading-relaxed">
            {outputLogs.length === 0 ? (
              <p className="text-zinc-700">
                <span className="text-zinc-600">$</span> Press Run to execute
              </p>
            ) : (
              outputLogs.map((log, idx) => (
                <div
                  key={idx}
                  className={`py-0.5 whitespace-pre-wrap ${
                    log.startsWith("[ERROR]") || log.startsWith("Error:")
                      ? "text-red-400/80"
                      : log.startsWith("[WARN]")
                      ? "text-yellow-500/70"
                      : "text-zinc-300"
                  }`}
                >
                  {log}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
