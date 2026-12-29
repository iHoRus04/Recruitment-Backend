import type { ErrorRequestHandler } from "express";
import multer from "multer";
import { Prisma } from "../../generated/prisma/client.ts";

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

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2025") {
      return res.status(404).json({ message: "Resource not found" });
    }
    if (error.code === "P2002") {
      return res.status(409).json({ message: "Resource already exists" });
    }
  }

  console.error(error);

  return res.status(500).json({
    message: "Internal server error",
  });
};
