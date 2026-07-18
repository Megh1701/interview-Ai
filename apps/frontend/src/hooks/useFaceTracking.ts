import { useEffect } from "react";
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { toast } from "sonner";

export function useFaceTracking(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  isActive: boolean,
) {
  useEffect(() => {
    if (!isActive) return;

    let faceLandmarker: FaceLandmarker | null = null;
    let animationId: number;
    let lastDirection: string | null = null;
    let isCancelled = false;
    let lastFaceDetected: boolean | null = null;
    function detect() {
      if (isCancelled || !faceLandmarker) return;

      const video = videoRef.current;

      if (video && video.readyState >= 2) {
        const result = faceLandmarker.detectForVideo(video, performance.now());

        const faceDetected = result.faceLandmarks.length > 0;

        if (faceDetected !== lastFaceDetected) {
          if (faceDetected) {
            toast.success("Face detected ✅", { id: "face-detection" });
          } else {
            toast.error("Please look at the screen! Face not detected. ⚠️", {
              id: "face-detection",
            });
            toast.dismiss("face-direction");
          }
          lastFaceDetected = faceDetected;

          if (!faceDetected) {
            lastDirection = null;
          }
        }

        if (result.faceLandmarks.length > 0) {
          const landmarks = result.faceLandmarks[0];
          if (!landmarks) return;

          const nose = landmarks[1];
          const leftEye = landmarks[33];
          const rightEye = landmarks[263];

          if (!nose || !leftEye || !rightEye) return;

          const eyeCenterX = (leftEye.x + rightEye.x) / 2;
          const eyeCenterY = (leftEye.y + rightEye.y) / 2;

          const diffX = nose.x - eyeCenterX;
          const diffY = nose.y - eyeCenterY;

          let direction = "CENTER";

          if (diffX > 0.035) {
            direction = "LOOKING RIGHT";
          } else if (diffX < -0.035) {
            direction = "LOOKING LEFT";
          } else if (diffY > 0.035) {
            direction = "LOOKING DOWN";
          } else if (diffY < -0.035) {
            direction = "LOOKING UP";
          }

          if (direction !== lastDirection) {
            if (direction === "CENTER") {
              toast.dismiss("face-direction");
            } else {
              const cleanDir = direction.toLowerCase().replace("looking ", "");
              toast.warning(
                `Please look at the screen (looking ${cleanDir}) ⚠️`,
                { id: "face-direction" },
              );
            }
            lastDirection = direction;
          }
        }
      }

      animationId = requestAnimationFrame(detect);
    }

    (async () => {
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            displaySurface: "monitor",
          },
          audio: true,
        });

        const videoTrack = screenStream.getVideoTracks()[0];

        if (!videoTrack) {
          console.log("No video track found");
          return;
        }

        const settings = videoTrack.getSettings();
        console.log(settings.displaySurface);

        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm",
        );

        faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task",
          },
          runningMode: "VIDEO",
          numFaces: 1,
        });

        if (!isCancelled) {
          detect();
        }
      } catch (error) {
        console.error("Initialization failed:", error);
      }
    })();

    return () => {
      isCancelled = true;
      cancelAnimationFrame(animationId);
      faceLandmarker?.close();
    };
  }, [videoRef, isActive]);
}
