import { Server as HttpServer } from "http";
import { WebSocketServer } from "ws";
import { prisma } from "../config/database.ts";

export const setupWebSocket = (server: HttpServer) => {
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

  return wss;
};
