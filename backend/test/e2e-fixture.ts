/**
 * Datos desechables para las pruebas Playwright contra la API real
 * (`frontend/tests/real`). Úsalo con la base desechable de la suite. `down`
 * limpia los datos de la carrera `E2E` y las cuentas asociadas al fixture.
 *
 *   npx ts-node --transpile-only test/e2e-fixture.ts up
 *   npx ts-node --transpile-only test/e2e-fixture.ts down
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { getCurrentAcademicPeriod } from '../src/common/periodo.util';

export const E2E_PASSWORD = process.env.E2E_PASSWORD || 'Sicat-e2e-2026!';
export const E2E = {
  carrera: { nombre: 'E2E Carrera', codigo: 'E2E' },
  materia: { nombre: 'E2E Materia', clave: 'E2E-1' },
  materiaRanking: { nombre: 'E2E Materia Ranking', clave: 'E2E-RANKING' },
  docente: 'e2e.docente',
  colega: 'e2e.colega',
  ranking: 'e2e.ranking',
  ajeno: 'e2e.ajeno',
  admin: 'e2e.admin',
  alumno: 'E2E00001',
  alumnoPendiente: 'E2E00002',
  // Más padrón para el pase con código (nombres que no coinciden con /E2E Alumno/).
  companeros: [
    { numeroControl: 'E2E00003', nombre: 'E2E Beatriz' },
    { numeroControl: 'E2E00004', nombre: 'E2E Carlos' },
    { numeroControl: 'E2E00005', nombre: 'E2E Diana' },
  ],
};

const prisma = new PrismaClient();

async function down() {
  // Los festivos institucionales no llevan prefijo: se reconocen por quién los creó.
  await prisma.suspensionInstitucional.deleteMany({
    where: { creadoPor: { username: { startsWith: 'e2e.' } } },
  });
  const usuarios = await prisma.usuario.findMany({
    where: {
      OR: [
        { username: { startsWith: 'e2e.' } },
        { numeroControl: { startsWith: 'E2E' } },
      ],
    },
    select: { id: true },
  });
  const ids = usuarios.map((u) => u.id);
  const materias = await prisma.materia.findMany({
    where: { clave: { startsWith: 'E2E' } },
    select: { id: true },
  });
  const materiaIds = materias.map((m) => m.id);

  // Los bytes (ArchivoContenido) se borran en cascada con cada archivo.
  await prisma.entregaArchivo.deleteMany({
    where: { entrega: { tarea: { materiaId: { in: materiaIds } } } },
  });
  await prisma.entregaTarea.deleteMany({
    where: { tarea: { materiaId: { in: materiaIds } } },
  });
  await prisma.tareaArchivo.deleteMany({
    where: { tarea: { materiaId: { in: materiaIds } } },
  });
  await prisma.tarea.deleteMany({ where: { materiaId: { in: materiaIds } } });
  await prisma.notificacion.deleteMany({ where: { usuarioId: { in: ids } } });
  await prisma.calificacionUnidad.deleteMany({
    where: { materiaId: { in: materiaIds } },
  });
  await prisma.asistencia.deleteMany({
    where: { claseSesion: { materiaId: { in: materiaIds } } },
  });
  await prisma.claseSesion.deleteMany({
    where: { materiaId: { in: materiaIds } },
  });
  await prisma.inscripcion.deleteMany({
    where: {
      OR: [{ alumnoId: { in: ids } }, { materiaId: { in: materiaIds } }],
    },
  });
  await prisma.horarioMateria.deleteMany({
    where: {
      OR: [{ docenteId: { in: ids } }, { materiaId: { in: materiaIds } }],
    },
  });
  await prisma.unidad.deleteMany({ where: { materiaId: { in: materiaIds } } });
  await prisma.materia.deleteMany({ where: { id: { in: materiaIds } } });
  await prisma.grupo.deleteMany({
    where: { carrera: { codigo: E2E.carrera.codigo } },
  });
  await prisma.authAudit.deleteMany({ where: { usuarioId: { in: ids } } });
  await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
  await prisma.reticulaMateria.deleteMany({
    where: { carrera: { codigo: E2E.carrera.codigo } },
  });
  await prisma.carrera.deleteMany({ where: { codigo: E2E.carrera.codigo } });
}

async function up() {
  await down();
  const periodo = getCurrentAcademicPeriod();
  const password = await bcrypt.hash(E2E_PASSWORD, 10);
  const carrera = await prisma.carrera.create({ data: E2E.carrera });
  const grupo = await prisma.grupo.create({
    data: {
      nombre: 'E2E-1Z',
      semestre: 1,
      seccion: 'Z',
      carreraId: carrera.id,
      periodo,
    },
  });
  const usuario = (data: {
    nombre: string;
    rol: 'DOCENTE' | 'ALUMNO' | 'ADMIN';
    username?: string;
    numeroControl?: string;
    grupoId?: number;
  }) =>
    prisma.usuario.create({
      data: {
        ...data,
        password,
        carreraId: carrera.id,
        activo: true,
        registroAprobado: true,
        // Ya eligieron su contraseña: los alumnos no tienen que activar con código.
        activadoAt: new Date(),
      },
    });
  const docente = await usuario({
    nombre: 'E2E Docente',
    rol: 'DOCENTE',
    username: E2E.docente,
  });
  const colega = await usuario({
    nombre: 'E2E Colega',
    rol: 'DOCENTE',
    username: E2E.colega,
  });
  const ranking = await usuario({
    nombre: 'E2E Docente Ranking',
    rol: 'DOCENTE',
    username: E2E.ranking,
  });
  await usuario({ nombre: 'E2E Ajeno', rol: 'DOCENTE', username: E2E.ajeno });
  await usuario({ nombre: 'E2E Admin', rol: 'ADMIN', username: E2E.admin });
  const alumno = await usuario({
    nombre: 'E2E Alumno',
    rol: 'ALUMNO',
    numeroControl: E2E.alumno,
    grupoId: grupo.id,
  });
  const pendiente = await usuario({
    nombre: 'E2E Alumno Pendiente',
    rol: 'ALUMNO',
    numeroControl: E2E.alumnoPendiente,
    grupoId: grupo.id,
  });

  const crearMateria = async (
    datos: { nombre: string; clave: string },
    docenteId: number,
  ) => {
    const oferta = { ...datos, carreraId: carrera.id, semestre: 1 };
    // Los filtros de asistencias buscan los grupos mediante la retícula.
    await prisma.reticulaMateria.create({ data: oferta });
    return prisma.materia.create({
      data: {
        ...oferta,
        docenteId,
        grupos: { connect: { id: grupo.id } },
        unidades: { create: [{ nombre: 'Unidad 1', orden: 1 }] },
      },
    });
  };
  const materia = await crearMateria(E2E.materia, docente.id);
  // El ranking registra una falta propia sin alterar el acumulado del colega.
  const materiaRanking = await crearMateria(E2E.materiaRanking, ranking.id);
  await prisma.inscripcion.createMany({
    data: [materia.id, materiaRanking.id].map((materiaId) => ({
      alumnoId: alumno.id,
      materiaId,
      grupoId: grupo.id,
      estado: 'ACEPTADA',
      periodo,
    })),
  });
  for (const companero of E2E.companeros) {
    const otro = await usuario({
      ...companero,
      rol: 'ALUMNO',
      grupoId: grupo.id,
    });
    await prisma.inscripcion.create({
      data: {
        alumnoId: otro.id,
        materiaId: materia.id,
        grupoId: grupo.id,
        estado: 'ACEPTADA',
        periodo,
      },
    });
  }
  await prisma.inscripcion.create({
    data: {
      alumnoId: pendiente.id,
      materiaId: materia.id,
      grupoId: grupo.id,
      estado: 'PENDIENTE',
      periodo,
    },
  });
  // Una vez que hay horarios, el titular y el colega necesitan su propio bloque.
  await prisma.horarioMateria.createMany({
    data: [
      { materiaId: materia.id, docenteId: colega.id, dias: 'Lunes' },
      { materiaId: materia.id, docenteId: docente.id, dias: 'Martes' },
      { materiaId: materiaRanking.id, docenteId: ranking.id, dias: 'Lunes' },
    ].map((horario) => ({
      ...horario,
      grupoId: grupo.id,
      horaInicio: '07:00',
      horaFin: '08:00',
    })),
  });

  console.log(
    JSON.stringify({
      materiaId: materia.id,
      grupoId: grupo.id,
      docenteId: docente.id,
      alumnoId: alumno.id,
    }),
  );
}

const accion = process.argv[2];
(accion === 'up'
  ? up()
  : accion === 'down'
    ? down()
    : Promise.reject(new Error('Usa: up | down'))
)
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
