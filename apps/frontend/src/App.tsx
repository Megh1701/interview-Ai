import "./index.css";
import { Interview } from "./components/Interview";
import { Form } from "./components/Form";
import { Results } from "./components/Results";
import { Toaster } from "./components/ui/sonner";
import { Routes, Route } from "react-router-dom";

export function App() {
  return (
    <div className="relative flex min-h-screen w-screen items-center justify-center bg-[#ededed] text-foreground overflow-hidden px-4 py-12 md:px-8">
      <Toaster position="top-center" />
      <div
        className="absolute inset-0 bg-[linear-gradient(to_right,rgba(0,0,0,0.16)_1px,transparent_1px),linear-gradient(to_bottom,rgba(0,0,0,0.16)_1px,transparent_1px)] dark:bg-[linear-gradient(to_right,rgba(255,255,255,0.15)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.15)_1px,transparent_1px)] bg-[size:60px_60px] pointer-events-none"
        style={{
          maskImage:
            "radial-gradient(ellipse 60% 50% at 50% 50%, #000 70%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 60% 50% at 50% 50%, #000 70%, transparent 100%)",
        }}
      />

      <Routes>
        <Route
          path="/"
          element={
            <div className="relative z-10 max-w-lg md:max-w-xl">
              <Form />
            </div>
          }
        />
        <Route path="/interview/:id" element={<Interview />} />
        <Route path="/interview/:id/result" element={<Results />} />
      </Routes>
    </div>
  );
}

export default App;
