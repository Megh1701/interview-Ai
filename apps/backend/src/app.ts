import express from "express";
import cors from "cors";
import http from "http";
import apiRoutes from "./routes/api.routes.ts";
import { limiter } from "./config/rate-limiter.ts";
import { setupWebSocket } from "./socket/sideband.socket.ts";

const app = express();
const server = http.createServer(app);

app.use(express.text({ type: ["application/sdp", "text/plain"] }));
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    credentials: true,
  }),
);
app.use(express.json());
app.use("/api", limiter);
app.use("/api/v1", apiRoutes);

setupWebSocket(server);

export { app, server };
