-- CreateIndex
CREATE UNIQUE INDEX "Cv_idJob_email_key" ON "Cv"("idJob", "email");

-- CreateIndex
CREATE UNIQUE INDEX "Cv_idJob_phone_key" ON "Cv"("idJob", "phone");
