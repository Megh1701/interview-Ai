import type { Request, Response } from "express";
import fs from "fs";
import axios from "axios";
import cloudinary from "../config/cloudinary.ts";
import { PDFParse } from "pdf-parse";
import { prisma } from "../config/database.ts";

export const startSession = async (
  req: Request,
  res: Response,
): Promise<any> => {
  const githubUrl = req.body.githubUrl;
  const resume = req.file;

  console.log(githubUrl);
  console.log(resume);
  let parsedData: any = null;
  let resumeText = "";
  if (resume) {
    try {
      const dataBuffer = fs.readFileSync(resume.path);
      const parser = new PDFParse({ data: dataBuffer });
      parsedData = await parser.getText();
      resumeText =
        typeof parsedData === "string" ? parsedData : parsedData?.text || "";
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
      resumeText: resumeText || "",
      InterviePlan: {
        repos: Array.isArray(userRepo.data)
          ? userRepo.data.map((r: any) => ({
              name: r.name,
              description: r.description || "",
              language: r.language || "",
            }))
          : [],
      },
      userId: defaultUser.id,
    },
  });

  res.json({
    status: "success",
    id: session.id,
  });
};

export const negotiateSession = async (
  req: Request,
  res: Response,
): Promise<any> => {
  const id = req.params.id as string;

  try {
    const session = await prisma.interviewSession.findUnique({
      where: { id },
    });

    if (!session) {
      return res.status(404).json({ error: "Session not found" });
    }

    const resumeContent = session.resumeText || "No resume uploaded";

    let repoSummary = "No GitHub repositories found.";
    const plan = session.InterviePlan as any;
    if (plan && Array.isArray(plan.repos) && plan.repos.length > 0) {
      repoSummary = plan.repos
        .map(
          (r: any) =>
            `- Project Name: ${r.name}, Language: ${r.language || "Unknown"}, Description: ${r.description || "None"}`,
        )
        .join("\n");
    }

    const instructions = `You are conducting a quick 1-minute test technical voice interview.
    
Candidate Resume:
${resumeContent.slice(0, 3000)}

Candidate GitHub Projects:
${repoSummary}

Rules:
1. Ask exactly ONE conceptual or project-based technical question based on their resume or projects. Do not ask multiple questions.
2. Keep your question extremely short and direct (under 2 sentences).
3. Once the candidate answers this single question, evaluate the response briefly, conclude the interview (e.g., 'Thank you for your response, that concludes our quick 1-minute test interview.'), and do not ask any further questions.
4. Do not include conversational filler or pleasantries.`;

    const dynamicSessionConfig = {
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
      instructions,
    };

    const fd = new FormData();
    fd.set("sdp", req.body);
    fd.set("session", JSON.stringify(dynamicSessionConfig));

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
    console.error("Error negotiating Interview session:", error);
    res.status(500).send("Internal Server Error");
  }
};

export const stopSession = async (
  req: Request,
  res: Response,
): Promise<any> => {
  const id = req.params.id as string;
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
};

export const getSessionMessages = async (
  req: Request,
  res: Response,
): Promise<any> => {
  const id = req.params.id as string;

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
};

export const restartSession = async (
  req: Request,
  res: Response,
): Promise<any> => {
  const id = req.params.id as string;

  try {
    const originalSession = await prisma.interviewSession.findUnique({
      where: { id },
    });

    if (!originalSession) {
      return res.status(404).json({ error: "Session not found" });
    }

    const newSession = await prisma.interviewSession.create({
      data: {
        githubUrl: originalSession.githubUrl,
        parsedText: originalSession.parsedText || {},
        resumeText: originalSession.resumeText || "",
        InterviePlan: originalSession.InterviePlan || {},
        userId: originalSession.userId,
        Status: "PROCESSING",
      },
    });

    res.json({
      status: "success",
      id: newSession.id,
    });
  } catch (error) {
    console.error("Error restarting session:", error);
    res.status(500).json({ error: "Failed to restart session" });
  }
};

export const uploadRecording = async (
  req: Request,
  res: Response,
): Promise<any> => {
  const id = req.params.id as string;
  const file = req.file;

  if (!file) {
    return res.status(400).json({ error: "No recording file uploaded" });
  }

  try {
    const session = await prisma.interviewSession.findUnique({
      where: { id },
    });

    if (!session) {
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
      return res.status(404).json({ error: "Session not found" });
    }

    console.log(
      `Uploading recording to Cloudinary for session ${id} from path ${file.path}...`,
    );

    const result = await cloudinary.uploader.upload(file.path, {
      resource_type: "video",
      folder: "interview-recordings",
      public_id: `session_${id}`,
    });

    if (fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
    }

    const updatedSession = await prisma.interviewSession.update({
      where: { id },
      data: {
        videoUrl: result.secure_url,
      },
    });

    res.json({
      status: "success",
      videoUrl: result.secure_url,
      session: updatedSession,
    });
  } catch (error: any) {
    console.error("Error uploading to Cloudinary:", error);
    if (file && fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
    }
    res
      .status(500)
      .json({ error: "Failed to upload recording: " + error.message });
  }
};
