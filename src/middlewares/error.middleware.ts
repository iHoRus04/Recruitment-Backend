import type { ErrorRequestHandler } from "express";
import multer from "multer";

export const errorHandler: ErrorRequestHandler = (
  error,
  _req,
  res,
  next,
) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof multer.MulterError) {
    const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    return res.status(status).json({
      message: error.code === "LIMIT_FILE_SIZE"
        ? "PDF file must be 5 MB or smaller"
        : "Invalid file upload",
    });
  }
  if (error instanceof Error && error.message === "Only PDF files are accepted") {
    return res.status(400).json({ message: error.message });
  }

  console.error(error);

  return res.status(500).json({
    message: "Internal server error",
  });
};
