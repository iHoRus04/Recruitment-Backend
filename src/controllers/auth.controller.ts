import type { Request, Response } from "express";
import bcrypt, { hash } from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import {
  createCompanyAdminWithCompany,
  createRefreshToken,
  findRefreshTokenByHash,
  findUserByEmail,
  revokeRefreshTokenByHash,
  rotateRefreshToken,
} from "../models/user.model.ts";
import { isEmail, isOptionalString, isRecord } from "../utils/validation.ts";
import jwt from "jsonwebtoken";

type CompanyRegistrationData = {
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

type RegistrationBody = {
  email: string;
  password: string;
  company: CompanyRegistrationData;
};

// Kiểm tra dữ liệu đăng ký trước khi sử dụng các trường bên trong.
function isRegistrationBody(value: unknown): value is RegistrationBody {
  if (!isRecord(value) || !isRecord(value.company)) {
    return false;
  }

  if (!isEmail(value.email)) {
    return false;
  }

  if (
    typeof value.password !== "string" ||
    value.password.length < 8 ||
    // bcrypt chỉ xử lý tối đa 72 byte mật khẩu.
    Buffer.byteLength(value.password, "utf8") > 72
  ) {
    return false;
  }

  const company = value.company;
  if (typeof company.companyName !== "string" || !company.companyName.trim()) {
    return false;
  }

  if (!isOptionalString(company.email) || !isOptionalString(company.phone)) {
    return false;
  }
  if (
    !isOptionalString(company.address) ||
    !isOptionalString(company.website)
  ) {
    return false;
  }
  if (
    !isOptionalString(company.quantityPeople) ||
    !isOptionalString(company.workingTime)
  ) {
    return false;
  }
  if (
    !isOptionalString(company.description) ||
    !isOptionalString(company.detail)
  ) {
    return false;
  }

  if (
    typeof company.email === "string" &&
    company.email.trim() !== "" &&
    !isEmail(company.email)
  ) {
    return false;
  }

  return true;
}

export async function register(req: Request, res: Response) {
  const body: unknown = req.body;

  if (!isRegistrationBody(body)) {
    return res.status(400).json({ message: "Invalid registration data" });
  }

  // Chuẩn hóa email để khác chữ hoa/thường hoặc khoảng trắng không thành email khác.
  const email = body.email.trim().toLowerCase();
  const existingUser = await findUserByEmail(email);
  if (existingUser) {
    return res.status(409).json({ message: "Email is already registered" });
  }

  // Chỉ lưu mật khẩu đã hash, không lưu mật khẩu gốc client gửi lên.
  const passwordHash = await hash(body.password, 12);
  const company = body.company;
  const user = await createCompanyAdminWithCompany({
    email,
    passwordHash,
    // Prisma tạo Company và User đầu tiên trong cùng một thao tác.
    company: {
      create: {
        companyName: company.companyName.trim(),
        email:
          typeof company.email === "string"
            ? company.email.trim() || null
            : null,
        phone:
          typeof company.phone === "string"
            ? company.phone.trim() || null
            : null,
        address:
          typeof company.address === "string"
            ? company.address.trim() || null
            : null,
        website:
          typeof company.website === "string"
            ? company.website.trim() || null
            : null,
        quantityPeople:
          typeof company.quantityPeople === "string"
            ? company.quantityPeople.trim() || null
            : null,
        workingTime:
          typeof company.workingTime === "string"
            ? company.workingTime.trim() || null
            : null,
        description:
          typeof company.description === "string"
            ? company.description.trim() || null
            : null,
        detail:
          typeof company.detail === "string"
            ? company.detail.trim() || null
            : null,
      },
    },
  });

  return res.status(201).json(user);
}

export async function login(req: Request, res: Response) {
  const body: unknown = req.body;
  if (!isRecord(body)) {
    return res.status(400).json({ message: "Invalid login data" });
  }
  if (typeof body.email !== "string" || !isEmail(body.email)) {
    return res.status(400).json({ message: "Invalid email data" });
  }
  if (typeof body.password !== "string" || body.password.length < 8) {
    return res.status(400).json({ message: "Invalid password data" });
  }
  // remember là tùy chọn; khi không gửi hoặc không phải true thì dùng phiên 1 giờ.
  if (body.remember !== undefined && typeof body.remember !== "boolean") {
    return res.status(400).json({ message: "Invalid remember data" });
  }
  const remember = body.remember === true;

  const email = body.email.trim().toLowerCase();
  const user = await findUserByEmail(email);
  if (!user) {
    return res.status(401).json({ message: "Incorect email or password!" });
  }
  const password = await bcrypt.compare(body.password, user.passwordHash);
  if (!password) {
    return res.status(401).json({ message: "Incorect email or password!" });
  }
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    return res.status(500).json({
      message: "Server authentication is not configured",
    });
  }
  const refreshToken = randomBytes(64).toString("hex");
  const tokenHash = createHash("sha256").update(refreshToken).digest("hex");

  const refreshLifetime = remember
    ? 7 * 24 * 60 * 60 * 1000
    : 24 * 60 * 60 * 1000;

  await createRefreshToken({
    tokenHash,
    userId: user.id,
    expiresAt: new Date(Date.now() + refreshLifetime),
    remember,
  });
  const token = jwt.sign(
    { role: user.role, companyId: user.companyId },
    jwtSecret,
    {
      subject: String(user.id),
      expiresIn: "15m",
    },
  );
  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth",
    ...(remember ? { maxAge: refreshLifetime } : {}),
  });
  return res.json({
    token,
    expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
    },
  });
}

export async function refreshToken(req: Request, res: Response) {
  // Dấu ?. chỉ đọc refreshToken khi req.cookies tồn tại; nếu không thì kết quả là undefined.
  const rawToken = req.cookies?.refreshToken;

  // Hàm dùng lại để xóa cookie với đúng path và các tùy chọn đã dùng khi tạo cookie.
  const clearCookie = () =>
    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api/auth",
    });

  // Cookie có thể thiếu hoặc không phải chuỗi, nên không được dùng để tra DB.
  if (typeof rawToken !== "string") {
    clearCookie();
    return res
      .status(401)
      .json({ message: "Invalid or expired refresh token" });
  }

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    return res.status(500).json({
      message: "Server authentication is not configured",
    });
  }

  // Hash token nhận từ cookie để tìm bản hash tương ứng trong database.
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  // await đợi truy vấn hoàn tất trước khi kiểm tra kết quả.
  const storedToken = await findRefreshTokenByHash(tokenHash);
  const now = new Date();

  // Toán tử || nghĩa là chỉ cần một điều kiện đúng thì refresh token bị từ chối.
  if (!storedToken || storedToken.revokedAt || storedToken.expiresAt <= now) {
    clearCookie();
    return res
      .status(401)
      .json({ message: "Invalid or expired refresh token" });
  }

  // Access token mới luôn có hạn 15 phút, không phụ thuộc lựa chọn ghi nhớ.
  const accessExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
  const accessToken = jwt.sign(
    {
      role: storedToken.user.role,
      companyId: storedToken.user.companyId,
    },
    jwtSecret,
    {
      subject: String(storedToken.user.id),
      expiresIn: "15m",
    },
  );

  // Tạo bí mật mới; chỉ lưu hash của nó vào DB, còn chuỗi gốc sẽ nằm trong cookie.
  const newRawToken = randomBytes(64).toString("hex");
  const newTokenHash = createHash("sha256").update(newRawToken).digest("hex");

  // Xoay vòng token cũ sang token mới nhưng giữ nguyên hạn tuyệt đối của phiên.
  const rotated = await rotateRefreshToken(storedToken.id, {
    tokenHash: newTokenHash,
    userId: storedToken.userId,
    remember: storedToken.remember,
    expiresAt: storedToken.expiresAt,
  });

  // Nếu token cũ đã bị dùng ở request đồng thời khác, transaction không xoay được.
  if (!rotated) {
    clearCookie();
    return res
      .status(401)
      .json({ message: "Invalid or expired refresh token" });
  }

  // as const giữ "lax" ở dạng literal để TypeScript khớp kiểu SameSite của Express.
  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/api/auth",
  };

  // Spread gộp tùy chọn cookie; chỉ thêm maxAge khi người dùng chọn ghi nhớ.
  res.cookie("refreshToken", newRawToken, {
    ...cookieOptions,
    ...(storedToken.remember
      ? { maxAge: storedToken.expiresAt.getTime() - Date.now() }
      : {}),
  });

  // ISO string là định dạng ngày giờ ổn định để frontend tạo hạn cookie.
  return res.json({
    token: accessToken,
    expiresAt: accessExpiresAt.toISOString(),
  });
}

export async function logout(req: Request, res: Response) {
  const rawToken = req.cookies?.refreshToken;

  if (typeof rawToken === "string") {
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    await revokeRefreshTokenByHash(tokenHash);
  }

  res.clearCookie("refreshToken", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth",
  });

  return res.status(204).end();
}
