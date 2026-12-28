import multer from "multer";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";

export const CV_UPLOAD_DIR = path.join(process.cwd(), "uploads", "cv");
mkdirSync(CV_UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, CV_UPLOAD_DIR),
  filename: (_req, _file, callback) => callback(null, `${randomUUID()}.pdf`),
});

export const uploadCvPdf = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const hasPdfType = file.mimetype === "application/pdf";
    const hasPdfName = path.extname(file.originalname).toLowerCase() === ".pdf";
    if (!hasPdfType || !hasPdfName) {
      callback(new Error("Only PDF files are accepted"));
      return;
    }
    callback(null, true);
  },
});
