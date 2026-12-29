import {
  createCompany,
  findAllCompanies,
  findCompanyById,
  updateCompany,
} from "../models/company.model.ts";
import type { Request, Response } from "express";
import {
  isNonEmptyString,
  isOptionalString,
  isRecord,
} from "../utils/validation.ts";
import {
  requireCompanyAdmin,
  requirePlatformAdmin,
} from "../utils/companyAuthorization.ts";

export type CompanyCreateBody = {
  companyName: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  website?: string | null;
  quantityPeople?: string | null;
  workingTime?: string | null;
  description?: string | null;
  detail?: string | null;
};

export type CompanyUpdateBody = Partial<CompanyCreateBody>;

const allowedCompanyFields: string[] = [
  "companyName",
  "email",
  "phone",
  "address",
  "website",
  "quantityPeople",
  "workingTime",
  "description",
  "detail",
];

function hasOnlyCompanyFields(body: Record<string, unknown>): boolean {
  return Object.keys(body).every((field) =>
    allowedCompanyFields.includes(field),
  );
}

// Kiểm tra từng trường tùy chọn và định dạng email nếu có gửi.
function areOptionalFieldsValid(
  body: Record<string, unknown>,
): body is Record<string, unknown> & CompanyUpdateBody {
  if (!isOptionalString(body.email)) return false;
  if (!isOptionalString(body.phone)) return false;
  if (!isOptionalString(body.address)) return false;
  if (!isOptionalString(body.website)) return false;
  if (!isOptionalString(body.quantityPeople)) return false;
  if (!isOptionalString(body.workingTime)) return false;
  if (!isOptionalString(body.description)) return false;
  if (!isOptionalString(body.detail)) return false;

  if (
    typeof body.email === "string" &&
    body.email.trim() !== "" &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())
  ) {
    return false;
  }

  return true;
}

// Tạo Company bắt buộc có tên; các thông tin hồ sơ khác là tùy chọn.
export function isCompanyCreateBody(
  value: unknown,
): value is CompanyCreateBody {
  if (
    !isRecord(value) ||
    !hasOnlyCompanyFields(value) ||
    !isNonEmptyString(value.companyName)
  ) {
    return false;
  }

  return areOptionalFieldsValid(value);
}

// Cập nhật có thể chỉ gửi một vài trường, nhưng body rỗng thì không hợp lệ.
export function isCompanyUpdateBody(
  value: unknown,
): value is CompanyUpdateBody {
  if (
    !isRecord(value) ||
    !hasOnlyCompanyFields(value) ||
    Object.keys(value).length === 0
  ) {
    return false;
  }

  if ("companyName" in value && !isNonEmptyString(value.companyName)) {
    return false;
  }

  return areOptionalFieldsValid(value);
}

// Chuyển ID trên URL thành số nguyên dương an toàn; sai thì trả null.
export function parseCompanyId(value: unknown): number | null {
  if (typeof value !== "string" || value.trim() === "") {
    return null;
  }

  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function getCompanies(req: Request, res: Response) {
  const companies = await findAllCompanies();
  return res.json(companies);
}

export async function getCompany(req: Request<{ id: string }>, res: Response) {
  const id = parseCompanyId(req.params.id);
  if (id === null) {
    return res.status(400).json({ message: "Invalid company id" });
  }

  const company = await findCompanyById(id);
  if (!company) {
    return res.status(404).json({ message: "Company not found" });
  }

  return res.json(company);
}

function normalizeOptionalString(
  value: string | null | undefined,
): string | null {
  return typeof value === "string" ? value.trim() || null : null;
}

export async function postCompany(req: Request, res: Response) {
  if (!requirePlatformAdmin(req, res)) {
    return;
  }

  const body: unknown = req.body;
  if (!isCompanyCreateBody(body)) {
    return res
      .status(400)
      .json({ message: "Invalid or missing Company fields" });
  }
  const {
    companyName,
    email,
    phone,
    address,
    website,
    quantityPeople,
    workingTime,
    description,
    detail,
  } = body;

  const company = await createCompany({
    companyName: companyName.trim(),
    email: normalizeOptionalString(email),
    phone: normalizeOptionalString(phone),
    address: normalizeOptionalString(address),
    website: normalizeOptionalString(website),
    quantityPeople: normalizeOptionalString(quantityPeople),
    workingTime: normalizeOptionalString(workingTime),
    description: normalizeOptionalString(description),
    detail: normalizeOptionalString(detail),
  });
  return res.status(201).json(company);
}

export async function patchCompany(
  req: Request<{ id: string }>,
  res: Response,
) {
  const body: unknown = req.body;
  const id = parseCompanyId(req.params.id);
  if (id === null) {
    return res.status(400).json({ message: "Invalid company id" });
  }

  if (!requireCompanyAdmin(req, res, id)) {
    return;
  }

  if (!isCompanyUpdateBody(body)) {
    return res
      .status(400)
      .json({ message: "Invalid or missing Company fields" });
  }

  const company = await findCompanyById(id);
  if (!company) {
    return res.status(404).json({ message: "Company not found" });
  }

  const data: CompanyUpdateBody = {};
  if (body.companyName !== undefined) {
    data.companyName = body.companyName.trim();
  }
  if (body.email !== undefined) {
    data.email = normalizeOptionalString(body.email);
  }
  if (body.phone !== undefined) {
    data.phone = normalizeOptionalString(body.phone);
  }
  if (body.address !== undefined) {
    data.address = normalizeOptionalString(body.address);
  }
  if (body.website !== undefined) {
    data.website = normalizeOptionalString(body.website);
  }
  if (body.quantityPeople !== undefined) {
    data.quantityPeople = normalizeOptionalString(body.quantityPeople);
  }
  if (body.workingTime !== undefined) {
    data.workingTime = normalizeOptionalString(body.workingTime);
  }
  if (body.description !== undefined) {
    data.description = normalizeOptionalString(body.description);
  }
  if (body.detail !== undefined) {
    data.detail = normalizeOptionalString(body.detail);
  }

  const updatedCompany = await updateCompany(id, data);
  return res.json(updatedCompany);
}
