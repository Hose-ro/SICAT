-- CreateEnum
CREATE TYPE "EstadoPeriodoEscolar" AS ENUM ('ABIERTO', 'CERRADO');

-- CreateTable
CREATE TABLE "PeriodoEscolar" (
    "clave" VARCHAR(10) NOT NULL,
    "estado" "EstadoPeriodoEscolar" NOT NULL DEFAULT 'ABIERTO',
    "abiertoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "abiertoPorId" INTEGER,
    "cerradoEn" TIMESTAMP(3),
    "cerradoPorId" INTEGER,
    "resumen" JSONB,

    CONSTRAINT "PeriodoEscolar_pkey" PRIMARY KEY ("clave")
);

-- CreateIndex
CREATE INDEX "PeriodoEscolar_estado_idx" ON "PeriodoEscolar"("estado");

-- AlterTable
ALTER TABLE "HorarioMateria" ADD COLUMN "periodoArchivado" VARCHAR(10);

-- CreateIndex
CREATE INDEX "HorarioMateria_periodoArchivado_docenteId_idx" ON "HorarioMateria"("periodoArchivado", "docenteId");
