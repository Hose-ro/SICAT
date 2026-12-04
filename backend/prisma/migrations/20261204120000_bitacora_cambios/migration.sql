-- CreateEnum
CREATE TYPE "EntidadBitacora" AS ENUM ('CALIFICACION', 'ASISTENCIA', 'JUSTIFICANTE', 'AJUSTE_UNIDAD');

-- CreateTable
CREATE TABLE "BitacoraCambio" (
    "id" SERIAL NOT NULL,
    "entidad" "EntidadBitacora" NOT NULL,
    "registroId" INTEGER,
    "alumnoId" INTEGER,
    "materiaId" INTEGER,
    "grupoId" INTEGER,
    "contexto" VARCHAR(200),
    "campo" VARCHAR(40) NOT NULL,
    "antes" VARCHAR(300),
    "despues" VARCHAR(300),
    "usuarioId" INTEGER,
    "motivo" VARCHAR(500),
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BitacoraCambio_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BitacoraCambio_alumnoId_fecha_idx" ON "BitacoraCambio"("alumnoId", "fecha");

-- CreateIndex
CREATE INDEX "BitacoraCambio_materiaId_grupoId_fecha_idx" ON "BitacoraCambio"("materiaId", "grupoId", "fecha");
