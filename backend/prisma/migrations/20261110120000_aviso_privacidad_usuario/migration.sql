-- AlterEnum: constancia de aceptación del aviso fuera de la activación
ALTER TYPE "TipoEventoAuth" ADD VALUE 'AVISO_PRIVACIDAD_ACEPTADO';

-- AlterTable: versión del aviso de privacidad que aceptó cada usuario
ALTER TABLE "Usuario" ADD COLUMN "avisoPrivacidadVersion" VARCHAR(20),
ADD COLUMN "avisoPrivacidadAceptadoAt" TIMESTAMP(3);

-- Quien ya lo aceptó al activar su cuenta no tiene que volver a hacerlo: se
-- toma de la bitácora de activación (la más reciente de cada alumno).
UPDATE "Usuario" AS u
SET "avisoPrivacidadVersion" = a.version,
    "avisoPrivacidadAceptadoAt" = a.aceptado
FROM (
  SELECT DISTINCT ON ("usuarioId")
    "usuarioId",
    LEFT("metadata" -> 'avisoPrivacidad' ->> 'version', 20) AS version,
    "createdAt" AS aceptado
  FROM "AuthAudit"
  WHERE "tipo" = 'CUENTA_ACTIVADA'
    AND "usuarioId" IS NOT NULL
    AND "metadata" -> 'avisoPrivacidad' ->> 'version' IS NOT NULL
  ORDER BY "usuarioId", "createdAt" DESC
) AS a
WHERE u."id" = a."usuarioId";
