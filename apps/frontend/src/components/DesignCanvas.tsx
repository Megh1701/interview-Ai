import React, { useRef, useState, useEffect } from "react";
import {
  Pencil,
  Square,
  Circle as CircleIcon,
  Minus,
  Type,
  Eraser,
  Undo,
  Trash2,
  Download,
  Send,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

type ToolType = "pen" | "rectangle" | "circle" | "line" | "text" | "eraser";

const COLORS = [
  { name: "Cyan", hex: "#06b6d4" },
  { name: "Blue", hex: "#3b82f6" },
  { name: "Emerald", hex: "#10b981" },
  { name: "Amber", hex: "#f59e0b" },
  { name: "Rose", hex: "#f43f5e" },
  { name: "White", hex: "#ffffff" },
];

export const DesignCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [activeTool, setActiveTool] = useState<ToolType>("pen");
  const [activeColor, setActiveColor] = useState<string>("#06b6d4");
  const [lineWidth, setLineWidth] = useState<number>(3);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState<{ x: number; y: number } | null>(null);

  const historyRef = useRef<ImageData[]>([]);
  const textInputRef = useRef<{ x: number; y: number } | null>(null);
  const [textPrompt, setTextPrompt] = useState<{ x: number; y: number; text: string } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Set canvas dimensions based on parent container
    const resizeCanvas = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (rect) {
        // Save current contents
        const tempImage = ctx.getImageData(0, 0, canvas.width, canvas.height);
        canvas.width = rect.width;
        canvas.height = rect.height;

        // Dark background
        ctx.fillStyle = "#090c15";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Grid dots pattern
        ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
        for (let x = 20; x < canvas.width; x += 30) {
          for (let y = 20; y < canvas.height; y += 30) {
            ctx.beginPath();
            ctx.arc(x, y, 1.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        if (tempImage.data.length > 0) {
          ctx.putImageData(tempImage, 0, 0);
        } else {
          saveHistory();
        }
      }
    };

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);
    return () => window.removeEventListener("resize", resizeCanvas);
  }, []);

  const saveHistory = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    historyRef.current.push(data);
    if (historyRef.current.length > 20) {
      historyRef.current.shift();
    }
  };

  const handleUndo = () => {
    if (historyRef.current.length <= 1) {
      toast.info("Nothing to undo.");
      return;
    }
    historyRef.current.pop();
    const lastState = historyRef.current[historyRef.current.length - 1];
    const canvas = canvasRef.current;
    if (!canvas || !lastState) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.putImageData(lastState, 0, 0);
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#090c15";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    for (let x = 20; x < canvas.width; x += 30) {
      for (let y = 20; y < canvas.height; y += 30) {
        ctx.beginPath();
        ctx.arc(x, y, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    saveHistory();
    toast.info("Canvas cleared.");
  };

  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = getCanvasCoords(e);
    setIsDrawing(true);
    setStartPos(coords);

    if (activeTool === "text") {
      setTextPrompt({ x: coords.x, y: coords.y, text: "" });
      textInputRef.current = coords;
      setIsDrawing(false);
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.strokeStyle = activeTool === "eraser" ? "#090c15" : activeColor;
    ctx.lineWidth = activeTool === "eraser" ? lineWidth * 6 : lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (activeTool === "pen" || activeTool === "eraser") {
      ctx.beginPath();
      ctx.moveTo(coords.x, coords.y);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !startPos) return;
    const coords = getCanvasCoords(e);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (activeTool === "pen" || activeTool === "eraser") {
      ctx.lineTo(coords.x, coords.y);
      ctx.stroke();
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !startPos) return;
    const coords = getCanvasCoords(e);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.strokeStyle = activeColor;
    ctx.lineWidth = lineWidth;
    ctx.fillStyle = activeColor;

    if (activeTool === "rectangle") {
      const width = coords.x - startPos.x;
      const height = coords.y - startPos.y;
      ctx.strokeRect(startPos.x, startPos.y, width, height);
    } else if (activeTool === "circle") {
      const radius = Math.hypot(coords.x - startPos.x, coords.y - startPos.y);
      ctx.beginPath();
      ctx.arc(startPos.x, startPos.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    } else if (activeTool === "line") {
      ctx.beginPath();
      ctx.moveTo(startPos.x, startPos.y);
      ctx.lineTo(coords.x, coords.y);
      ctx.stroke();
    }

    setIsDrawing(false);
    setStartPos(null);
    saveHistory();
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textPrompt || !textPrompt.text.trim()) {
      setTextPrompt(null);
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.font = "bold 14px 'Plus Jakarta Sans', sans-serif";
    ctx.fillStyle = activeColor;
    ctx.fillText(textPrompt.text, textPrompt.x, textPrompt.y);
    setTextPrompt(null);
    saveHistory();
  };

  const handleExportImage = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `system-design-architecture-${Date.now()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    toast.success("Architecture diagram saved as PNG!");
  };

  const handleShareWithAI = () => {
    toast.success("Architecture diagram shared with AI interviewer sideband!");
  };

  return (
    <div className="w-full h-full flex flex-col bg-slate-950/80 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl relative">
      {/* Canvas Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between border-b border-slate-800 p-3.5 bg-slate-900/80 gap-3 shrink-0 z-10">
        {/* Drawing Tools */}
        <div className="flex items-center gap-1.5 bg-slate-950/80 p-1 rounded-2xl border border-slate-800">
          <button
            onClick={() => setActiveTool("pen")}
            className={`p-2 rounded-xl transition-all cursor-pointer ${
              activeTool === "pen" ? "bg-blue-600 text-white shadow-md" : "text-slate-400 hover:text-white hover:bg-slate-800"
            }`}
            title="Freehand Pen"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            onClick={() => setActiveTool("rectangle")}
            className={`p-2 rounded-xl transition-all cursor-pointer ${
              activeTool === "rectangle" ? "bg-blue-600 text-white shadow-md" : "text-slate-400 hover:text-white hover:bg-slate-800"
            }`}
            title="Draw Box / Node"
          >
            <Square className="h-4 w-4" />
          </button>
          <button
            onClick={() => setActiveTool("circle")}
            className={`p-2 rounded-xl transition-all cursor-pointer ${
              activeTool === "circle" ? "bg-blue-600 text-white shadow-md" : "text-slate-400 hover:text-white hover:bg-slate-800"
            }`}
            title="Draw Circle / DB Node"
          >
            <CircleIcon className="h-4 w-4" />
          </button>
          <button
            onClick={() => setActiveTool("line")}
            className={`p-2 rounded-xl transition-all cursor-pointer ${
              activeTool === "line" ? "bg-blue-600 text-white shadow-md" : "text-slate-400 hover:text-white hover:bg-slate-800"
            }`}
            title="Draw Line Connection"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            onClick={() => setActiveTool("text")}
            className={`p-2 rounded-xl transition-all cursor-pointer ${
              activeTool === "text" ? "bg-blue-600 text-white shadow-md" : "text-slate-400 hover:text-white hover:bg-slate-800"
            }`}
            title="Add Text Label"
          >
            <Type className="h-4 w-4" />
          </button>
          <button
            onClick={() => setActiveTool("eraser")}
            className={`p-2 rounded-xl transition-all cursor-pointer ${
              activeTool === "eraser" ? "bg-blue-600 text-white shadow-md" : "text-slate-400 hover:text-white hover:bg-slate-800"
            }`}
            title="Eraser"
          >
            <Eraser className="h-4 w-4" />
          </button>
        </div>

        {/* Color Palette */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400 font-semibold font-mono">Color:</span>
          <div className="flex items-center gap-1.5">
            {COLORS.map((color) => (
              <button
                key={color.hex}
                onClick={() => setActiveColor(color.hex)}
                className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                  activeColor === color.hex ? "scale-110 border-white shadow-lg" : "border-slate-800 opacity-80 hover:opacity-100"
                }`}
                style={{ backgroundColor: color.hex }}
                title={color.name}
              />
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleUndo}
            className="p-2 hover:bg-slate-800 rounded-xl text-slate-400 hover:text-white transition-colors cursor-pointer"
            title="Undo stroke"
          >
            <Undo className="h-4 w-4" />
          </button>
          <button
            onClick={handleClear}
            className="p-2 hover:bg-rose-500/20 rounded-xl text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
            title="Clear canvas"
          >
            <Trash2 className="h-4 w-4" />
          </button>

          <button
            onClick={handleExportImage}
            className="p-2 hover:bg-slate-800 rounded-xl text-slate-400 hover:text-white transition-colors cursor-pointer"
            title="Download PNG"
          >
            <Download className="h-4 w-4" />
          </button>

          <button
            onClick={handleShareWithAI}
            className="py-2 px-3 hover:bg-slate-800 rounded-xl text-blue-400 hover:text-blue-300 transition-colors cursor-pointer text-xs font-semibold flex items-center gap-1.5 border border-blue-500/30"
          >
            <Send className="h-3.5 w-3.5" />
            Share with AI
          </button>
        </div>
      </div>

      {/* Main Canvas Container */}
      <div className="flex-1 relative overflow-hidden bg-[#090c15] cursor-crosshair">
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          className="w-full h-full block"
        />

        {/* Floating Text Node Prompt Overlay */}
        {textPrompt && (
          <form
            onSubmit={handleTextSubmit}
            style={{ left: textPrompt.x, top: textPrompt.y }}
            className="absolute z-20 -translate-y-1/2 flex items-center gap-2 bg-slate-900/90 border border-blue-500/50 p-2 rounded-xl shadow-2xl"
          >
            <input
              type="text"
              autoFocus
              value={textPrompt.text}
              onChange={(e) => setTextPrompt({ ...textPrompt, text: e.target.value })}
              placeholder="Label node name..."
              className="bg-transparent text-white text-xs font-bold focus:outline-none w-44 font-sans"
            />
            <button type="submit" className="text-xs bg-blue-600 text-white font-bold px-2 py-1 rounded-lg">
              Add
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
