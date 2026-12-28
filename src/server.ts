import express from "express";
import cors from "cors";
import jobRoutes from "./routes/api/jobs.ts";
import cvRoutes from "./routes/api/cvs.ts";
import companiesRoutes from "./routes/api/companies.ts";
import authRoutes from "./routes/api/auth.ts";
import { errorHandler } from "./middlewares/error.middleware.ts";
import cookieParser from "cookie-parser";

const app = express();
const PORT = process.env.PORT || 3000;
app.use(
  cors({
    origin: "https://recruitment-backend-nik7.onrender.com",
    credentials: true,
  }),
);

app.use(express.json());
app.use(cookieParser());
app.use("/api/jobs", jobRoutes);
app.use("/api/cv", cvRoutes);
app.use("/api/companies", companiesRoutes);
app.use("/api/auth", authRoutes);

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});
app.use((_req, res) => {
  res.status(404).json({ message: "Route not found" });
});

app.use(errorHandler);
app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});
