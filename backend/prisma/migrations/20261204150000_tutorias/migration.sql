-- Tutorías: tutor por grupo y bitácora de sesiones.
ALTER TABLE "Grupo" ADD COLUMN "tutorId" INTEGER;

CREATE TABLE "SesionTutoria" (
    "id" SERIAL NOT NULL,
    "grupoId" INTEGER NOT NULL,
    "tutorId" INTEGER,
    "fecha" DATE NOT NULL,
    "tema" VARCHAR(200) NOT NULL,
    "notas" VARCHAR(2000),
    "alumnoIds" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SesionTutoria_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SesionTutoria_grupoId_fecha_idx" ON "SesionTutoria"("grupoId", "fecha");

ALTER TABLE "Grupo" ADD CONSTRAINT "Grupo_tutorId_fkey" FOREIGN KEY ("tutorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SesionTutoria" ADD CONSTRAINT "SesionTutoria_grupoId_fkey" FOREIGN KEY ("grupoId") REFERENCES "Grupo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
