import type { Request, Response } from "express";
import fs from "fs";
import axios from "axios";
import cloudinary, { ensureCloudinaryConfig } from "../config/cloudinary.ts";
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

export const getSession = async (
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
    res.json({
      status: "success",
      session: {
        id: session.id,
        githubUrl: session.githubUrl,
        plan: session.InterviePlan,
        resumeText: session.resumeText,
      },
    });
  } catch (error) {
    console.error("Error fetching session:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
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
  const { messages, warnings } = req.body;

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

    if (typeof warnings === "number" && warnings > 0) {
      await prisma.conversationMessage.create({
        data: {
          sessionId: id,
          role: "system",
          text: `PROCTORING_WARNINGS: ${warnings}`,
        },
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

const isCloudinaryConfigured = () => {
  const { cloudName, apiKey, apiSecret } = ensureCloudinaryConfig();
  return Boolean(cloudName && apiKey && apiSecret);
};

export const uploadRecording = async (
  req: Request,
  res: Response,
): Promise<any> => {
  const id = req.params.id as string;
  const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;

  const recordingFile = files?.recording?.[0];
  const webcamFile = files?.webcam?.[0];

  console.log(`📁 Upload endpoint hit for session ${id}:`);
  if (recordingFile) {
    console.log(`   Screen recording: ${recordingFile.originalname}, ${recordingFile.size} bytes, mimetype: ${recordingFile.mimetype}`);
  }
  if (webcamFile) {
    console.log(`   Webcam recording: ${webcamFile.originalname}, ${webcamFile.size} bytes, mimetype: ${webcamFile.mimetype}`);
  }

  if (!recordingFile && !webcamFile) {
    return res.status(400).json({ error: "No recording files uploaded" });
  }

  const cleanFile = (filePath: string) => {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch (err) {
      console.warn(`Failed to clean up file ${filePath}:`, err);
    }
  };

  const cleanFiles = () => {
    if (recordingFile) cleanFile(recordingFile.path);
    if (webcamFile) cleanFile(webcamFile.path);
  };

  if (!isCloudinaryConfigured()) {
    cleanFiles();
    return res.status(503).json({
      error:
        "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in your backend .env file.",
    });
  }

  // Helper: upload a single file directly to Cloudinary REST API with signature
  const uploadToCloudinary = async (
    filePath: string,
    publicId: string,
    label: string,
    retries = 2,
  ): Promise<string | undefined> => {
    if (!fs.existsSync(filePath)) {
      console.error(`❌ ${label}: File does not exist at ${filePath}`);
      return undefined;
    }

    const fileSize = fs.statSync(filePath).size;
    if (fileSize < 100) {
      console.warn(`${label} too small (${fileSize} bytes), skipping upload`);
      cleanFile(filePath);
      return undefined;
    }

    const { cloudName, apiKey, apiSecret } = ensureCloudinaryConfig();
    console.log(
      `☁️  Uploading ${label} to Cloudinary for session ${id} (${(fileSize / (1024 * 1024)).toFixed(2)} MB, ${fileSize} bytes)...`,
    );

    for (let attempt = 1; attempt <= retries + 1; attempt++) {
      try {
        const timestamp = Math.round(Date.now() / 1000);
        const folder = "interview-recordings";

        const paramsToSign = {
          folder,
          overwrite: "true",
          public_id: publicId,
          timestamp,
        };

        const signature = cloudinary.utils.api_sign_request(
          paramsToSign,
          apiSecret,
        );

        const fileData = fs.readFileSync(filePath);
        const file = new File([fileData], `${publicId}.webm`, { type: "video/webm" });

        const formData = new FormData();
        formData.append("file", file);
        formData.append("api_key", apiKey);
        formData.append("timestamp", timestamp.toString());
        formData.append("signature", signature);
        formData.append("folder", folder);
        formData.append("public_id", publicId);
        formData.append("overwrite", "true");

        const uploadRes = await fetch(
          `https://api.cloudinary.com/v1_1/${cloudName}/video/upload`,
          {
            method: "POST",
            body: formData,
          },
        );

        const json = (await uploadRes.json()) as any;
        if (uploadRes.ok && json.secure_url) {
          console.log(`✅ ${label} uploaded successfully: ${json.secure_url}`);
          cleanFile(filePath);
          return json.secure_url;
        } else {
          console.error(
            `❌ ${label} upload attempt ${attempt}/${retries + 1} failed:`,
            json.error?.message || JSON.stringify(json),
          );
          if (attempt > retries) {
            cleanFile(filePath);
            return undefined;
          }
        }
      } catch (uploadError: any) {
        console.error(
          `❌ ${label} upload attempt ${attempt}/${retries + 1} network error:`,
          uploadError?.message || uploadError,
        );
        if (attempt > retries) {
          cleanFile(filePath);
          return undefined;
        }
      }
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
    cleanFile(filePath);
    return undefined;
  };

  try {
    const session = await prisma.interviewSession.findUnique({
      where: { id },
    });

    if (!session) {
      cleanFiles();
      return res.status(404).json({ error: "Session not found" });
    }

    res.json({
      status: "processing",
      message: "Recordings received, uploading to Cloudinary in background.",
    });

    (async () => {
      try {
        let videoUrl: string | undefined = undefined;
        let webcamUrl: string | undefined = undefined;

        if (recordingFile) {
          videoUrl = await uploadToCloudinary(
            recordingFile.path,
            `session_${id}_screen`,
            "Screen recording",
          );
        }

        if (webcamFile) {
          webcamUrl = await uploadToCloudinary(
            webcamFile.path,
            `session_${id}_webcam`,
            "Webcam recording",
          );
        }

        if (videoUrl || webcamUrl) {
          await prisma.interviewSession.update({
            where: { id },
            data: {
              ...(videoUrl && { videoUrl }),
              ...(webcamUrl && { webcamUrl }),
            },
          });
          console.log(`🎉 Background Cloudinary upload complete for session ${id}!`);
        } else {
          console.warn(`⚠️ Background upload completed for session ${id} but no Cloudinary URLs were generated.`);
        }
      } catch (bgError: any) {
        console.error(`❌ Error in background Cloudinary upload task:`, bgError?.message || bgError);
      } finally {
        cleanFiles();
      }
    })();
  } catch (error: any) {
    console.error("Error in uploadRecording controller:", error?.message);
    cleanFiles();
    if (!res.headersSent) {
      res.status(500).json({ error: "Internal server error" });
    }
  }
};
