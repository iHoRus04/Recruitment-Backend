import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { UserRole } from "../../generated/prisma/enums.ts";

export function authentication(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const header = req.header("Authorization");
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Missing or invalid token" });
  }
  if (!process.env.JWT_SECRET) {
    return res.status(500).json({ message: "JWT_SECRET not config!" });
  }
  const jwtSecret = process.env.JWT_SECRET;
  const token = header.slice("Bearer ".length);
  try {
    const payload = jwt.verify(token, jwtSecret);

    if (typeof payload === "string" || typeof payload.sub !== "string") {
      return res.status(401).json({ message: "Invalid token payload" });
    }

    const userId = Number(payload.sub);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return res.status(401).json({ message: "Invalid token payload" });
    }
    if (!Object.values(UserRole).includes(payload.role)) {
      return res.status(401).json({ message: "Invalid token payload" });
    }

    const companyId = payload.companyId;

    if (
      companyId !== null &&
      (!Number.isSafeInteger(companyId) || companyId <= 0)
    ) {
      return res.status(401).json({ message: "Invalid token payload" });
    }

    req.auth = {
      userId,
      role: payload.role,
      companyId,
    };
  } catch (error) {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
  next();
}


