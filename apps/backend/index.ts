import express from "express";
import cors from "cors";
import axios from "axios";
import multer from "multer";
import fs from "fs";
import { PDFParse } from "pdf-parse";
import pg from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.ts";
import { rateLimit } from "express-rate-limit";
import http from "http";
import { WebSocketServer } from "ws";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });
const app = express();
const server = http.createServer(app);
const PORT = 3001;

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    status: "error",
    message:
      "Too many requests from this IP, please try again after 15 minutes",
  },
});

app.use(express.text({ type: ["application/sdp", "text/plain"] }));
app.use(cors());
app.use(express.json());
app.use("/api", limiter);
const upload = multer({
  dest: "uploads/",
});

app.post("/api/v1/start", upload.single("resume"), async (req, res) => {
  const githubUrl = req.body.githubUrl;
  const resume = req.file;

  console.log(githubUrl);
  console.log(resume);
  let parsedData: any = null;
  if (resume) {
    try {
      const dataBuffer = fs.readFileSync(resume.path);
      const parser = new PDFParse({ data: dataBuffer });
      parsedData = await parser.getText();
    } catch (pdfError) {
      console.error("Error parsing PDF:", pdfError);
    }
  }

  const githubUsername = githubUrl.replace(/\/$/, "").split("/").at(-1);

  const userRepo = await axios.get(
    `https://api.github.com/users/${githubUsername}/repos`,
  );

  const defaultUser = await prisma.user.upsert({
    where: { email: "candidate@example.com" },
    update: {},
    create: {
      email: "candidate@example.com",
      name: "Candidate",
    },
  });

  const session = await prisma.interviewSession.create({
    data: {
      githubUrl,
      parsedText: parsedData || {},
      resumeText: parsedData?.text || "",
      InterviePlan: {},
      userId: defaultUser.id,
    },
  });
  res.json({
    status: "success",
    id: session.id,
  });
});

const sessionConfig = {
  type: "realtime",
  model: "gpt-realtime-mini",
  audio: {
    input: {
      transcription: {
        model: "gpt-4o-mini-transcribe",
      },
    },
    output: {
      voice: "marin",
    },
  },
  instructions:
    "You are a technical interviewer. Keep responses short and ask one question at a time.",
};
app.post("/api/v1/Interviewsession", async (req, res) => {
  try {
    const fd = new FormData();

    fd.set("sdp", req.body);
    fd.set("session", JSON.stringify(sessionConfig));

    const r = await fetch("https://api.openai.com/v1/realtime/calls", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        "OpenAI-Safety-Identifier": "candidate-user",
      },
      body: fd,
    });

    const text = await r.text();

    console.log("OpenAI Status:", r.status);
    console.log("OpenAI Response:", text.slice(0, 500));

    if (!r.ok) {
      return res.status(r.status).send(text);
    }

    res.type("application/sdp").send(text);
  } catch (error) {
    console.error(error);
    res.status(500).send("Internal Server Error");
  }
});

app.post("/api/v1/Interviewsession/:id/stop", async (req, res) => {
  const { id } = req.params;
  const { messages } = req.body;

  try {
    const session = await prisma.interviewSession.findUnique({
      where: { id },
    });

    if (!session) {
      return res.status(404).json({ error: "Session not found" });
    }

    if (messages && Array.isArray(messages) && messages.length > 0) {
      await prisma.conversationMessage.createMany({
        data: messages.map((m: any) => ({
          sessionId: id,
          role: m.role,
          text: m.text,
        })),
      });
    }

    const updatedSession = await prisma.interviewSession.update({
      where: { id },
      data: { Status: "COMPLETED" },
    });

    res.json({
      status: "success",
      session: updatedSession,
    });
  } catch (error) {
    console.error("Error stopping session:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

app.get("/api/v1/Interviewsession/:id/messages", async (req, res) => {
  const { id } = req.params;

  try {
    const messages = await prisma.conversationMessage.findMany({
      where: { sessionId: id },
      orderBy: { createdAt: "asc" },
    });

    res.json({
      status: "success",
      messages,
    });
  } catch (error) {
    console.error("Error retrieving conversation messages:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

const wss = new WebSocketServer({ noServer: true });

wss.on("connection", (ws) => {
  let currentSessionId: string | null = null;
  console.log("WebSocket client connected to transcript sideband");

  ws.on("message", async (data) => {
    try {
      const message = JSON.parse(data.toString());
      console.log("WebSocket sideband received event:", message);

      if (message.type === "init") {
        currentSessionId = message.sessionId;
        console.log(
          `WebSocket sideband associated with session: ${currentSessionId}`,
        );
      } else if (message.type === "message") {
        const { role, text } = message;
        if (currentSessionId && role && text) {
          console.log(
            `Saving real-time message to DB for session ${currentSessionId}: [${role}] ${text}`,
          );
          await prisma.conversationMessage.create({
            data: {
              sessionId: currentSessionId,
              role,
              text,
            },
          });
        }
      }
    } catch (err) {
      console.error("Error processing WebSocket message:", err);
    }
  });

  ws.on("close", () => {
    console.log(
      `WebSocket client disconnected for session: ${currentSessionId}`,
    );
  });
});

server.on("upgrade", (request, socket, head) => {
  wss.handleUpgrade(request, socket, head, (ws) => {
    wss.emit("connection", ws, request);
  });
});

server.listen(PORT, () => {
  console.log(`🚀 Backend server running at http://localhost:${PORT}`);
});
