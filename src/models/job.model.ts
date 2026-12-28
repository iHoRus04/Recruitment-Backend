import prisma from "../config/prisma.js";
import type { Prisma } from "../../generated/prisma/client.ts";

export function findAllJobs() {
  return prisma.job.findMany({
    where: {
      status: true,
      OR: [{ expiryAt: null }, { expiryAt: { gt: new Date() } }],
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}

export function findJobById(id: number) {
  return prisma.job.findUnique({
    where: { id },
  });
}

export function findJobByCom(idCompany: number) {
  return prisma.job.findMany({
    where: { idCompany },
    orderBy: { createdAt: "desc" },
  });
}

export function createJob(jobData: Prisma.JobCreateInput) {
  return prisma.job.create({
    data: jobData,
  });
}

export function updateJob(id: number, jobData: Prisma.JobUpdateInput) {
  return prisma.job.update({
    where: { id },
    data: jobData,
  });
}

export function deleteJob(id: number) {
  return prisma.job.delete({
    where: { id },
  });
}
