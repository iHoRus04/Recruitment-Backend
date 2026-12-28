import prisma from "../config/prisma.js";
import type { Prisma } from "../../generated/prisma/client.ts";

export function createCompany(data: Prisma.CompanyCreateInput) {
  return prisma.company.create({
    data: data,
  });
}

export function findCompanyById(id: number) {
  return prisma.company.findUnique({
    where: { id },
  });
}

export function findAllCompanies() {
  return prisma.company.findMany({
    orderBy: {
      createdAt: "desc",
    },
  });
}

export function updateCompany(id: number, data: Prisma.CompanyUpdateInput) {
  return prisma.company.update({
    where: { id },
    data: data,
  });
}
