/**
 * Cierre de periodo contra PostgreSQL real. Cerrar toca TODOS los grupos y
 * alumnos activos, así que corre en una base propia (`sicat_cierre_e2e`) que
 * se borra y se recrea con el esquema actual en cada corrida; la base de trabajo no se toca.
 *
 *   npm run test:cierre
 */
import 'dotenv/config';
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { ConflictException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PrismaService } from '../src/prisma.service';
import { CicloPeriodoService } from '../src/periodos/ciclo-periodo.service';
import { pdfKardex } from '../src/reportes/kardex-pdf';
import {
  fijarPeriodoVigente,
  getCurrentAcademicPeriod,
  siguientePeriodo,
} from '../src/common/periodo.util';

const base =
  process.env.CIERRE_E2E_DATABASE_URL ??
  (process.env.DATABASE_URL ?? '').replace(/\/(\w+)(\?|$)/, '/$1_cierre_e2e$2');
// La suite borra y recrea la base entera: nunca contra una que no sea de pruebas.
if (!/_e2e(\?|$)/.test(base)) {
  throw new Error(
    `La suite de cierre sólo corre en una base *_e2e, no en ${base.replace(/\/\/[^@]*@/, '//***@')}`,
  );
}
process.env.DATABASE_URL = base;
process.env.DIRECT_URL = base;

jest.setTimeout(180_000);

describe('Cierre de periodo (PostgreSQL real)', () => {
  let prisma: PrismaService;
  let ciclo: CicloPeriodoService;
  const clave = getCurrentAcademicPeriod();
  const siguiente = siguientePeriodo(clave);
  const admin = { id: 0, rol: 'ADMIN' as const };
  let ids: {
    grupoTercero: number;
    grupoDoce: number;
    alumnoTercero: number;
    alumnoDoce: number;
    alumnoInactivo: number;
    materia: number;
    horario: number;
    inscripcion: number;
  };

  beforeAll(async () => {
    const nombre = new URL(base).pathname.slice(1);
    const servidor = new PrismaClient({
      datasourceUrl: base.replace(`/${nombre}`, '/postgres'),
    });
    await servidor.$executeRawUnsafe(
      `DROP DATABASE IF EXISTS "${nombre}" WITH (FORCE)`,
    );
    await servidor.$executeRawUnsafe(`CREATE DATABASE "${nombre}"`);
    await servidor.$disconnect();
    // db push y no migrate deploy: el historial no se aplica sobre una base vacía
    // (20260320120000 usa un valor de enum en la misma transacción que lo crea).
    execSync('npx prisma db push --skip-generate', {
      env: process.env,
      stdio: 'ignore',
    });
    fijarPeriodoVigente(null);
    prisma = new PrismaService();
    await prisma.$connect();
    ciclo = new CicloPeriodoService(prisma);

    const carrera = await prisma.carrera.create({
      data: { nombre: 'Sistemas E2E', codigo: 'ISC' },
    });
    const usuario = (data: Record<string, unknown>) =>
      prisma.usuario.create({ data: { password: 'x', ...data } as never });
    const adminCreado = await usuario({
      nombre: 'Admin',
      username: 'admin.e2e',
      rol: 'ADMIN',
    });
    admin.id = adminCreado.id;
    const docente = await usuario({
      nombre: 'Docente',
      username: 'docente.e2e',
      rol: 'DOCENTE',
    });
    const grupo = (semestre: number) =>
      prisma.grupo.create({
        data: {
          nombre: `${semestre}03A`,
          semestre,
          seccion: 'A',
          carreraId: carrera.id,
          periodo: clave,
        },
      });
    const grupoTercero = await grupo(3);
    const grupoDoce = await grupo(12);
    const alumno = (
      n: string,
      semestre: number,
      grupoId: number,
      activo = true,
    ) =>
      usuario({
        nombre: n,
        username: `${n}.e2e`,
        numeroControl: `E2E${n}`,
        rol: 'ALUMNO',
        semestre,
        grupoId,
        carreraId: carrera.id,
        activo,
      });
    const alumnoTercero = await alumno('tercero', 3, grupoTercero.id);
    const alumnoDoce = await alumno('doce', 12, grupoDoce.id);
    const alumnoInactivo = await alumno('baja', 3, grupoTercero.id, false);
    const materia = await prisma.materia.create({
      data: { nombre: 'Cálculo', clave: 'E2E-CAL', docenteId: docente.id },
    });
    const horario = await prisma.horarioMateria.create({
      data: {
        materiaId: materia.id,
        docenteId: docente.id,
        grupoId: grupoTercero.id,
        dias: 'LUNES',
        horaInicio: '07:00',
        horaFin: '08:00',
      },
    });
    const inscripcion = await prisma.inscripcion.create({
      data: {
        alumnoId: alumnoTercero.id,
        materiaId: materia.id,
        periodo: clave,
        estado: 'ACEPTADA',
      },
    });
    ids = {
      grupoTercero: grupoTercero.id,
      grupoDoce: grupoDoce.id,
      alumnoTercero: alumnoTercero.id,
      alumnoDoce: alumnoDoce.id,
      alumnoInactivo: alumnoInactivo.id,
      materia: materia.id,
      horario: horario.id,
      inscripcion: inscripcion.id,
    };
  });

  afterAll(async () => {
    fijarPeriodoVigente(null);
    await prisma?.$disconnect();
  });

  it('la vista previa no cambia nada', async () => {
    await ciclo.vistaPrevia();
    const grupos = await prisma.grupo.count({ where: { activo: true } });
    expect(grupos).toBe(2);
    expect(await prisma.periodoEscolar.count()).toBe(0);
  });

  it('rechaza cerrar un periodo que no es el vigente', async () => {
    await expect(
      ciclo.cerrar(admin, { clave: siguiente, copiarGrupos: true }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('cierra, archiva, copia grupos y sube a los alumnos', async () => {
    const r = await ciclo.cerrar(admin, { clave, copiarGrupos: true });
    expect(r).toMatchObject({ cerrado: clave, abierto: siguiente });

    const periodos = await prisma.periodoEscolar.findMany({
      orderBy: { clave: 'asc' },
    });
    expect(periodos.map((p) => [p.clave, p.estado])).toEqual([
      [clave, 'CERRADO'],
      [siguiente, 'ABIERTO'],
    ]);

    const viejos = await prisma.grupo.findMany({
      where: { id: { in: [ids.grupoTercero, ids.grupoDoce] } },
    });
    expect(viejos.every((g) => !g.activo)).toBe(true);

    const nuevos = await prisma.grupo.findMany({
      where: { activo: true },
      orderBy: { semestre: 'asc' },
    });
    expect(nuevos.map((g) => [g.semestre, g.periodo])).toEqual([
      [4, siguiente],
    ]);

    const tercero = await prisma.usuario.findUniqueOrThrow({
      where: { id: ids.alumnoTercero },
    });
    expect(tercero).toMatchObject({ semestre: 4, grupoId: nuevos[0].id });

    // El 12° es el tope: no sube y su grupo no se copia.
    const doce = await prisma.usuario.findUniqueOrThrow({
      where: { id: ids.alumnoDoce },
    });
    expect(doce.semestre).toBe(12);

    // Los dados de baja no se mueven.
    const baja = await prisma.usuario.findUniqueOrThrow({
      where: { id: ids.alumnoInactivo },
    });
    expect(baja).toMatchObject({ semestre: 3, grupoId: ids.grupoTercero });

    const horario = await prisma.horarioMateria.findUniqueOrThrow({
      where: { id: ids.horario },
    });
    expect(horario).toMatchObject({ activo: false, periodoArchivado: clave });

    const materia = await prisma.materia.findUniqueOrThrow({
      where: { id: ids.materia },
    });
    expect(materia.docenteId).toBeNull();

    // El historial no se borra.
    const inscripcion = await prisma.inscripcion.findUniqueOrThrow({
      where: { id: ids.inscripcion },
    });
    expect(inscripcion).toMatchObject({ periodo: clave, estado: 'ACEPTADA' });
  });

  it('el periodo nuevo queda vigente y no se puede cerrar dos veces', async () => {
    fijarPeriodoVigente(null);
    expect(await ciclo.cargarVigente()).toBe(siguiente);
    await expect(
      ciclo.cerrar(admin, { clave, copiarGrupos: true }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('el kárdex junta las materias del periodo cerrado con su acta', async () => {
    await prisma.cierreCurso.create({
      data: {
        materiaId: ids.materia,
        grupoId: ids.grupoTercero,
        periodo: clave,
        concentrado: {
          docente: 'Docente',
          unidades: [],
          alumnos: [
            {
              alumno: {
                id: ids.alumnoTercero,
                nombre: 'tercero',
                numeroControl: 'E2Etercero',
              },
              estado: 'ACREDITADO',
              final: 85,
              nivel: 'NOTABLE',
            },
          ],
        },
      },
    });
    const alumno = { id: ids.alumnoTercero, rol: 'ALUMNO' as const };
    const k = await ciclo.kardex(alumno, ids.alumnoTercero);
    expect(k.periodos.map((p) => [p.clave, p.semestre])).toEqual([[clave, 3]]);
    expect(k.periodos[0].materias[0]).toMatchObject({
      materia: { nombre: 'Cálculo' },
      resultado: { estado: 'ACREDITADO', final: 85 },
    });
    expect(k.resumen).toEqual({
      cursadas: 1,
      acreditadas: 1,
      noAcreditadas: 0,
      promedio: 85,
    });

    await expect(ciclo.kardex(alumno, ids.alumnoDoce)).rejects.toThrow(
      'propio',
    );
    const jefe = await prisma.usuario.create({
      data: {
        nombre: 'Jefe',
        username: 'jefe.e2e',
        password: 'x',
        rol: 'JEFE_CARRERA',
      },
    });
    await expect(
      ciclo.kardex({ id: jefe.id, rol: 'JEFE_CARRERA' }, ids.alumnoTercero),
    ).rejects.toThrow('tus carreras');
    expect(
      (await ciclo.kardex(admin, ids.alumnoTercero)).resumen.acreditadas,
    ).toBe(1);
  });

  it('el kárdex sale en PDF con el formato institucional', async () => {
    const k = await ciclo.kardex(admin, ids.alumnoTercero);
    const pdf = await pdfKardex(k);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    if (process.env.KARDEX_PDF) writeFileSync(process.env.KARDEX_PDF, pdf);
  });

  it('el historial lista el periodo cerrado', async () => {
    const historial = await ciclo.historialPeriodos();
    expect(JSON.stringify(historial)).toContain(clave);
  });
});
