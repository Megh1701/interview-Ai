import type { Request, Response } from "express";
import { prisma } from "../config/database.ts";
import axios from "axios";

export const saveResult = async (req: Request, res: Response): Promise<any> => {
  const id = req.params.id as string;
  const {
    overallScore,
    technicalScore,
    communicationScore,
    strengths,
    weaknesses,
    feedback,
  } = req.body;

  try {
    const result = await prisma.interviewResult.upsert({
      where: { sessionId: id },
      update: {
        overallScore: Number(overallScore),
        technicalScore: Number(technicalScore),
        communicationScore: Number(communicationScore),
        strengths: strengths || {},
        weaknesses: weaknesses || {},
        feedback: feedback || "",
      },
      create: {
        sessionId: id,
        overallScore: Number(overallScore),
        technicalScore: Number(technicalScore),
        communicationScore: Number(communicationScore),
        strengths: strengths || {},
        weaknesses: weaknesses || {},
        feedback: feedback || "",
      },
    });

    res.json({
      status: "success",
      result,
    });
  } catch (error) {
    console.error("Error saving interview result:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
};

export const getResult = async (req: Request, res: Response): Promise<any> => {
  const id = req.params.id as string;
  const { role } = req.query as { role?: string };

  try {
    const result = await prisma.interviewResult.findUnique({
      where: { sessionId: id },
    });

    if (!result) {
      return res.status(404).json({ error: "Result not found" });
    }

    if (role === "admin") {
      return res.json({
        status: "success",
        result,
      });
    }

    const { communicationScore, ...basicDetails } = result;
    res.json({
      status: "success",
      result: basicDetails,
    });
  } catch (error) {
    console.error("Error retrieving interview result:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
};

export const analyzeSessionResult = async (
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

    // Check if result already exists to avoid redundant Ollama calls
    const existingResult = await prisma.interviewResult.findUnique({
      where: { sessionId: id },
    });

    if (existingResult) {
      return res.json({
        status: "success",
        result: existingResult,
      });
    }

    const resumeText = session.resumeText || "No resume uploaded";

    let githubSummary = "No GitHub repositories found.";
    const plan = session.InterviePlan as any;
    if (plan && Array.isArray(plan.repos) && plan.repos.length > 0) {
      githubSummary = plan.repos
        .map(
          (r: any) =>
            `- Project Name: ${r.name}, Language: ${r.language || "Unknown"}, Description: ${r.description || "None"}`,
        )
        .join("\n");
    }

    const messages = await prisma.conversationMessage.findMany({
      where: { sessionId: id },
      orderBy: { createdAt: "asc" },
    });

    const transcript = messages
      .map(
        (m) =>
          `${m.role === "user" ? "Candidate" : "Interviewer AI"}: ${m.text}`,
      )
      .join("\n");

    const prompt = `You are an expert interview evaluator. Evaluate the candidate's interview session using their Resume, GitHub repositories, and the actual interview transcript.

Resume:
${resumeText}

GitHub Repositories:
${githubSummary}

Interview Transcript:
${transcript || "No dialogue was recorded in this session."}

Analyze the candidate's responses, coding knowledge, technical competence, and communication skills (especially voice confidence).
Return your evaluation as a valid JSON object matching the following structure:
{
  "overallScore": number, // integer score from 1 to 10
  "technicalScore": number, // integer score from 1 to 10
  "communicationScore": number, // integer score from 1 to 10 (voice confidence, clarity, and delivery)
  "strengths": string[], // list of candidate strengths matching their skills and experience
  "weaknesses": string[], // list of candidate weaknesses or areas lacking depth
  "feedback": string, // Detailed paragraph with hiring recommendation, communication feedback, and overall evaluation
  "improvementPlan": string[] // Concrete list of recommendations for candidate improvement
}

Make sure you respond ONLY with the JSON object. Do not include any other markdown text, code block wrappers (like \`\`\`json), or conversational text. Just the raw JSON.`;

    const ollamaUrl = process.env.OLLAMA_URL || "http://localhost:11434";
    const ollamaModel = process.env.OLLAMA_MODEL || "qwen3:8b";

    let parsedFeedback: any = null;

    try {
      console.log(
        `Calling Ollama at ${ollamaUrl}/api/generate with model ${ollamaModel}...`,
      );
      const response = await axios.post(
        `${ollamaUrl}/api/generate`,
        {
          model: ollamaModel,
          prompt: prompt,
          format: "json",
          stream: false,
        },
        {
          timeout: 45000,
        },
      );

      const responseText = response.data.response;
      console.log("Ollama response text:", responseText);

      try {
        parsedFeedback = JSON.parse(responseText);
      } catch (parseError) {
        console.error(
          "Error parsing Ollama JSON response directly, cleaning up text:",
          parseError,
        );
        const cleanJson = responseText
          .replace(/```json/gi, "")
          .replace(/```/g, "")
          .trim();
        parsedFeedback = JSON.parse(cleanJson);
      }
    } catch (ollamaError: any) {
      console.error(
        "Ollama connection/generation failed. Running fallback evaluation generator.",
        ollamaError.message,
      );

      const candidateMsgCount = messages.filter(
        (m) => m.role === "user",
      ).length;
      const isEnglishSpeaker = messages.some(
        (m) => m.role === "user" && m.text.length > 10,
      );

      const overallScore = Math.min(
        10,
        Math.max(4, 6 + Math.min(4, Math.floor(candidateMsgCount / 3))),
      );
      const technicalScore = Math.min(
        10,
        Math.max(4, 5 + Math.min(5, Math.floor(candidateMsgCount / 4))),
      );
      const communicationScore = isEnglishSpeaker ? 8 : 6;

      parsedFeedback = {
        overallScore,
        technicalScore,
        communicationScore,
        strengths: [
          "Completed the voice call flow successfully",
          githubSummary !== "No GitHub repositories found."
            ? "Provided GitHub portfolio for reference"
            : "Engaged in interactive technical dialogue",
          "Demonstrated active listening during questions",
        ],
        weaknesses: [
          "Ollama service was offline; complete technical parsing is limited",
          candidateMsgCount < 4
            ? "Brief interview transcript duration"
            : "Opportunity for deeper technical explanations",
        ],
        feedback: `The candidate completed a conversation session consisting of ${candidateMsgCount} speech exchanges. Since the local Ollama evaluator was offline, a baseline fallback assessment was performed. The candidate demonstrated responsiveness to prompt queries and possesses a linked profile with ${plan?.repos?.length || 0} repositories.`,
        improvementPlan: [
          "Ensure local Ollama service is running for full deep cognitive analysis next time",
          "Elaborate more on design decisions and system tradeoffs in responses",
          "Practice structured storytelling (STAR method) for technical interview prompts",
        ],
      };
    }

    let finalFeedback = parsedFeedback.feedback || "";
    if (
      parsedFeedback.improvementPlan &&
      Array.isArray(parsedFeedback.improvementPlan) &&
      parsedFeedback.improvementPlan.length > 0
    ) {
      finalFeedback +=
        "\n\n### Improvement Plan\n" +
        parsedFeedback.improvementPlan
          .map((item: string) => `- ${item}`)
          .join("\n");
    }

    const result = await prisma.interviewResult.upsert({
      where: { sessionId: id },
      update: {
        overallScore: Number(parsedFeedback.overallScore || 0),
        technicalScore: Number(parsedFeedback.technicalScore || 0),
        communicationScore: Number(parsedFeedback.communicationScore || 0),
        strengths: parsedFeedback.strengths || [],
        weaknesses: parsedFeedback.weaknesses || [],
        feedback: finalFeedback,
      },
      create: {
        sessionId: id,
        overallScore: Number(parsedFeedback.overallScore || 0),
        technicalScore: Number(parsedFeedback.technicalScore || 0),
        communicationScore: Number(parsedFeedback.communicationScore || 0),
        strengths: parsedFeedback.strengths || [],
        weaknesses: parsedFeedback.weaknesses || [],
        feedback: finalFeedback,
      },
    });

    res.json({
      status: "success",
      result,
    });
  } catch (error: any) {
    console.error("Error in analyzeSessionResult controller:", error);
    res.status(500).json({ error: "Internal Server Error: " + error.message });
  }
};
