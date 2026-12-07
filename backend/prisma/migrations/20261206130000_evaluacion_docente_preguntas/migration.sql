-- La jefatura edita las preguntas de su evaluación y puede desactivarla sin perderlas.
ALTER TABLE "EvaluacionDocenteAplicacion" ADD COLUMN "activa" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "preguntas" TEXT[];

-- Las respuestas se agrupan por la carrera cuyas preguntas contestaron.
ALTER TABLE "EvaluacionDocente" ADD COLUMN "carreraId" INTEGER;

CREATE INDEX "EvaluacionDocente_periodo_carreraId_idx" ON "EvaluacionDocente"("periodo", "carreraId");
