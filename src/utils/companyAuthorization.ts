import type { Request, Response } from "express";

type RequestAuth = NonNullable<Request["auth"]>;

// Tài khoản công ty luôn gắn với một companyId; ADMIN hệ thống không bị giới hạn vào một công ty.
export type CompanyPrincipal =
  | (RequestAuth & {
      role: "COMPANY_ADMIN" | "COMPANY_MEMBER";
      companyId: number;
    })
  | (RequestAuth & { role: "ADMIN" });

export function requireCompanyPrincipal(
  req: Request,
  res: Response,
): CompanyPrincipal | null {
  const auth = req.auth;

  if (!auth) {
    res.status(401).json({ message: "Authentication required" });
    return null;
  }

  if (auth.role === "ADMIN") {
    return {
      userId: auth.userId,
      role: auth.role,
      companyId: auth.companyId,
    };
  }

  if (auth.role === "COMPANY_ADMIN" || auth.role === "COMPANY_MEMBER") {
    if (auth.companyId === null) {
      res.status(403).json({ message: "Account is not linked to a company" });
      return null;
    }

    return {
      userId: auth.userId,
      role: auth.role,
      companyId: auth.companyId,
    };
  }

  res.status(403).json({ message: "Insufficient permissions" });
  return null;
}

export function requireCompanyAccess(
  principal: CompanyPrincipal,
  res: Response,
  companyId: number,
): boolean {
  if (principal.role !== "ADMIN" && principal.companyId !== companyId) {
    // Dùng 404 để không tiết lộ tài nguyên của công ty khác.
    res.status(404).json({ message: "Resource not found" });
    return false;
  }

  return true;
}

export function requireCompanyAdmin(
  req: Request,
  res: Response,
  companyId: number,
): boolean {
  const principal = requireCompanyPrincipal(req, res);
  if (!principal) {
    return false;
  }

  if (principal.role !== "ADMIN" && principal.role !== "COMPANY_ADMIN") {
    // COMPANY_MEMBER có thể quản lý job nhưng không được sửa hồ sơ công ty.
    res.status(403).json({ message: "Insufficient permissions" });
    return false;
  }

  if (principal.role !== "ADMIN" && principal.companyId !== companyId) {
    res.status(404).json({ message: "Company not found" });
    return false;
  }

  return true;
}

export function requirePlatformAdmin(req: Request, res: Response): boolean {
  if (!req.auth) {
    res.status(401).json({ message: "Authentication required" });
    return false;
  }

  if (req.auth.role !== "ADMIN") {
    res.status(403).json({ message: "Insufficient permissions" });
    return false;
  }

  // Đăng ký công ty thông thường đi qua /auth/register; route riêng này dành cho quản trị hệ thống.
  return true;
}
