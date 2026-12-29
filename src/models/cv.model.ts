import prisma from "../config/prisma.js";
import type { Prisma } from "../../generated/prisma/client.ts";

export function createCV(
  idJob: number,
  cvData: Omit<Prisma.CvCreateInput, "job" | "statusRead" | "linkProject"> & {
    linkProject?: string | null;
  },
) {
  return prisma.cv.create({
    data: {
      ...cvData,
      statusRead: false,
      job: {
        connect: { id: idJob },
      },
    },
  });
}

export function findDuplicateCvForJob(idJob: number, email: string, phone: string) {
  return prisma.cv.findFirst({
    where: {
      idJob,
      OR: [
        { email: { equals: email, mode: "insensitive" } },
        { phone },
      ],
    },
    select: { id: true },
  });
}

export function findAllCvs() {
  return prisma.cv.findMany({
    orderBy: {
      createdAt: "desc",
    },
    include: {
      job: true,
    },
  });
}

export function findCvByCom(idCompany: number) {
  return prisma.cv.findMany({
    where: {
      job: {
        is: { idCompany },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
    include: {
      job: true,
    },
  });
}

export function findCvById(id: number) {
  return prisma.cv.findUnique({
    where: { id },
    include: {
      job: true,
    },
  });
}

export function findCvResumeById(id: number) {
  return prisma.cv.findUnique({
    where: { id },
    select: {
      resumeFileKey: true,
      resumeFileName: true,
      job: { select: { idCompany: true } },
    },
  });
}

export function markCvAsRead(id: number) {
  return prisma.cv.update({
    where: { id },
    data: { statusRead: true },
  });
}

export function removeCv(id: number) {
  return prisma.cv.delete({
    where: { id },
  });
}
