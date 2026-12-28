-- Preserve existing project links while allowing new applications to omit them.
ALTER TABLE "Cv" ALTER COLUMN "linkProject" DROP NOT NULL;

ALTER TABLE "Cv"
  ADD COLUMN "resumeFileKey" TEXT,
  ADD COLUMN "resumeFileName" TEXT,
  ADD COLUMN "resumeFileSize" INTEGER;
