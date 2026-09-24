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

    const warningMsg = messages.find(
      (m) => m.role === "system" && m.text.startsWith("PROCTORING_WARNINGS:"),
    );
    const proctoringWarnings = warningMsg
      ? parseInt(warningMsg.text.split(":")[1]?.trim() || "0") || 0
      : 0;

    const transcript = messages
      .filter((m) => m.role !== "system")
      .map(
        (m) =>
          `${m.role === "user" ? "Candidate" : "Interviewer AI"}: ${m.text}`,
      )
      .join("\n");

    const prompt = `You are a strict, honest, and uncompromising Principal Engineer & Technical Hiring Lead evaluating a candidate's technical interview session.

CRITICAL EVALUATION DIRECTIVES:
1. BE STRICT AND HONEST: Do NOT inflate scores or award polite "participation scores". Evaluate strictly on technical substance, depth, clarity, and correctness.
2. DISQUALIFY SHORT / VAGUE RESPONSES: If candidate responses are brief (1-2 sentences), vague, generic, or lack technical depth, the Technical Score MUST be low (1 to 4 out of 10).
3. SCORE SCALE:
   - 1-3: Poor / Failing — Barely answered, generic non-technical replies, major gaps, or short transcript.
   - 4-5: Below Average — Superficial knowledge, missing implementation details, high hesitation.
   - 6-7: Competent — Clear technical explanations with good depth and vocabulary.
   - 8-10: Exceptional — Deep system architecture mastery, highly detailed and precise.
4. PROCTORING INTEGRITY: Deduct 2 points from overallScore and technicalScore for EACH proctoring warning logged.

Resume:
${resumeText}

GitHub Repositories:
${githubSummary}

Proctoring Security Log:
Candidate Proctoring Warnings: ${proctoringWarnings} warning(s) recorded (for leaving full screen mode or switching tabs).
${proctoringWarnings > 0 ? "IMPORTANT: Candidate committed proctoring violations (exited full screen / tab switching). Penalize overall & technical scores heavily, and document under weaknesses." : "Clean proctoring log."}

Interview Transcript:
${transcript || "No dialogue was recorded in this session."}

Return your evaluation ONLY as a valid JSON object with exact structure:
{
  "overallScore": number, // integer score from 1 to 10 (STRICT, non-inflated)
  "overallScoreReason": string, // Honest breakdown of earned vs lost points
  "technicalScore": number, // integer score from 1 to 10 (based strictly on technical depth)
  "technicalScoreReason": string, // Specific technical depth evaluation with exact transcript examples
  "communicationScore": number, // integer score from 1 to 10 (clarity, confidence, structure)
  "communicationScoreReason": string, // Voice delivery, pacing, and response length evaluation
  "strengths": string[], // Honest candidate strengths
  "weaknesses": string[], // Candid weaknesses & technical knowledge gaps
  "feedback": string, // Rigorous hiring recommendation & evaluation breakdown
  "improvementPlan": string[] // Concrete action items to reach production-grade competence
}

Make sure you respond ONLY with the JSON object. Do not include any other markdown text, code block wrappers (like \`\`\`json), or conversational text. Just raw JSON.`;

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
        "Ollama connection/generation failed. Running strict fallback evaluation generator.",
        ollamaError.message,
      );

      const candidateUserMsgs = messages.filter((m) => m.role === "user");
      const candidateMsgCount = candidateUserMsgs.length;
      const totalCharLength = candidateUserMsgs.reduce(
        (acc, m) => acc + m.text.trim().length,
        0,
      );
      const avgCharLength =
        candidateMsgCount > 0 ? totalCharLength / candidateMsgCount : 0;

      let overallScore = 3;
      let technicalScore = 3;
      let communicationScore = 4;

      if (candidateMsgCount === 0 || totalCharLength < 20) {
        // Negligible or no speech
        overallScore = 1;
        technicalScore = 1;
        communicationScore = 2;
      } else if (avgCharLength < 40 || candidateMsgCount < 3) {
        // Very brief / surface-level one-liner answers
        overallScore = Math.min(4, Math.max(2, 2 + Math.floor(avgCharLength / 25)));
        technicalScore = Math.min(4, Math.max(2, 1 + Math.floor(avgCharLength / 30)));
        communicationScore = Math.min(5, Math.max(3, 3 + Math.floor(avgCharLength / 35)));
      } else {
        // Detailed answers
        overallScore = Math.min(9, Math.max(5, 5 + Math.floor(candidateMsgCount / 2)));
        technicalScore = Math.min(9, Math.max(4, 4 + Math.floor(avgCharLength / 90)));
        communicationScore = Math.min(9, Math.max(5, 5 + Math.floor(avgCharLength / 70)));
      }

      // Apply strict penalty for proctoring violations
      if (proctoringWarnings > 0) {
        const penalty = proctoringWarnings * 2;
        overallScore = Math.max(1, overallScore - penalty);
        technicalScore = Math.max(1, technicalScore - penalty);
      }

      parsedFeedback = {
        overallScore,
        overallScoreReason: `You scored ${overallScore}/10 overall. ${candidateMsgCount === 0 ? "You provided no verbal answers during the session." : avgCharLength < 40 ? `Your responses were brief (average ${Math.round(avgCharLength)} characters per reply), lacking required technical detail.` : `You completed ${candidateMsgCount} exchanges with adequate detail.`} ${proctoringWarnings > 0 ? `Deducted ${proctoringWarnings * 2} points due to ${proctoringWarnings} proctoring warning(s).` : ""}`,
        technicalScore,
        technicalScoreReason: `Technical score is ${technicalScore}/10. ${candidateMsgCount === 0 ? "No technical answers were given." : avgCharLength < 40 ? "Your answers lacked depth, specific framework knowledge, architectural rationale, or code concepts." : "Demonstrated moderate technical engagement."} ${githubSummary !== "No GitHub repositories found." ? `Linked GitHub portfolio (${plan?.repos?.length || 0} repos) noted.` : "No GitHub portfolio attached."}`,
        communicationScore,
        communicationScoreReason: `Voice confidence score is ${communicationScore}/10. ${avgCharLength < 40 ? "Responses were overly brief or hesitant, limiting fluency evaluation." : "Communicated clearly with structured sentence delivery."}`,
        strengths: [
          ...(candidateMsgCount > 0
            ? ["Participated in voice interview flow"]
            : []),
          ...(githubSummary !== "No GitHub repositories found."
            ? ["Provided GitHub portfolio for review"]
            : []),
        ],
        weaknesses: [
          ...(candidateMsgCount === 0 || avgCharLength < 40
            ? ["Responses were extremely short and lacked technical depth"]
            : []),
          ...(proctoringWarnings > 0
            ? [`Proctoring Violation: Received ${proctoringWarnings} warning(s) for leaving full screen / switching tabs.`]
            : []),
          "Need deeper explanation of architectural patterns and tradeoffs",
        ],
        feedback: `Strict Evaluation: The candidate completed ${candidateMsgCount} dialogue exchange(s) with an average length of ${Math.round(avgCharLength)} characters. ${avgCharLength < 40 ? "Answers were too brief for a senior technical assessment." : "Basic engagement observed."} ${proctoringWarnings > 0 ? `⚠️ Integrity Note: ${proctoringWarnings} proctoring warning(s) recorded.` : ""}`,
        improvementPlan: [
          "Provide detailed, structured technical explanations using the STAR method",
          "Explain underlying mechanisms (e.g. data structures, async runtime, state management)",
          "Maintain strict full screen compliance throughout proctored assessments",
        ],
      };
    }

    // Build structured feedback with per-score reasons embedded
    let finalFeedback = "";

    // Embed per-score reasons as structured sections
    if (parsedFeedback.overallScoreReason) {
      finalFeedback += `### Overall Score Reason\n${parsedFeedback.overallScoreReason}\n\n`;
    }
    if (parsedFeedback.technicalScoreReason) {
      finalFeedback += `### Technical Score Reason\n${parsedFeedback.technicalScoreReason}\n\n`;
    }
    if (parsedFeedback.communicationScoreReason) {
      finalFeedback += `### Voice Confidence Score Reason\n${parsedFeedback.communicationScoreReason}\n\n`;
    }

    if (proctoringWarnings > 0) {
      finalFeedback += `### Proctoring & Integrity Report\n⚠️ **Proctoring Warnings Recorded:** Candidate accumulated **${proctoringWarnings} warning(s)** during the session for exiting full screen or tab switching. Deductions have been applied to the overall and technical evaluation scores.\n\n`;
    }

    // Add main feedback
    if (parsedFeedback.feedback) {
      finalFeedback += `### General Assessment\n${parsedFeedback.feedback}`;
    }

    // Add improvement plan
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

