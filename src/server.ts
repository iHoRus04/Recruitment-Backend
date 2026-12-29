import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import path from "node:path";
import { fileURLToPath } from "node:url";
import jobRoutes from "./routes/api/jobs.ts";
import cvRoutes from "./routes/api/cvs.ts";
import companiesRoutes from "./routes/api/companies.ts";
import authRoutes from "./routes/api/auth.ts";
import { errorHandler } from "./middlewares/error.middleware.ts";

const DEFAULT_PROD_ORIGINS = ["https://recruitment-project-six.vercel.app"];
const DEFAULT_DEV_ORIGINS = [
  "http://localhost:5173",
  "https://recruitment-project-six.vercel.app",
];

function getAllowedOrigins(env: NodeJS.ProcessEnv): Set<string> {
  const raw = env.CORS_ORIGINS;
  const origins =
    raw && raw.trim()
      ? raw.split(",")
      : env.NODE_ENV === "production"
        ? DEFAULT_PROD_ORIGINS
        : DEFAULT_DEV_ORIGINS;

  return new Set(
    origins
      .map((origin) => origin.trim().replace(/\/+$/, ""))
      // Wildcard "*" must never be allowed alongside credentials: true.
      .filter((origin) => origin.length > 0 && origin !== "*"),
  );
}

export function createApp(env: NodeJS.ProcessEnv = process.env) {
  const app = express();
  const allowedOrigins = getAllowedOrigins(env);

  app.set("trust proxy", 1);
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    }),
  );

  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/jobs", jobRoutes);
  app.use("/api/cv", cvRoutes);
  app.use("/api/companies", companiesRoutes);
  app.use("/api/auth", authRoutes);

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });
  app.use((_req, res) => {
    res.status(404).json({ message: "Route not found" });
  });

  app.use(errorHandler);
  return app;
}

function isDirectEntrypoint(): boolean {
  if (!process.argv[1]) {
    return false;
  }
  const entry = path.resolve(process.argv[1]);
  const current = fileURLToPath(import.meta.url);
  return process.platform === "win32"
    ? entry.toLowerCase() === current.toLowerCase()
    : entry === current;
}

if (isDirectEntrypoint()) {
  const PORT = process.env.PORT || 3000;
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`Server is running at http://localhost:${PORT}`);
  });
}
