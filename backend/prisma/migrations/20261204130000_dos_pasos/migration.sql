-- Verificación en dos pasos (TOTP) para Admin y jefatura de carrera.
ALTER TYPE "TipoEventoAuth" ADD VALUE 'DOS_PASOS_ACTIVADO';
ALTER TYPE "TipoEventoAuth" ADD VALUE 'DOS_PASOS_RESTABLECIDO';
ALTER TYPE "TipoEventoAuth" ADD VALUE 'CODIGO_RECUPERACION_USADO';

ALTER TABLE "Usuario"
  ADD COLUMN "totpSecreto" VARCHAR(200),
  ADD COLUMN "totpActivadoAt" TIMESTAMP(3),
  ADD COLUMN "totpUltimoPaso" INTEGER,
  ADD COLUMN "totpRecuperacion" TEXT[] DEFAULT ARRAY[]::TEXT[];
