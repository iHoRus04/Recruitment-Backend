-- CreateTable
CREATE TABLE "Cv" (
    "id" SERIAL NOT NULL,
    "idJob" INTEGER NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "linkProject" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "statusRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Cv_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Cv_idJob_idx" ON "Cv"("idJob");

-- AddForeignKey
ALTER TABLE "Cv" ADD CONSTRAINT "Cv_idJob_fkey" FOREIGN KEY ("idJob") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
