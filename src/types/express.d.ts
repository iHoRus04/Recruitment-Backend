import type { UserRole } from "../../generated/prisma/client.ts";

declare global {
  namespace Express {
    interface Request {
      auth?: {
        userId: number;
        role: UserRole;
        companyId: number | null;
      };
    }
  }
}

export {};