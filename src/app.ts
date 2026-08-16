import express, { type Express, type NextFunction, type Request, type Response } from "express";
import { eventsRouter } from "./routes/eventsRoutes";
import { donationsRouter } from "./routes/donationsRoutes";
import { volunteersRouter } from "./routes/volunteersRoutes";
import { auditLogsRouter } from "./routes/auditLogsRoutes";
import { env } from "./config/env";

export function createApp(): Express {
  const app = express();

  app.use(express.json());

  // Minimal, dependency-free CORS support so the React dashboard (served from a
  // different local dev port) can call this API directly. Only origins in
  // env.corsOrigins (CORS_ORIGIN) are reflected back; unlisted origins get no
  // CORS header at all, so browsers block the cross-origin request.
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && env.corsOrigins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
    }
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  app.use("/events", eventsRouter);
  app.use("/donations", donationsRouter);
  app.use("/volunteers", volunteersRouter);
  app.use("/audit-logs", auditLogsRouter);

  // Malformed JSON bodies are also a form of malformed event input.
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && "body" in err) {
      res.status(400).json({ error: "Malformed event", details: ["Request body must be valid JSON"] });
      return;
    }
    next(err);
  });

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    // eslint-disable-next-line no-console
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  });

  return app;
}
