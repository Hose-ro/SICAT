-- AlterTable
ALTER TABLE "ClaseSesion" ADD COLUMN     "paseCodigo" CHAR(4),
ADD COLUMN     "paseExpiraEn" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "IntentoPase" (
    "claseSesionId" INTEGER NOT NULL,
    "alumnoId" INTEGER NOT NULL,
    "intentos" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "IntentoPase_pkey" PRIMARY KEY ("claseSesionId","alumnoId")
);

-- AddForeignKey
ALTER TABLE "IntentoPase" ADD CONSTRAINT "IntentoPase_claseSesionId_fkey" FOREIGN KEY ("claseSesionId") REFERENCES "ClaseSesion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
