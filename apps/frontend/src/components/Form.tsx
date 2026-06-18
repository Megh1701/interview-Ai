import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { useState, useRef } from "react";
import { toast } from "sonner";
import { Upload, FileText, X } from "lucide-react";
import axios from "axios";
import { BACKEND_URL } from "@/lib/config";
import { useNavigate } from "react-router-dom";
export function Form() {
  const navigate = useNavigate();

  const [githubUrl, setGithuburl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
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
  async function handleSubmit() {
    if (!githubUrl || !file) {
      toast.error("Please enter both github and resume");
      return;
    }

    try {
      const formData = new FormData();

      formData.append("githubUrl", githubUrl);
      formData.append("resume", file);

      const res = await axios.post(`${BACKEND_URL}/api/v1/start`, formData);

      if (res.data.status === "success") {
        navigate(`/interview/${res.data.id}`);
      }
    } catch (error) {
      console.error(error);
    }
  }
  return (
    <div className="flex flex-col gap-4 z-10">
      <h1 className="text-4xl font-bold">AI Interview Platform</h1>
      <Input
        placeholder="Enter your Github Link"
        onChange={(e) => setGithuburl(e.target.value)}
        className="bg-white"
      />
      <div
        onClick={() => fileInputRef.current?.click()}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`flex h-9 w-full items-center justify-between rounded-md border border-input bg-white px-3 py-1 text-sm shadow-xs transition-colors cursor-pointer hover:bg-slate-50 focus-within:ring-2 focus-within:ring-ring/50 ${
          isDragging ? "border-primary bg-slate-50 ring-2 ring-primary/20" : ""
        }`}
      >
        <div className="flex items-center gap-2 overflow-hidden mr-2">
          {file ? (
            <>
              <FileText className="h-4 w-4 text-red-500 shrink-0" />
              <span className="truncate text-sm font-medium text-slate-700">
                {file.name}
              </span>
              <span className="text-xs text-slate-400 shrink-0">
                ({(file.size / (1024 * 1024)).toFixed(2)} MB)
              </span>
            </>
          ) : (
            <>
              <Upload className="h-4 w-4 text-slate-400 shrink-0" />
              <span className="text-slate-400 truncate">
                Upload Resume (PDF only)
              </span>
            </>
          )}
        </div>
        {file ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setFile(null);
              if (fileInputRef.current) {
                fileInputRef.current.value = "";
              }
            }}
            className="p-1 rounded-full hover:bg-slate-200 text-slate-500 hover:text-slate-700 transition-colors"
            aria-label="Remove file"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <span className="text-xs font-semibold text-slate-400 px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 shrink-0">
            PDF
          </span>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf"
          onChange={handleFile}
          className="hidden"
        />
      </div>
      <Button
        variant="default"
        onClick={handleSubmit}
        className="cursor-pointer"
      >
        Start Interview
      </Button>
    </div>
  );
}
