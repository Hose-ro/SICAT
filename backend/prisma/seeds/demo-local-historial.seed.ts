import { ModalidadGrupo, Prisma, PrismaClient } from '@prisma/client';
import type { FotoCierre } from '../../src/calificaciones/cierre-curso.service';
import {
  combinarFechaYHora,
  horarioAplicaEnFecha,
  obtenerClaveSemana,
  sumarDias,
} from '../../src/clases/clases.utils';
import {
  estadoUnidad,
  resultadoCurso,
} from '../../src/common/cierre-curso.util';
import {
  inicioDePeriodo,
  periodoPorFecha,
} from '../../src/common/periodo.util';

export const adminDemo = {
  username: 'demo.admin',
  nombre: 'Audrey Salas Vidal',
};

const materiasPorSemestre = {
  2: [
    {
      clave: 'AED-1286',
      nombre: 'Programación Orientada a Objetos',
      docente: 1,
      unidades: [
        'Clases y objetos',
        'Herencia y polimorfismo',
        'Manejo de excepciones',
      ],
    },
    {
      clave: 'AEF-1052',
      nombre: 'Probabilidad y Estadística',
      docente: 0,
      unidades: [
        'Estadística descriptiva',
        'Distribuciones de probabilidad',
        'Inferencia estadística',
      ],
    },
  ],
  3: [
    {
      clave: 'AED-1026',
      nombre: 'Estructura de Datos',
      docente: 1,
      unidades: [
        'Listas, pilas y colas',
        'Árboles y grafos',
        'Búsqueda y ordenamiento',
      ],
    },
    {
      clave: 'AEC-1061',
      nombre: 'Sistemas Operativos',
      docente: 2,
      unidades: [
        'Procesos e hilos',
        'Administración de memoria',
        'Sistemas de archivos',
      ],
    },
  ],
  4: [
    {
      clave: 'SCC-1017',
      nombre: 'Métodos Numéricos',
      docente: 0,
      unidades: [
        'Errores y aproximaciones',
        'Raíces de ecuaciones',
        'Interpolación numérica',
      ],
    },
    {
      clave: 'AEC-1034',
      nombre: 'Fundamento de Telecomunicaciones',
      docente: 2,
      unidades: [
        'Señales y espectro',
        'Medios de transmisión',
        'Modulación digital',
      ],
    },
  ],
};

type Configuracion = {
  jefe: string;
  docentes: string[];
  grupos: Array<{
    semestre: number;
    seccion: string;
    modalidad: ModalidadGrupo;
    controles: string[];
  }>;
  passwordHash: string;
};

const periodoPrevio = (clave: string) =>
  periodoPorFecha(sumarDias(inicioDePeriodo(clave), -1));

export async function cargarHistorialDemo(
  prisma: PrismaClient,
  demo: Configuracion,
) {
  await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(410264)`;
      const jefe = await tx.usuario.findUniqueOrThrow({
        where: { username: demo.jefe, rol: 'JEFE_CARRERA' },
        select: { carreraId: true, createdAt: true },
      });
      if (jefe.carreraId == null)
        throw new Error('La jefatura de la demo requiere una carrera.');
      const carreraId = jefe.carreraId;
      const actual = periodoPorFecha(jefe.createdAt);
      const periodos = [
        periodoPrevio(actual),
        periodoPrevio(periodoPrevio(actual)),
      ];
      const existentes = await tx.periodoEscolar.findMany({
        where: { clave: { in: periodos } },
        select: { clave: true },
      });
      const admin = await tx.usuario.upsert({
        where: { username: adminDemo.username, rol: 'ADMIN' },
        create: {
          ...adminDemo,
          rol: 'ADMIN',
          password: demo.passwordHash,
          activadoAt: inicioDePeriodo(periodos[1]),
        },
        update: {},
      });
      if (existentes.length === periodos.length) return;

      const docentes = await Promise.all(
        demo.docentes.map((username) =>
          tx.usuario.findUniqueOrThrow({
            where: { username, rol: 'DOCENTE' },
            select: { id: true, nombre: true },
          }),
        ),
      );
      const alumnos = await tx.usuario.findMany({
        where: {
          rol: 'ALUMNO',
          carreraId,
          numeroControl: {
            in: demo.grupos.flatMap(({ controles }) => controles),
          },
        },
        select: { id: true, nombre: true, numeroControl: true, sexo: true },
        orderBy: { numeroControl: 'asc' },
      });

      for (const [indice, periodo] of periodos.entries()) {
        if (existentes.some(({ clave }) => clave === periodo)) continue;
        const agosto = periodo.endsWith('B');
        const fin = new Date(
          Number(periodo.slice(0, 4)),
          agosto ? 11 : 5,
          18,
          23,
          59,
        );
        const inicio = combinarFechaYHora(sumarDias(fin, -83), '00:00');
        const cerradoEn = combinarFechaYHora(sumarDias(fin, 3), '15:00');
        await tx.periodoEscolar.create({
          data: {
            clave: periodo,
            estado: 'CERRADO',
            abiertoEn: inicio,
            cerradoEn,
            abiertoPorId: admin.id,
            cerradoPorId: admin.id,
          },
        });
        await tx.periodoAcademico.createMany({
          data: [ModalidadGrupo.ESCOLARIZADO, ModalidadGrupo.MIXTO].map(
            (modalidad) => ({
              clave: periodo,
              modalidad,
              fechaInicio: inicio,
              fechaFin: fin,
              actualizadoPorId: admin.id,
            }),
          ),
          skipDuplicates: true,
        });

        for (const origen of demo.grupos) {
          const semestre = (origen.semestre -
            indice -
            1) as keyof typeof materiasPorSemestre;
          const grupo = await tx.grupo.create({
            data: {
              carreraId,
              periodo,
              semestre,
              seccion: origen.seccion,
              modalidad: origen.modalidad,
              nombre: `${semestre}${origen.seccion}`,
              activo: false,
              createdAt: inicio,
            },
          });
          const inscritos = alumnos.filter(({ numeroControl }) =>
            origen.controles.includes(numeroControl!),
          );
          const mixto = grupo.modalidad === 'MIXTO';

          for (const [i, ficha] of materiasPorSemestre[semestre].entries()) {
            const docente = docentes[ficha.docente];
            const aula = await tx.aula.findUniqueOrThrow({
              where: {
                nombre: [
                  'Laboratorio B-02',
                  'Laboratorio B-01',
                  'Laboratorio C-01',
                ][ficha.docente],
              },
              select: { id: true },
            });
            const { clave, nombre } = ficha;
            const clave_carreraId = { clave, carreraId };
            await tx.reticulaMateria.upsert({
              where: { clave_carreraId },
              create: { ...clave_carreraId, nombre, semestre },
              update: {},
            });
            const materia = await tx.materia.upsert({
              where: { clave_carreraId },
              create: {
                ...clave_carreraId,
                nombre,
                semestre,
                aulaId: aula.id,
                createdAt: inicio,
                numUnidades: ficha.unidades.length,
                unidades: {
                  create: ficha.unidades.map((nombre, orden) => ({
                    nombre,
                    orden: orden + 1,
                    status: 'FINALIZADA',
                  })),
                },
                grupos: { connect: { id: grupo.id } },
              },
              update: { grupos: { connect: { id: grupo.id } } },
              include: {
                unidades: {
                  orderBy: { orden: 'asc' },
                  select: { id: true, orden: true, nombre: true },
                },
              },
            });
            const contexto = {
              materiaId: materia.id,
              grupoId: grupo.id,
              docenteId: docente.id,
            };
            const dias = mixto
              ? 'Sábado'
              : ['Lunes, Miércoles', 'Martes, Jueves'][i];
            const hora = mixto ? 8 + 2 * i : origen.seccion === 'A' ? 9 : 11;
            const horaInicio = `${String(hora).padStart(2, '0')}:00`;
            const horaFin = `${String(hora + 1).padStart(2, '0')}:00`;
            const horario = await tx.horarioMateria.create({
              data: {
                ...contexto,
                dias,
                horaInicio,
                horaFin,
                semestre,
                aulaId: aula.id,
                createdAt: inicio,
                activo: false,
                periodoArchivado: periodo,
              },
            });
            await tx.inscripcion.createMany({
              data: inscritos.map(({ id }) => ({
                materiaId: materia.id,
                grupoId: grupo.id,
                alumnoId: id,
                periodo,
                estado: 'ACEPTADA',
                aceptadaAt: inicio,
                createdAt: inicio,
              })),
            });

            const fechas = Array.from({ length: 84 }, (_, dia) =>
              sumarDias(inicio, dia),
            ).filter((fecha) => horarioAplicaEnFecha(dias, fecha));
            for (const [sesion, fecha] of fechas.entries()) {
              const unidad =
                materia.unidades[
                  Math.floor((sesion * materia.unidades.length) / fechas.length)
                ];
              const entrada = combinarFechaYHora(fecha, horaInicio);
              const salida = combinarFechaYHora(fecha, horaFin);
              await tx.claseSesion.create({
                data: {
                  ...contexto,
                  fecha: entrada,
                  horaInicio: entrada,
                  horaFin: salida,
                  horarioMateriaId: horario.id,
                  semanaClave: obtenerClaveSemana(fecha),
                  unidadId: unidad.id,
                  unidad: unidad.orden,
                  activa: false,
                  createdAt: entrada,
                  bitacora: `Ejercicios de ${unidad.nombre.toLowerCase()}.`,
                  asistencias: {
                    create: inscritos.map(({ id }, j) => ({
                      alumnoId: id,
                      createdAt: salida,
                      estado:
                        (sesion + j) % 13 === 0
                          ? 'FALTA'
                          : (sesion + j * 2) % 9 === 0
                            ? 'RETARDO'
                            : 'ASISTENCIA',
                    })),
                  },
                },
              });
            }

            const foto: FotoCierre = {
              docente: docente.nombre,
              unidades: materia.unidades,
              alumnos: inscritos.map((alumno, j) => {
                const unidades = materia.unidades.map((unidad) => {
                  const requiereSegunda = unidad.orden === 1 && j === 1;
                  const noPresento = requiereSegunda && i === 1 && indice === 1;
                  const primera = requiereSegunda
                    ? 64
                    : 76 + ((j * 3 + unidad.orden * 4 + i * 5 + indice) % 24);
                  const segunda = requiereSegunda && !noPresento ? 76 : null;
                  const captura = { primera, segunda, noPresento };
                  return {
                    unidadId: unidad.id,
                    ...captura,
                    ...estadoUnidad(captura),
                  };
                });
                return { alumno, unidades, ...resultadoCurso(unidades) };
              }),
            };
            await tx.calificacionUnidad.createMany({
              data: foto.alumnos.flatMap(({ alumno, unidades }) =>
                unidades.map((unidad) => ({
                  ...contexto,
                  periodo,
                  alumnoId: alumno.id,
                  unidadId: unidad.unidadId,
                  calificacionManual: unidad.primera,
                  calificacionSegunda: unidad.segunda,
                  segundaNoPresento: unidad.noPresento,
                  createdAt: fin,
                })),
              ),
            });
            for (const unidad of foto.unidades) {
              const plazo = combinarFechaYHora(
                sumarDias(inicio, unidad.orden * 26),
                '23:59',
              );
              await tx.tarea.create({
                data: {
                  ...contexto,
                  unidad: unidad.orden,
                  unidadId: unidad.id,
                  estado: 'CERRADA',
                  titulo: `Práctica de ${unidad.nombre.toLowerCase()}`,
                  instrucciones:
                    'Resuelve el caso visto en clase y explica cómo comprobaste el resultado.',
                  tipoEntrega: 'PRESENCIAL',
                  fechaPublicacion: sumarDias(plazo, -6),
                  fechaLimite: plazo,
                  horaLimite: '23:59',
                  createdAt: sumarDias(plazo, -6),
                  entregas: {
                    create: foto.alumnos.map(({ alumno, unidades }) => ({
                      alumnoId: alumno.id,
                      fechaEntrega: sumarDias(plazo, -1),
                      fechaRevision: plazo,
                      estadoRevision: 'CALIFICADA',
                      calificacionTipo: 'NUMERICA',
                      calificacion: unidades.find(
                        ({ unidadId }) => unidadId === unidad.id,
                      )?.primera,
                    })),
                  },
                },
              });
            }
            await tx.cierreCurso.create({
              data: {
                ...contexto,
                periodo,
                cerradoEn: fin,
                concentrado: foto satisfies Prisma.InputJsonObject,
              },
            });
          }
        }
      }
    },
    { timeout: 60_000 },
  );
}
