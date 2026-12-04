-- Evaluación docente anónima: respuestas sin alumno y participación aparte.
CREATE TABLE "EvaluacionDocente" (
    "id" SERIAL NOT NULL,
    "periodo" TEXT NOT NULL,
    "docenteId" INTEGER NOT NULL,
    "materiaId" INTEGER NOT NULL,
    "grupoId" INTEGER NOT NULL,
    "respuestas" INTEGER[],

    CONSTRAINT "EvaluacionDocente_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EvaluacionParticipacion" (
    "alumnoId" INTEGER NOT NULL,
    "periodo" TEXT NOT NULL,
    "materiaId" INTEGER NOT NULL,

    CONSTRAINT "EvaluacionParticipacion_pkey" PRIMARY KEY ("alumnoId","periodo","materiaId")
);

CREATE INDEX "EvaluacionDocente_periodo_docenteId_idx" ON "EvaluacionDocente"("periodo", "docenteId");
CREATE INDEX "EvaluacionDocente_periodo_materiaId_grupoId_idx" ON "EvaluacionDocente"("periodo", "materiaId", "grupoId");
