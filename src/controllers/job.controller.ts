import type { Request, Response } from "express";
import { Prisma } from "../../generated/prisma/client.ts";
import {
  createJob,
  deleteJob,
  findAllJobs,
  findJobByCom,
  findJobById,
  updateJob,
} from "../models/job.model.js";
import {
  requireCompanyAccess,
  requireCompanyPrincipal,
} from "../utils/companyAuthorization.ts";
import { isNonEmptyString, isRecord } from "../utils/validation.ts";

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

function isNonEmptyStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.length > 0 && value.every(isNonEmptyString)
  );
}

export async function getJobs(req: Request, res: Response) {
  const idCompanyParam = req.query.idCompany;

  if (idCompanyParam === undefined) {
    return res.json(await findAllJobs());
  }

  if (typeof idCompanyParam !== "string") {
    return res
      .status(400)
      .json({ message: "idCompany must be a single integer" });
  }

  const idCompany = Number(idCompanyParam);

  if (!Number.isSafeInteger(idCompany) || idCompany <= 0) {
    return res.status(400).json({ message: "Invalid idCompany" });
  }

  return res.json(await findJobByCom(idCompany));
}
export async function getJobById(req: Request<{ id: string }>, res: Response) {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid job id" });
  }

  const job = await findJobById(id);

  if (!job) {
    return res.status(404).json({ message: "Job not found" });
  }

  return res.json(job);
}

export async function postJob(req: Request, res: Response) {
  const principal = requireCompanyPrincipal(req, res);
  if (!principal) {
    return;
  }

  const body: unknown = req.body;

  if (!isRecord(body)) {
    return res.status(400).json({ message: "Invalid request body" });
  }

  const {
    name,
    salary,
    idCompany,
    tags,
    city,
    description,
    status,
    expiryAt,
  } = body;
  const requestedCompanyId = Number(idCompany);
  const companyId =
    principal.role === "ADMIN" ? requestedCompanyId : principal.companyId;

  if (
    principal.role !== "ADMIN" &&
    idCompany !== undefined &&
    requestedCompanyId !== companyId
  ) {
    return res
      .status(403)
      .json({ message: "Cannot create jobs for another company" });
  }

  if (typeof expiryAt !== "string" || Number.isNaN(Date.parse(expiryAt))) {
    return res.status(400).json({ message: "expiryAt must be a valid date" });
  }

  if (
    !isNonEmptyString(name) ||
    !Number.isSafeInteger(companyId) ||
    companyId <= 0 ||
    !isNonEmptyString(description)
  ) {
    return res.status(400).json({ message: "Invalid or missing job fields" });
  }

  if (salary !== undefined && salary !== null && typeof salary !== "string") {
    return res.status(400).json({ message: "salary must be a string" });
  }

  if (tags !== undefined && !isStringArray(tags)) {
    return res
      .status(400)
      .json({ message: "tags must be an array of strings" });
  }

  if (!isNonEmptyStringArray(city)) {
    return res
      .status(400)
      .json({ message: "city must be a non-empty array of strings" });
  }

  if (typeof status !== "boolean") {
    return res.status(400).json({ message: "status must be a boolean" });
  }

  const createdJob = await createJob({
    name: name.trim(),
    company: { connect: { id: companyId } },
    salary,
    tags: tags ?? [],
    city: city ?? [],
    description: description.trim(),
    status: status,
    expiryAt: new Date(expiryAt),
  });

  return res.status(201).json(createdJob);
}

export async function patchJob(req: Request, res: Response) {
  const principal = requireCompanyPrincipal(req, res);
  if (!principal) {
    return;
  }

  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid job id" });
  }

  const body: unknown = req.body;

  if (!isRecord(body) || Object.keys(body).length === 0) {
    return res.status(400).json({ message: "Invalid or empty request body" });
  }

  const job = await findJobById(id);

  if (!job) {
    return res.status(404).json({ message: "Job not found" });
  }

  if (!requireCompanyAccess(principal, res, job.idCompany)) {
    return;
  }

  const data: Record<string, unknown> = {};

  if ("expiryAt" in body) {
    if (
      typeof body.expiryAt !== "string" ||
      Number.isNaN(Date.parse(body.expiryAt))
    ) {
      return res.status(400).json({ message: "expiryAt must be a valid date" });
    }
    data.expiryAt = new Date(body.expiryAt);
  }

  if ("name" in body) {
    if (!isNonEmptyString(body.name)) {
      return res
        .status(400)
        .json({ message: "name must be a non-empty string" });
    }
    data.name = body.name.trim();
  }

  if ("city" in body) {
    if (!isNonEmptyStringArray(body.city)) {
      return res
        .status(400)
        .json({ message: "city must be a non-empty array" });
    }
    data.city = body.city;
  }

  if ("idCompany" in body) {
    if (Number(body.idCompany) !== job.idCompany) {
      return res
        .status(403)
        .json({ message: "A job cannot be reassigned to another company" });
    }
  }
  if ("status" in body) {
    if (typeof body.status !== "boolean") {
      return res.status(400).json({ message: "status must be a boolean" });
    }

    data.status = body.status;
  }

  if ("salary" in body) {
    if (body.salary !== null && typeof body.salary !== "string") {
      return res
        .status(400)
        .json({ message: "salary must be a string or null" });
    }
    data.salary = body.salary;
  }

  if ("tags" in body) {
    if (!isStringArray(body.tags)) {
      return res
        .status(400)
        .json({ message: "tags must be an array of strings" });
    }
    data.tags = body.tags;
  }

  if ("description" in body) {
    if (!isNonEmptyString(body.description)) {
      return res
        .status(400)
        .json({ message: `description must be a non-empty string` });
    }
    data.description = body.description.trim();
  }

  if (Object.keys(data).length === 0) {
    return res.status(400).json({ message: "No valid fields to update" });
  }

  const updatedJob = await updateJob(id, data);
  return res.json(updatedJob);
}

export async function removeJob(req: Request<{ id: string }>, res: Response) {
  const principal = requireCompanyPrincipal(req, res);
  if (!principal) {
    return;
  }

  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid job id" });
  }

  const job = await findJobById(id);

  if (!job) {
    return res.status(404).json({ message: "Job not found" });
  }

  if (!requireCompanyAccess(principal, res, job.idCompany)) {
    return;
  }

  try {
    const deletedJob = await deleteJob(id);
    return res.json(deletedJob);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      return res.status(409).json({
        message:
          "Cannot delete a job that already has applications; close it instead",
      });
    }
    throw error;
  }
}
