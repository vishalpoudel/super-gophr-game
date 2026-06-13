import express, { type Request, type Response } from "express";
import { listNotifications } from "./db.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");

  // Health check.
  app.get("/health", (_req: Request, res: Response) => {
    res.status(200).json({ status: "ok" });
  });

  // Returns the calling player's notifications (newest first).
  // The gateway is the only ingress; it forwards a trusted X-Player-Id header.
  app.get("/notifications", async (req: Request, res: Response) => {
    const playerId = req.header("X-Player-Id");
    if (!playerId) {
      res.status(401).json({ error: "missing X-Player-Id header" });
      return;
    }

    try {
      const rows = await listNotifications(playerId);
      res.status(200).json(rows);
    } catch (err) {
      console.error("failed to list notifications", err);
      res.status(500).json({ error: "internal error" });
    }
  });

  return app;
}
