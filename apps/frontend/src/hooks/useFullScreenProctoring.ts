import { useEffect, useState, useRef, useCallback } from "react";
import { toast } from "sonner";

interface ProctoringOptions {
  isActive: boolean;
  maxWarnings?: number;
  onViolationLimitReached: () => void;
}

const getFullscreenElement = (): Element | null =>
  document.fullscreenElement ??
  (document as Document & { webkitFullscreenElement?: Element })
    .webkitFullscreenElement ??
  (document as Document & { msFullscreenElement?: Element })
    .msFullscreenElement ??
  null;

export function useFullScreenProctoring({
  isActive,
  maxWarnings = 3,
  onViolationLimitReached,
}: ProctoringOptions) {
  const [warnings, setWarnings] = useState(0);
  const [isViolating, setIsViolating] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(Boolean(getFullscreenElement()));
  const activeRef = useRef(isActive);
  activeRef.current = isActive;
  const startTimeRef = useRef(0);
  const reenteringRef = useRef(false);

  const extendGracePeriod = useCallback((ms = 5000) => {
    startTimeRef.current = Date.now() + ms;
  }, []);

  const checkFullscreen = useCallback(() => {
    const isFS = Boolean(getFullscreenElement());
    setIsFullscreen(isFS);
    return isFS;
  }, []);

  const enterFullscreen = useCallback(async (): Promise<boolean> => {
    try {
      if (getFullscreenElement()) {
        setIsFullscreen(true);
        setIsViolating(false);
        return true;
      }

      const elem = document.documentElement;
      if (elem.requestFullscreen) {
        await elem.requestFullscreen();
      } else if (
        (elem as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> })
          .webkitRequestFullscreen
      ) {
        await (
          elem as HTMLElement & { webkitRequestFullscreen: () => Promise<void> }
        ).webkitRequestFullscreen();
      } else if (
        (elem as HTMLElement & { msRequestFullscreen?: () => Promise<void> })
          .msRequestFullscreen
      ) {
        await (
          elem as HTMLElement & { msRequestFullscreen: () => Promise<void> }
        ).msRequestFullscreen();
      }

      extendGracePeriod(5000);
      const isFS = Boolean(getFullscreenElement());
      setIsFullscreen(isFS);
      if (isFS) setIsViolating(false);
      return isFS;
    } catch (err) {
      console.error("Error attempting to enable full-screen mode:", err);
      return false;
    }
  }, [extendGracePeriod]);

  const exitFullscreen = useCallback(async () => {
    try {
      if (!getFullscreenElement()) {
        setIsFullscreen(false);
        return;
      }

      if (document.exitFullscreen) {
        await document.exitFullscreen();
      } else if (
        (document as Document & { webkitExitFullscreen?: () => Promise<void> })
          .webkitExitFullscreen
      ) {
        await (
          document as Document & { webkitExitFullscreen: () => Promise<void> }
        ).webkitExitFullscreen();
      }
      setIsFullscreen(false);
    } catch (err) {
      console.error("Error exiting full-screen mode:", err);
    }
  }, []);

  // Auto re-enter fullscreen after ESC or exit — browsers require a user gesture
  const autoReenterFullscreen = useCallback(async () => {
    if (reenteringRef.current) return;
    reenteringRef.current = true;

    await new Promise((r) => setTimeout(r, 200));

    if (!activeRef.current || getFullscreenElement()) {
      setIsFullscreen(Boolean(getFullscreenElement()));
      reenteringRef.current = false;
      return;
    }

    try {
      const success = await enterFullscreen();
      if (success) {
        setIsViolating(false);
      } else {
        setIsViolating(true);
      }
    } catch {
      setIsViolating(true);
    } finally {
      reenteringRef.current = false;
    }
  }, [enterFullscreen]);

  useEffect(() => {
    if (!isActive) {
      setWarnings(0);
      setIsViolating(false);
      setIsFullscreen(Boolean(getFullscreenElement()));
      return;
    }

    // Check current state immediately
    const currentFS = Boolean(getFullscreenElement());
    setIsFullscreen(currentFS);
    if (!currentFS) {
      setIsViolating(true);
    }

    // Set 5-second grace period from the moment the session becomes active
    startTimeRef.current = Date.now() + 5000;

    const handleViolation = (message: string) => {
      // Avoid double-triggering or acting when inactive
      if (!activeRef.current) return;
      setIsViolating(true);

      // Ignore warnings during startup grace period, but keep isViolating = true to prompt user
      if (Date.now() < startTimeRef.current) return;

      setWarnings((prev) => {
        const nextWarnings = prev + 1;
        if (nextWarnings >= maxWarnings) {
          toast.error(
            "Proctoring Violation: Maximum warnings exceeded. Ending interview session.",
            { duration: 5000 },
          );
          onViolationLimitReached();
        } else {
          toast.error(`${message} ⚠️ Warning ${nextWarnings}/${maxWarnings}`, {
            duration: 4000,
          });
        }
        return nextWarnings;
      });
    };

    // 1. Detect exiting fullscreen
    const handleFullscreenChange = () => {
      if (!activeRef.current) return;
      const fs = Boolean(getFullscreenElement());
      setIsFullscreen(fs);

      if (!fs) {
        handleViolation("Leaving full-screen mode is not allowed!");
        autoReenterFullscreen();
      } else {
        setIsViolating(false);
      }
    };

    // 2. Detect switching tabs or minimizing
    const handleVisibilityChange = () => {
      if (!activeRef.current) return;

      if (document.visibilityState === "hidden") {
        handleViolation("Switching tabs or minimizing the window is not allowed!");
      }
      if (document.visibilityState === "visible") {
        const fs = Boolean(getFullscreenElement());
        setIsFullscreen(fs);
        if (!fs) {
          setIsViolating(true);
          autoReenterFullscreen();
        }
      }
    };

    // 3. Detect losing window focus (clicking outside)
    const handleWindowBlur = () => {
      if (activeRef.current) {
        handleViolation("Please keep focus on the interview screen!");
      }
    };

    // 4. When window regains focus, check fullscreen
    const handleWindowFocus = () => {
      if (activeRef.current) {
        const fs = Boolean(getFullscreenElement());
        setIsFullscreen(fs);
        if (!fs) {
          setIsViolating(true);
          autoReenterFullscreen();
        }
      }
    };

    // 5. User document click handler — if active and not in fullscreen, any click triggers enterFullscreen()
    const handleDocumentClick = async () => {
      if (activeRef.current && !getFullscreenElement()) {
        await enterFullscreen();
      }
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    window.addEventListener("focus", handleWindowFocus);
    document.addEventListener("click", handleDocumentClick, true);

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener(
        "webkitfullscreenchange",
        handleFullscreenChange,
      );
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
      window.removeEventListener("focus", handleWindowFocus);
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, [
    isActive,
    maxWarnings,
    onViolationLimitReached,
    exitFullscreen,
    autoReenterFullscreen,
    enterFullscreen,
  ]);

  return {
    warnings,
    isViolating,
    isFullscreen,
    enterFullscreen,
    exitFullscreen,
    extendGracePeriod,
    checkFullscreen,
  };
}
