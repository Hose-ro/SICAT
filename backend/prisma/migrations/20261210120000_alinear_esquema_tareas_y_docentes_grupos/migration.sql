BEGIN;

ALTER TABLE "EquipoTarea" ALTER COLUMN "nombre" TYPE TEXT;
ALTER TABLE "Tarea" ALTER COLUMN "tipoTrabajo" TYPE TEXT;

-- Conserva el índice único existente como clave primaria de la relación.
ALTER TABLE "_DocenteGrupo"
  ADD CONSTRAINT "_DocenteGrupo_AB_pkey" PRIMARY KEY USING INDEX "_DocenteGrupo_AB_unique";

COMMIT;
