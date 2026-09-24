import { Router } from "express";
import multer from "multer";
import {
  startSession,
  getSession,
  negotiateSession,
  stopSession,
  getSessionMessages,
  restartSession,
  uploadRecording,
} from "../controllers/session.controller.ts";
import {
  saveResult,
  getResult,
  analyzeSessionResult,
} from "../controllers/result.controller.ts";

const upload = multer({ dest: "uploads/" });
const router = Router();

router.post("/start", upload.single("resume"), startSession);
router.get("/Interviewsession/:id", getSession);
router.post("/Interviewsession/:id", negotiateSession);

router.post("/Interviewsession/:id/stop", stopSession);
router.get("/Interviewsession/:id/messages", getSessionMessages);
router.post("/Interviewsession/:id/restart", restartSession);
router.post(
  "/Interviewsession/:id/upload",
  upload.fields([
    { name: "recording", maxCount: 1 },
    { name: "webcam", maxCount: 1 },
  ]),
  uploadRecording,
);

router.post("/Interviewsession/:id/analyze", analyzeSessionResult);
router.post("/Interviewsession/:id/result", saveResult);
router.get("/Interviewsession/:id/result", getResult);

export default router;
