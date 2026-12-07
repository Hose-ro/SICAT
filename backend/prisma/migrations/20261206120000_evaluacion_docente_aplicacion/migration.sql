-- La jefatura decide cuándo se aplica la evaluación docente de su carrera.
CREATE TABLE "EvaluacionDocenteAplicacion" (
    "carreraId" INTEGER NOT NULL,
    "periodo" TEXT NOT NULL,
    "abre" TIMESTAMP(3) NOT NULL,
    "cierra" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EvaluacionDocenteAplicacion_pkey" PRIMARY KEY ("carreraId","periodo")
);

ALTER TABLE "EvaluacionDocenteAplicacion" ADD CONSTRAINT "EvaluacionDocenteAplicacion_carreraId_fkey" FOREIGN KEY ("carreraId") REFERENCES "Carrera"("id") ON DELETE CASCADE ON UPDATE CASCADE;
