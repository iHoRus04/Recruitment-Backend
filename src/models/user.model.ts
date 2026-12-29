import type { Prisma } from "../../generated/prisma/client.ts";
import prisma from "../config/prisma.ts";

export function findUserByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email },
  });
}

export function createCompanyAdminWithCompany(data: Prisma.UserCreateInput) {
  return prisma.user.create({
    data: { ...data, role: "COMPANY_ADMIN" },
    select: {
      id: true,
      email: true,
      role: true,
      companyId: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export function createRefreshToken(data: {
  tokenHash: string;
  userId: number;
  remember: boolean;
  expiresAt: Date;
}) {
  return prisma.refreshToken.create({ data });
}

export function findRefreshTokenByHash(tokenHash: string) {
  return prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          role: true,
          companyId: true,
        },
      },
    },
  });
}

export function rotateRefreshToken(
  oldTokenId: number,
  newToken: {
    tokenHash: string;
    userId: number;
    remember: boolean;
    expiresAt: Date;
  },
) {
  return prisma.$transaction(async (tx) => {
    const now = new Date();
    const revoked = await tx.refreshToken.updateMany({
      where: {
        id: oldTokenId,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: { revokedAt: now },
    });

    if (revoked.count !== 1) {
      return false;
    }

    await tx.refreshToken.create({ data: newToken });
    return true;
  });
}


export function revokeRefreshTokenByHash(tokenHash: string) {
  return prisma.refreshToken.updateMany({
    where: {
      tokenHash,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
}

export function pruneStaleRefreshTokens(userId: number) {
  const now = new Date();
  return prisma.refreshToken.deleteMany({
    where: {
      userId,
      OR: [{ expiresAt: { lte: now } }, { revokedAt: { not: null } }],
    },
  });
}