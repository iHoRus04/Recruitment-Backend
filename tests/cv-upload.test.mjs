import assert from "node:assert/strict";
import { createServer } from "node:http";
import { promises as fs } from "node:fs";
import express from "express";
import jwt from "jsonwebtoken";
import { test } from "node:test";
import prisma from "../src/config/prisma.ts";
import cvRoutes from "../src/routes/api/cvs.ts";
import { errorHandler } from "../src/middlewares/error.middleware.ts";

const pdfBytes = Buffer.from("%PDF-1.7\nminimal test PDF\n%%EOF");
const unique = `${Date.now()}-${Math.random().toString(16).slice(2)}`;

test("CV application upload and company download access", async (t) => {
  assert.ok(process.env.JWT_SECRET, "JWT_SECRET must be configured for auth cases");

  const company = await prisma.company.create({
    data: { companyName: `CV upload test A ${unique}` },
  });
  const otherCompany = await prisma.company.create({
    data: { companyName: `CV upload test B ${unique}` },
  });
  const job = await prisma.job.create({
    data: {
      name: "Temporary CV upload test job",
      description: "Created only for the CV upload integration test",
      city: ["Test City"],
      status: true,
      expiryAt: new Date(Date.now() + 60 * 60 * 1000),
      company: { connect: { id: company.id } },
    },
  });

  const app = express();
  app.use("/api/cv", cvRoutes);
  app.use(errorHandler);
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const endpoint = `http://127.0.0.1:${address.port}/api/cv`;
  const createdCvIds = [];

  const form = (label, phone = "0900000000") => {
    const body = new FormData();
    body.set("idJob", String(job.id));
    body.set("fullName", "Integration Test Candidate");
    body.set("email", `${label}-${unique}@example.com`);
    body.set("phone", phone);
    body.set("city", "Test City");
    body.set("description", "Temporary integration test application");
    return body;
  };
  const tokenFor = (companyId, role = "COMPANY_ADMIN") =>
    jwt.sign({ role, companyId }, process.env.JWT_SECRET, {
      subject: "987654321",
      expiresIn: "5m",
    });

  try {
    await t.test("accepts an application without a PDF and stores no file metadata", async () => {
      const response = await fetch(endpoint, {
        method: "POST",
        body: form("without-pdf"),
      });
      const cv = await response.json();
      assert.equal(response.status, 201);
      assert.equal(cv.linkProject, null);
      assert.equal(cv.resumeFileKey, null);
      assert.equal(cv.resumeFileName, null);
      assert.equal(cv.resumeFileSize, null);
      createdCvIds.push(cv.id);
    });

    await t.test("accepts a PDF and stores its metadata", async () => {
      const body = form("with-pdf", "0900000001");
      body.set("resumeFile", new Blob([pdfBytes], { type: "application/pdf" }), "resume.pdf");
      const response = await fetch(endpoint, { method: "POST", body });
      const cv = await response.json();
      assert.equal(response.status, 201);
      assert.match(cv.resumeFileKey, /^[0-9a-f-]+\.pdf$/i);
      assert.equal(cv.resumeFileName, "resume.pdf");
      assert.equal(cv.resumeFileSize, pdfBytes.length);
      createdCvIds.push(cv.id);

      const ownerHeaders = { Authorization: `Bearer ${tokenFor(company.id)}` };
      const ownerDownload = await fetch(`${endpoint}/${cv.id}/resume`, {
        headers: ownerHeaders,
      });
      assert.equal(ownerDownload.status, 200);
      assert.equal(ownerDownload.headers.get("content-type"), "application/pdf");
      assert.deepEqual(Buffer.from(await ownerDownload.arrayBuffer()), pdfBytes);

      const otherDownload = await fetch(`${endpoint}/${cv.id}/resume`, {
        headers: { Authorization: `Bearer ${tokenFor(otherCompany.id)}` },
      });
      assert.equal(otherDownload.status, 404);
      await otherDownload.arrayBuffer();

      const unauthenticatedDownload = await fetch(`${endpoint}/${cv.id}/resume`);
      assert.equal(unauthenticatedDownload.status, 401);
      await unauthenticatedDownload.arrayBuffer();

      const candidateDownload = await fetch(`${endpoint}/${cv.id}/resume`, {
        headers: { Authorization: `Bearer ${tokenFor(null, "CANDIDATE")}` },
      });
      assert.equal(candidateDownload.status, 403);
      await candidateDownload.arrayBuffer();
    });

    await t.test("rejects a non-PDF upload", async () => {
      const body = form("text-file", "0900000002");
      body.set("resumeFile", new Blob(["plain text"], { type: "text/plain" }), "notes.txt");
      const response = await fetch(endpoint, { method: "POST", body });
      assert.equal(response.status, 400);
      await response.arrayBuffer();
    });

    await t.test("rejects a file with PDF MIME and extension but invalid PDF signature", async () => {
      const body = form("fake-pdf", "0900000003");
      body.set("resumeFile", new Blob(["not a PDF"], { type: "application/pdf" }), "fake.pdf");
      const response = await fetch(endpoint, { method: "POST", body });
      assert.equal(response.status, 400);
      await response.arrayBuffer();
    });

    await t.test("rejects files larger than 5 MB", async () => {
      const body = form("large-file", "0900000004");
      body.set(
        "resumeFile",
        new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: "application/pdf" }),
        "large.pdf",
      );
      const response = await fetch(endpoint, { method: "POST", body });
      assert.equal(response.status, 413);
      await response.arrayBuffer();
    });

    await t.test("rejects missing required CV fields", async () => {
      const response = await fetch(endpoint, {
        method: "POST",
        body: new FormData(),
      });
      assert.equal(response.status, 400);
      await response.arrayBuffer();
    });

    await t.test("rejects a duplicate application to the same job", async () => {
      const body = form("duplicate", "0900000005");
      const first = await fetch(endpoint, { method: "POST", body });
      const firstCv = await first.json();
      assert.equal(first.status, 201);
      createdCvIds.push(firstCv.id);

      const duplicate = await fetch(endpoint, {
        method: "POST",
        body: form("duplicate", "0900000005"),
      });
      assert.equal(duplicate.status, 409);
      await duplicate.arrayBuffer();
    });

    await t.test("rejects applications for inactive and expired jobs", async () => {
      await prisma.job.update({ where: { id: job.id }, data: { status: false } });
      let response = await fetch(endpoint, {
        method: "POST",
        body: form("inactive-job", "0900000006"),
      });
      assert.equal(response.status, 409);
      await response.arrayBuffer();

      await prisma.job.update({
        where: { id: job.id },
        data: { status: true, expiryAt: new Date(Date.now() - 60 * 1000) },
      });
      response = await fetch(endpoint, {
        method: "POST",
        body: form("expired-job", "0900000007"),
      });
      assert.equal(response.status, 409);
      await response.arrayBuffer();
    });
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    const testCvs = await prisma.cv.findMany({
      where: { OR: [{ id: { in: createdCvIds } }, { idJob: job.id }] },
      select: { resumeFileKey: true },
    });
    await Promise.all(
      testCvs
        .filter((cv) => cv.resumeFileKey)
        .map((cv) => fs.unlink(`uploads/cv/${cv.resumeFileKey}`).catch(() => undefined)),
    );
    await prisma.cv.deleteMany({ where: { idJob: job.id } });
    await prisma.job.delete({ where: { id: job.id } });
    await prisma.company.deleteMany({ where: { id: { in: [company.id, otherCompany.id] } } });
  }
});
