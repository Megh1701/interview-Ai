import "./index.css";
import { Interview } from "./components/Interview";
import { Form } from "./components/Form";
import { Results } from "./components/Results";
import { CodingTest } from "./components/CodingTest";
import { ThemeProvider } from "./context/ThemeContext";
import { Toaster } from "./components/ui/sonner";
import { Routes, Route } from "react-router-dom";

export function App() {
  return (
    <ThemeProvider>
      <div className="relative min-h-screen w-screen bg-black text-white flex flex-col font-sans overflow-x-hidden selection:bg-white selection:text-black">
        <Toaster position="top-center" richColors theme="dark" />

        {/* Vercel monochrome grid overlay */}
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
          <div
            className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:3rem_3rem]"
            style={{
              maskImage:
                "radial-gradient(ellipse 80% 70% at 50% 50%, #000 70%, transparent 100%)",
              WebkitMaskImage:
                "radial-gradient(ellipse 80% 70% at 50% 50%, #000 70%, transparent 100%)",
            }}
          />
        </div>

        <main className="relative z-10 flex-1 w-full flex flex-col items-center justify-center">
          <Routes>
            <Route
              path="/"
              element={
                <div className="w-full max-w-md px-4 py-10 md:py-16 my-auto">
                  <Form />
                </div>
              }
            />
            <Route path="/interview/:id" element={<Interview />} />
            <Route path="/coding/:id" element={<CodingTest />} />
            <Route
              path="/interview/:id/result"
              element={
                <div className="w-full max-w-4xl px-4 py-8 md:py-12 my-auto">
                  <Results />
                </div>
              }
            />
          </Routes>
        </main>
      </div>
    </ThemeProvider>
  );
}

export default App;
