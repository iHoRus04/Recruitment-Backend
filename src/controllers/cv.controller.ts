import type { Request, Response } from "express";
import { promises as fs } from "node:fs";
import path from "node:path";
import { Prisma } from "../../generated/prisma/client.ts";
import {
  createCV,
  findAllCvs,
  findCvByCom,
  findCvById,
  findCvResumeById,
  findDuplicateCvForJob,
  markCvAsRead,
  removeCv,
} from "../models/cv.model.ts";
import { findJobById } from "../models/job.model.js";
import {
  requireCompanyAccess,
  requireCompanyPrincipal,
} from "../utils/companyAuthorization.ts";
import {
  isEmail,
  isNonEmptyString,
  isRecord,
} from "../utils/validation.ts";

type CvBody = {
  idJob: string | number;
  fullName: string;
  phone: string;
  email: string;
  description: string;
  linkProject?: string;
  city: string;
};

function isCvBody(value: unknown): value is CvBody {
  if (!isRecord(value)) {
    return false;
  }

  return (
    (typeof value.idJob === "string" || typeof value.idJob === "number") &&
    [
      value.fullName,
      value.phone,
      value.email,
      value.description,
      value.city,
    ].every(isNonEmptyString)
  );
}

function parsePositiveId(value: string): number | null {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

async function findCvOrRespond(
  id: number,
  req: Request<{ id: string }>,
  res: Response,
) {
  const principal = requireCompanyPrincipal(req, res);
  if (!principal) {
    return null;
  }

  const cv = await findCvById(id);
  if (!cv) {
    res.status(404).json({ message: "CV not found" });
    return null;
  }

  if (!requireCompanyAccess(principal, res, cv.job.idCompany)) {
    return null;
  }

  return cv;
}

export async function postCv(req: Request, res: Response) {
  const file = req.file;
  const reject = async (status: number, message: string) => {
    if (file) await fs.unlink(file.path).catch(() => undefined);
    return res.status(status).json({ message });
  };
  const body: unknown = req.body;

  if (!isCvBody(body)) {
    return reject(400, "Invalid or missing CV fields");
  }

  const idJob = parsePositiveId(String(body.idJob));

  if (idJob === null) {
    return reject(400, "Invalid idJob");
  }

  const job = await findJobById(idJob);
  if (!job) {
    return reject(404, "Job not found");
  }
  if (!job.status) {
    return reject(409, "This job is no longer accepting applications");
  }
  if (job.expiryAt && job.expiryAt <= new Date()) {
    return reject(409, "This job application period has ended");
  }

  const email = body.email.trim().toLowerCase();
  const phone = body.phone.trim();
  if (!isEmail(email)) {
    return reject(400, "Invalid email address");
  }
  if (!/^0\d{9}$/.test(phone)) {
    return reject(400, "Phone number must start with 0 and contain 10 digits");
  }

  const duplicate = await findDuplicateCvForJob(idJob, email, phone);
  if (duplicate) {
    return reject(409, "Email or phone has already applied to this job");
  }

  if (file) {
    const handle = await fs.open(file.path, "r");
    const signature = Buffer.alloc(5);
    const { bytesRead } = await handle.read(signature, 0, signature.length, 0);
    await handle.close();
    if (bytesRead !== 5 || signature.toString("ascii") !== "%PDF-") {
      await fs.unlink(file.path).catch(() => undefined);
      return res.status(400).json({ message: "Uploaded file is not a valid PDF" });
    }
  }

  try {
    const cv = await createCV(idJob, {
      fullName: body.fullName.trim(),
      phone,
      email,
      description: body.description.trim(),
      linkProject: typeof body.linkProject === "string" ? body.linkProject.trim() || null : null,
      city: body.city.trim(),
      resumeFileKey: file?.filename ?? null,
      resumeFileName: file?.originalname ?? null,
      resumeFileSize: file?.size ?? null,
    });
    return res.status(201).json(cv);
  } catch (error) {
    if (file) await fs.unlink(file.path).catch(() => undefined);
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return res
        .status(409)
        .json({ message: "Email or phone has already applied to this job" });
    }
    throw error;
  }
}
export async function getCV(req: Request, res: Response) {
  const principal = requireCompanyPrincipal(req, res);
  if (!principal) {
    return;
  }

  const cvs =
    principal.role === "ADMIN"
      ? await findAllCvs()
      : await findCvByCom(principal.companyId);
  return res.json(cvs);
}

export async function findCv(req: Request<{ id: string }>, res: Response) {
  const id = parsePositiveId(req.params.id);

  if (id === null) {
    return res.status(400).json({ message: "Invalid CV id" });
  }

  const cv = await findCvOrRespond(id, req, res);
  if (!cv) {
    return;
  }

  return res.json(cv);
}

export async function markCv(req: Request<{ id: string }>, res: Response) {
  const id = parsePositiveId(req.params.id);

  if (id === null) {
    return res.status(400).json({ message: "Invalid CV id" });
  }

  const cv = await findCvOrRespond(id, req, res);
  if (!cv) {
    return;
  }

  const updatedCv = await markCvAsRead(id);
  return res.json(updatedCv);
}

export async function deleteCv(req: Request<{ id: string }>, res: Response) {
  const id = parsePositiveId(req.params.id);

  if (id === null) {
    return res.status(400).json({ message: "Invalid CV id" });
  }

  const cv = await findCvOrRespond(id, req, res);
  if (!cv) {
    return;
  }

  const deletedCv = await removeCv(id);
  if (deletedCv.resumeFileKey) {
    await fs.unlink(path.join(process.cwd(), "uploads", "cv", deletedCv.resumeFileKey)).catch(() => undefined);
  }
  return res.json(deletedCv);
}

export async function downloadCvResume(req: Request<{ id: string }>, res: Response) {
  const id = parsePositiveId(req.params.id);
  if (id === null) return res.status(400).json({ message: "Invalid CV id" });

  const principal = requireCompanyPrincipal(req, res);
  if (!principal) return;

  const cv = await findCvResumeById(id);
  if (!cv) {
    return res.status(404).json({ message: "CV not found" });
  }
  if (!requireCompanyAccess(principal, res, cv.job.idCompany)) {
    return;
  }
  if (!cv.resumeFileKey || !cv.resumeFileName) {
    return res.status(404).json({ message: "This CV has no uploaded PDF" });
  }

  const filePath = path.join(process.cwd(), "uploads", "cv", cv.resumeFileKey);
  try {
    await fs.access(filePath);
  } catch {
    return res.status(404).json({ message: "CV file not found" });
  }
  res.setHeader("Content-Type", "application/pdf");
  return res.download(filePath, cv.resumeFileName);
}
