-- CreateEnum
CREATE TYPE "EstadoJustificante" AS ENUM ('PENDIENTE', 'ACEPTADO', 'RECHAZADO');

-- AlterEnum


ALTER TYPE "TipoNotificacion" ADD VALUE 'JUSTIFICANTE_NUEVO';
ALTER TYPE "TipoNotificacion" ADD VALUE 'JUSTIFICANTE_REVISADO';

-- CreateTable
CREATE TABLE "Justificante" (
    "id" SERIAL NOT NULL,
    "asistenciaId" INTEGER NOT NULL,
    "motivo" VARCHAR(1000) NOT NULL,
    "estado" "EstadoJustificante" NOT NULL DEFAULT 'PENDIENTE',
    "archivoNombre" TEXT,
    "archivoMime" TEXT,
    "archivoTamano" INTEGER,
    "archivo" BYTEA,
    "respuesta" VARCHAR(500),
    "revisadoPorId" INTEGER,
    "revisadoEn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Justificante_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Justificante_asistenciaId_key" ON "Justificante"("asistenciaId");

-- CreateIndex
CREATE INDEX "Justificante_estado_idx" ON "Justificante"("estado");

-- AddForeignKey
ALTER TABLE "Justificante" ADD CONSTRAINT "Justificante_asistenciaId_fkey" FOREIGN KEY ("asistenciaId") REFERENCES "Asistencia"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hasta ahora el alumno pasaba su falta a JUSTIFICADA sin revisión (las que
-- justifica el docente al pasar lista no guardan texto). Esas vuelven a
-- FALTA con un justificante pendiente para que el docente decida.
INSERT INTO "Justificante" ("asistenciaId", "motivo", "estado", "createdAt", "updatedAt")
SELECT "id", LEFT("justificacion", 1000), 'PENDIENTE', "updatedAt", CURRENT_TIMESTAMP
FROM "Asistencia"
WHERE "estado" = 'JUSTIFICADA' AND "justificacion" IS NOT NULL AND btrim("justificacion") <> '';

UPDATE "Asistencia" SET "estado" = 'FALTA'
WHERE "estado" = 'JUSTIFICADA' AND "justificacion" IS NOT NULL AND btrim("justificacion") <> '';
