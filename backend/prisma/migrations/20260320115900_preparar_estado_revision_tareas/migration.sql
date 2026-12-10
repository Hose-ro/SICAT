-- PostgreSQL exige que el valor esté confirmado antes de que la migración
-- 20260320120000 lo use para convertir las entregas pendientes.
ALTER TYPE "EstadoRevision" ADD VALUE IF NOT EXISTS 'ENTREGADA';
