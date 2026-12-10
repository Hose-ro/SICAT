import { EstadoAsistencia, ModalidadGrupo, PrismaClient } from '@prisma/client';
import { hash } from 'bcrypt';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import {
  combinarFechaYHora,
  formatearFechaClave,
  horarioAplicaEnFecha,
  obtenerClaveSemana,
  sumarDias,
} from '../../src/clases/clases.utils';
import { periodoPorFecha } from '../../src/common/periodo.util';
import { huellaSeguimiento } from '../../src/jefes-carrera/supervision.utils';
import {
  buildUploadUrl,
  contenidoParaBd,
  nombreArchivoNuevo,
} from '../../src/tareas/tareas.storage';
import { adminDemo, cargarHistorialDemo } from './demo-local-historial.seed';

const password = 'SicatLocal!2026';
const docentesDemo = [
  { username: 'demo.ines', nombre: 'Inés Valdés Montalvo' },
  { username: 'demo.mateo', nombre: 'Mateo Ríos Cárdenas' },
  { username: 'demo.lucia', nombre: 'Lucía Méndez Solano' },
];
const jefeDemo = { username: 'demo.jefatura', nombre: 'Gabriel Duarte Neri' };
const gruposDemo = [
  {
    nombre: '4A',
    semestre: 4,
    seccion: 'A',
    modalidad: ModalidadGrupo.ESCOLARIZADO,
    alumnos: [
      'Alma Vera Robles',
      'Bruno Vidal Campos',
      'Clara Ríos Téllez',
      'Damián Lara Peña',
      'Elisa Mora Vela',
      'Felipe Ochoa Linares',
      'Gala Paz Cuevas',
      'Hugo Leal Solís',
    ],
  },
  {
    nombre: '4B',
    semestre: 4,
    seccion: 'B',
    modalidad: ModalidadGrupo.ESCOLARIZADO,
    alumnos: [
      'Irene Soto Reyes',
      'Julián Cano Díaz',
      'Karla Vega Sierra',
      'Leo Núñez Vidal',
      'Mara Beltrán Ruiz',
      'Nicolás Ponce Rosas',
      'Olivia Zamora León',
      'Pablo Mena Costa',
    ],
  },
  {
    nombre: '5A',
    semestre: 5,
    seccion: 'A',
    modalidad: ModalidadGrupo.MIXTO,
    alumnos: [
      'Renata Ayala Rivas',
      'Samuel Correa Gil',
      'Tania Nieto Solís',
      'Ulises Rubio Luna',
      'Vera Pardo Vera',
      'Walter Ibarra Cota',
      'Ximena Vidal Sosa',
      'Yael Acosta Salas',
    ],
  },
];
const control = (grupo: number, alumno: number) =>
  String(26990001 + grupo * 8 + alumno);

export const credenciales = [
  ...gruposDemo.map((grupo, i) => ({
    rol: `Alumno ${grupo.nombre}`,
    usuario: control(i, 0),
    nombre: grupo.alumnos[0],
    password,
  })),
  ...docentesDemo.map(({ username, nombre }) => ({
    rol: 'Docente',
    usuario: username,
    nombre,
    password,
  })),
  {
    rol: 'Jefe de carrera',
    usuario: jefeDemo.username,
    nombre: jefeDemo.nombre,
    password,
  },
  {
    rol: 'Administración',
    usuario: adminDemo.username,
    nombre: adminDemo.nombre,
    password,
  },
];

const materiasDemo = [
  {
    clave: 'AEF-1031',
    nombre: 'Fundamentos de Base de Datos',
    semestre: 4,
    docente: 0,
    aula: 'Laboratorio B-02',
    dias: 'Lunes, Miércoles, Viernes',
    horas: ['09:00', '11:00'],
    unidades: [
      [
        'Modelado de datos',
        'Entidades y atributos',
        'Cardinalidad y modelo relacional',
      ],
      [
        'Consultas SQL',
        'Filtros y ordenamiento',
        'Uniones y funciones de agregación',
      ],
      [
        'Normalización',
        'Dependencias funcionales',
        'Primera a tercera forma normal',
      ],
    ],
    tareas: [
      [
        'Modelo de una biblioteca',
        'Diseña el diagrama entidad-relación de una biblioteca e indica la cardinalidad de cada relación.',
      ],
      [
        'Consultas al catálogo',
        'Escribe tres consultas SQL para listar préstamos, buscar libros disponibles y contar préstamos por categoría.',
      ],
      [
        'Laboratorio de JOIN',
        'Resuelve en el laboratorio las consultas de préstamos con INNER JOIN y LEFT JOIN.',
      ],
    ],
  },
  {
    clave: 'SCD-1027',
    nombre: 'Tópicos Avanzados de Programación',
    semestre: 4,
    docente: 1,
    aula: 'Laboratorio B-01',
    dias: 'Martes, Jueves',
    horas: ['10:00', '12:00'],
    unidades: [
      [
        'Interfaces gráficas',
        'Componentes y formularios',
        'Validación y manejo de eventos',
      ],
      [
        'Aplicaciones con persistencia',
        'Separación por capas',
        'Operaciones de alta y consulta',
      ],
      ['Pruebas de software', 'Casos de prueba', 'Pruebas de integración'],
    ],
    tareas: [
      [
        'Formulario de inventario',
        'Entrega un boceto de un formulario de inventario e identifica sus validaciones.',
      ],
      [
        'Catálogo de productos',
        'Documenta las operaciones para agregar y consultar productos en tu aplicación.',
      ],
      [
        'Demostración de la aplicación',
        'Presenta el flujo de alta de un producto y explica dos decisiones de diseño.',
      ],
    ],
  },
  {
    clave: 'SCD-1021',
    nombre: 'Redes de Computadoras',
    semestre: 5,
    docente: 2,
    aula: 'Laboratorio C-01',
    dias: 'Sábado',
    horas: ['08:00'],
    unidades: [
      [
        'Fundamentos de redes',
        'Modelos OSI y TCP/IP',
        'Dispositivos de interconexión',
      ],
      [
        'Direccionamiento IP',
        'Máscaras de subred',
        'Asignación de direcciones',
      ],
      ['Redes locales', 'Segmentación con VLAN', 'Diagnóstico de conectividad'],
    ],
    tareas: [
      [
        'Mapa de una red local',
        'Dibuja la topología de un laboratorio e indica la función de cada dispositivo.',
      ],
      [
        'Plan de direccionamiento',
        'Divide un bloque IPv4 ficticio en cuatro subredes y justifica la máscara seleccionada.',
      ],
      [
        'Práctica de conectividad',
        'Configura dos hosts en el simulador y comprueba su conectividad.',
      ],
    ],
  },
  {
    clave: 'SCA-1025',
    nombre: 'Taller de Base de Datos',
    semestre: 5,
    docente: 0,
    aula: 'Laboratorio B-02',
    dias: 'Sábado',
    horas: ['10:00'],
    unidades: [
      [
        'Diseño de un esquema',
        'Llaves y restricciones',
        'Carga de registros de prueba',
      ],
      ['Transacciones', 'Propiedades ACID', 'Confirmación y reversión'],
      [
        'Administración de datos',
        'Respaldo y restauración',
        'Roles y permisos',
      ],
    ],
    tareas: [
      [
        'Esquema de inventario',
        'Entrega el diseño de las tablas de un inventario e identifica sus llaves.',
      ],
      [
        'Registro de una venta',
        'Explica cómo guardarías una venta y descontarías existencias en una sola transacción.',
      ],
      [
        'Respaldo en laboratorio',
        'Genera y restaura un respaldo de tu base de práctica durante la clase.',
      ],
    ],
  },
];

async function pdfDeEjemplo(nombre: string, titulo: string, texto: string) {
  const pdf = await PDFDocument.create();
  const pagina = pdf.addPage([595, 420]);
  const fuente = await pdf.embedFont(StandardFonts.Helvetica);
  pagina.drawText(titulo, { x: 48, y: 355, size: 16, font: fuente });
  pagina.drawText(texto, {
    x: 48,
    y: 310,
    size: 12,
    font: fuente,
    maxWidth: 499,
  });
  const datos = await pdf.save();
  return {
    nombre,
    tipoArchivo: 'PDF',
    url: buildUploadUrl(nombreArchivoNuevo(nombre)),
    contenido: { create: contenidoParaBd(datos, 'application/pdf') },
  };
}

export async function cargarDemo(prisma: PrismaClient) {
  const hoy = new Date();
  const periodo = periodoPorFecha(hoy);
  const inicio = combinarFechaYHora(sumarDias(hoy, -42), '00:00');
  const fin = combinarFechaYHora(sumarDias(hoy, 18), '23:59');
  const inicioUnidadActiva = combinarFechaYHora(sumarDias(hoy, -14), '00:00');
  const inicioUnidadPendiente = combinarFechaYHora(sumarDias(hoy, 8), '00:00');
  const hashDemo = await hash(password, 12);

  await prisma.$transaction(
    async (tx) => {
      // La transacción y el bloqueo mantienen una sola carga, incluso al lanzar
      // dos veces el comando. Si ya se cargó, conserva los cambios de la demo.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(410264)`;
      if (
        await tx.usuario.findUnique({ where: { username: jefeDemo.username } })
      )
        return;
      if ((await tx.carrera.count()) || (await tx.usuario.count())) {
        throw new Error(
          'La base de la demo ya contiene registros ajenos a esta carga.',
        );
      }

      const carrera = await tx.carrera.create({
        data: {
          codigo: '06',
          nombre: 'Ingeniería en Sistemas Computacionales',
          planEstudios: 'ISIC-2010-224',
        },
      });
      const academia = await tx.academia.create({
        data: { nombre: 'Sistemas Computacionales' },
      });
      const usuario = {
        carreraId: carrera.id,
        password: hashDemo,
        activadoAt: inicio,
      };
      const jefe = await tx.usuario.create({
        data: {
          ...usuario,
          ...jefeDemo,
          rol: 'JEFE_CARRERA',
          carrerasJefe: { create: { carreraId: carrera.id } },
        },
      });
      const docentes = await Promise.all(
        docentesDemo.map((docente) =>
          tx.usuario.create({
            data: {
              ...usuario,
              ...docente,
              rol: 'DOCENTE',
              academias: { connect: { id: academia.id } },
            },
          }),
        ),
      );
      await tx.periodoEscolar.create({
        data: { clave: periodo, abiertoEn: inicio },
      });
      await tx.periodoAcademico.createMany({
        data: [ModalidadGrupo.ESCOLARIZADO, ModalidadGrupo.MIXTO].map(
          (modalidad) => ({
            clave: periodo,
            modalidad,
            fechaInicio: inicio,
            fechaFin: fin,
          }),
        ),
      });

      const grupos = await Promise.all(
        gruposDemo.map(({ alumnos, ...grupo }, indiceGrupo) =>
          tx.grupo.create({
            data: {
              ...grupo,
              carreraId: carrera.id,
              periodo,
              createdAt: inicio,
              alumnos: {
                create: alumnos.map((nombre, i) => ({
                  ...usuario,
                  nombre,
                  semestre: grupo.semestre,
                  rol: 'ALUMNO',
                  numeroControl: control(indiceGrupo, i),
                  sexo: i % 2 ? 'HOMBRE' : 'MUJER',
                  avisoPrivacidadVersion: '2026-11-05',
                  avisoPrivacidadAceptadoAt: inicio,
                })),
              },
            },
            include: { alumnos: { orderBy: { numeroControl: 'asc' } } },
          }),
        ),
      );

      for (const [indiceMateria, demo] of materiasDemo.entries()) {
        const { clave, nombre, semestre, dias } = demo;
        const docente = docentes[demo.docente];
        const aula = await tx.aula.upsert({
          where: { nombre: demo.aula },
          create: {
            nombre: demo.aula,
            edificio: demo.aula.split(' ')[1][0],
            capacidad: 25,
          },
          update: {},
        });
        const gruposMateria = grupos.filter(
          (grupo) => grupo.semestre === semestre,
        );
        const materia = await tx.materia.create({
          data: {
            clave,
            nombre,
            semestre,
            docenteId: docente.id,
            aulaId: aula.id,
            carreraId: carrera.id,
            numUnidades: demo.unidades.length,
            academias: { connect: { id: academia.id } },
            grupos: { connect: gruposMateria.map(({ id }) => ({ id })) },
          },
        });
        await tx.reticulaMateria.create({
          data: { clave, nombre, semestre, carreraId: carrera.id },
        });
        const unidades = await Promise.all(
          demo.unidades.map(([nombre, ...temas], i) =>
            tx.unidad.create({
              data: {
                nombre,
                materiaId: materia.id,
                orden: i + 1,
                status: (['FINALIZADA', 'ACTIVA', 'PENDIENTE'] as const)[i],
                fechaInicio: [
                  inicio,
                  inicioUnidadActiva,
                  inicioUnidadPendiente,
                ][i],
                fechaFin: [
                  sumarDias(inicioUnidadActiva, -1),
                  sumarDias(inicioUnidadPendiente, -1),
                  fin,
                ][i],
                temas: {
                  create: temas.map((nombre, orden) => ({
                    nombre,
                    orden: orden + 1,
                    semana: 1 + i * 3 + orden,
                  })),
                },
              },
              include: { temas: { orderBy: { orden: 'asc' } } },
            }),
          ),
        );
        const criterios = await Promise.all(
          [
            { nombre: 'Actividades', tipo: 'TAREAS', peso: 70, meta: null },
            { nombre: 'Asistencia', tipo: 'ASISTENCIA', peso: 20, meta: null },
            {
              nombre: 'Participación',
              tipo: 'PARTICIPACION',
              peso: 10,
              meta: 3,
            },
          ].map(async ({ peso, meta, ...criterio }, orden) => ({
            ...(await tx.categoriaEvaluacion.create({
              data: {
                ...criterio,
                tipo: criterio.tipo as
                  'TAREAS' | 'ASISTENCIA' | 'PARTICIPACION',
                materiaId: materia.id,
                orden,
              },
            })),
            peso,
            meta,
          })),
        );

        for (const [indiceGrupo, grupo] of gruposMateria.entries()) {
          const oferta = {
            materiaId: materia.id,
            grupoId: grupo.id,
            docenteId: docente.id,
          };
          const grupoMateria = { materiaId: materia.id, grupoId: grupo.id };
          const horaInicio = demo.horas[indiceGrupo];
          const horaFin = `${String(Number(horaInicio.slice(0, 2)) + 1).padStart(2, '0')}:00`;
          const horario = await tx.horarioMateria.create({
            data: {
              ...oferta,
              dias,
              horaInicio,
              horaFin,
              semestre,
              aulaId: aula.id,
              createdAt: inicio,
            },
          });
          await tx.grupo.update({
            where: { id: grupo.id },
            data: { docentes: { connect: { id: docente.id } } },
          });
          await tx.inscripcion.createMany({
            data: grupo.alumnos.map(({ id }) => ({
              ...grupoMateria,
              alumnoId: id,
              periodo,
              estado: 'ACEPTADA',
              aceptadaAt: inicio,
              createdAt: inicio,
            })),
          });
          await tx.categoriaPesoGrupo.createMany({
            data: criterios.map(({ id, peso, meta }) => ({
              grupoId: grupo.id,
              categoriaId: id,
              peso,
              meta,
            })),
          });

          const fechas = Array.from({ length: 42 }, (_, i) =>
            sumarDias(inicio, i),
          ).filter((fecha) => horarioAplicaEnFecha(dias, fecha));
          for (const [i, fecha] of fechas.entries()) {
            // Dos ejemplos para supervisión: una clase sin captura y una parcial.
            const mostrarPendientes = indiceMateria === 0 && indiceGrupo === 1;
            if (mostrarPendientes && i === fechas.length - 1) continue;
            const parcial = mostrarPendientes && i === fechas.length - 2;
            const unidad = unidades[fecha < inicioUnidadActiva ? 0 : 1];
            const tema = unidad.temas[i % unidad.temas.length];
            const sesion = await tx.claseSesion.create({
              data: {
                ...oferta,
                unidad: unidad.orden,
                unidadId: unidad.id,
                horarioMateriaId: horario.id,
                semanaClave: obtenerClaveSemana(fecha),
                fecha: combinarFechaYHora(fecha, horaInicio),
                horaInicio: combinarFechaYHora(fecha, horaInicio),
                horaFin: combinarFechaYHora(fecha, horaFin),
                activa: false,
                registroAtrasado: mostrarPendientes && i === 2,
                bitacora: `Ejercicios guiados sobre ${tema.nombre.toLowerCase()}.`,
                temasVistos: { create: { temaId: tema.id } },
              },
            });
            const estados: EstadoAsistencia[] = [
              'ASISTENCIA',
              'ASISTENCIA',
              'ASISTENCIA',
              'ASISTENCIA',
              'RETARDO',
              'JUSTIFICADA',
            ];
            const lista = parcial ? grupo.alumnos.slice(0, 4) : grupo.alumnos;
            await tx.asistencia.createMany({
              data: lista.map((alumno, j) => ({
                claseSesionId: sesion.id,
                alumnoId: alumno.id,
                createdAt: sesion.horaFin!,
                estado:
                  j === 1 && i % 3 !== 1
                    ? 'FALTA'
                    : estados[(i + j) % estados.length],
              })),
            });
            if (i % 2 === 0) {
              await tx.participacion.create({
                data: {
                  claseSesionId: sesion.id,
                  alumnoId: grupo.alumnos[0].id,
                  docenteId: docente.id,
                  puntos: 1,
                  nota: 'Explicó su solución al grupo.',
                },
              });
            }
            if (
              indiceMateria === 0 &&
              indiceGrupo === 0 &&
              i === fechas.length - 1
            ) {
              const falta = await tx.asistencia.findFirst({
                where: { claseSesionId: sesion.id, estado: 'FALTA' },
              });
              if (falta)
                await tx.justificante.create({
                  data: {
                    asistenciaId: falta.id,
                    motivo: 'Cita médica programada.',
                    estado: 'PENDIENTE',
                  },
                });
            }
          }

          for (const [i, [titulo, instrucciones]] of demo.tareas.entries()) {
            const unidad = unidades[i === 0 ? 0 : 1];
            const venceEn = [-17, 3, 6][i];
            const fechaPublicacion = sumarDias(
              inicioUnidadActiva,
              i === 0 ? -10 : 8 + i,
            );
            const tarea = await tx.tarea.create({
              data: {
                ...oferta,
                titulo,
                instrucciones,
                unidad: unidad.orden,
                unidadId: unidad.id,
                categoriaId: criterios[0].id,
                estado: i === 0 ? 'VENCIDA' : 'PUBLICADA',
                tipoEntrega: i === 2 ? 'PRESENCIAL' : 'EN_LINEA',
                permiteReenvio: i === 1,
                fechaPublicacion,
                fechaLimite: combinarFechaYHora(
                  sumarDias(hoy, venceEn),
                  '23:59',
                ),
                horaLimite: '23:59',
                createdAt: fechaPublicacion,
                ...(i === 1 && {
                  archivos: {
                    create: await pdfDeEjemplo(
                      'guia-de-entrega.pdf',
                      'Guía de entrega',
                      instrucciones,
                    ),
                  },
                }),
              },
            });
            if (i === 0) {
              for (const [j, alumno] of grupo.alumnos.entries()) {
                if (j === 1) continue;
                const archivo = await pdfDeEjemplo(
                  'evidencia.pdf',
                  titulo,
                  `Evidencia ficticia de ${alumno.nombre}.`,
                );
                await tx.entregaTarea.create({
                  data: {
                    tareaId: tarea.id,
                    alumnoId: alumno.id,
                    estadoRevision: 'CALIFICADA',
                    calificacionTipo: 'NUMERICA',
                    calificacion: 96 - j * 3,
                    fechaEntrega: sumarDias(hoy, -18),
                    fechaRevision: sumarDias(hoy, -15),
                    observacion:
                      'Buen desarrollo. Agrega una breve conclusión en la siguiente actividad.',
                    archivoUrl: archivo.url,
                    archivos: { create: archivo },
                  },
                });
              }
            }
            if (i === 1) {
              const alumno = grupo.alumnos[2];
              const archivo = await pdfDeEjemplo(
                'avance.pdf',
                titulo,
                'Primer avance de la actividad de práctica.',
              );
              await tx.entregaTarea.create({
                data: {
                  tareaId: tarea.id,
                  alumnoId: alumno.id,
                  estadoRevision: 'ENTREGADA',
                  fechaEntrega: sumarDias(hoy, -1),
                  comentarioAlumno: 'Adjunto mi primer avance.',
                  archivoUrl: archivo.url,
                  archivos: { create: archivo },
                },
              });
              await tx.notificacion.createMany({
                data: grupo.alumnos.map(({ id }) => ({
                  usuarioId: id,
                  tipo: 'NUEVA_TAREA',
                  titulo: `Nueva tarea: ${titulo}`,
                  mensaje: `Ya está disponible en ${nombre}.`,
                  referenciaTipo: 'Tarea',
                  referenciaId: tarea.id,
                  createdAt: fechaPublicacion,
                })),
              });
            }
          }

          await tx.calificacionUnidad.createMany({
            data: grupo.alumnos.map(({ id }, i) => ({
              ...oferta,
              alumnoId: id,
              periodo,
              unidadId: unidades[0].id,
              calificacionManual: i === 1 ? 54 : 92 - i * 2,
              ...(i === 2 && { puntosExtra: 2 }),
            })),
          });
          await tx.aviso.create({
            data: {
              ...oferta,
              titulo: 'Material para la siguiente clase',
              cuerpo: `Revisa la guía de ${demo.tareas[1][0]} y trae tus dudas a la próxima sesión.`,
              fijado: true,
              createdAt: sumarDias(hoy, -2),
            },
          });
        }
      }

      const convocados = docentes.map(({ id }) => ({ docenteId: id }));
      await tx.reunionAcademica.create({
        data: {
          carreraId: carrera.id,
          creadaPorId: jefe.id,
          titulo: 'Seguimiento de avance académico',
          fecha: formatearFechaClave(sumarDias(hoy, -7)),
          horaInicio: '13:00',
          horaFin: '14:00',
          estado: 'FINALIZADA',
          horaCierre: '13:50',
          lugar: 'Sala de juntas',
          academia: academia.nombre,
          numeroActa: 'ISC-DEMO-01',
          presidenteId: docentes[0].id,
          secretarioId: docentes[1].id,
          convocados: {
            create: convocados.map((docente) => ({
              ...docente,
              asistio: true,
            })),
          },
          acuerdos: {
            create: {
              orden: 1,
              descripcion:
                'Preparar una sesión de asesoría para estudiantes con rezago.',
              responsable: docentes[0].nombre,
              fechaLimite: formatearFechaClave(sumarDias(hoy, 3)),
            },
          },
        },
      });
      await tx.reunionAcademica.create({
        data: {
          carreraId: carrera.id,
          creadaPorId: jefe.id,
          titulo: 'Planeación del cierre del semestre',
          fecha: formatearFechaClave(sumarDias(hoy, 4)),
          horaInicio: '13:00',
          horaFin: '14:00',
          lugar: 'Sala de juntas',
          academia: academia.nombre,
          convocados: { create: convocados },
          puntos: {
            create: [
              {
                orden: 1,
                descripcion: 'Revisar el avance de unidades por grupo.',
              },
              {
                orden: 2,
                descripcion: 'Acordar fechas para la segunda oportunidad.',
              },
            ],
          },
        },
      });
      const alumnoRiesgo = grupos[0].alumnos[1];
      const tipo = 'ALUMNO_RIESGO';
      const fechaRevision = sumarDias(hoy, 3);
      await tx.alertaCarrera.create({
        data: {
          carreraId: carrera.id,
          periodo,
          tipo,
          fingerprint: huellaSeguimiento(carrera.id, periodo, {
            tipo,
            alumnoId: alumnoRiesgo.id,
          }),
          titulo: alumnoRiesgo.nombre,
          mensaje: 'Faltas recurrentes y actividades pendientes.',
          referenciaTipo: 'Alumno',
          referenciaId: alumnoRiesgo.id,
          responsableId: docentes[0].id,
          estado: 'EN_SEGUIMIENTO',
          fechaSeguimiento: fechaRevision,
          notas: {
            create: {
              autorId: jefe.id,
              texto:
                'Se programó una asesoría para revisar entregas y asistencia.',
              estado: 'EN_SEGUIMIENTO',
              fechaRevision,
            },
          },
        },
      });
    },
    { timeout: 60_000 },
  );

  await cargarHistorialDemo(prisma, {
    jefe: jefeDemo.username,
    docentes: docentesDemo.map(({ username }) => username),
    grupos: gruposDemo.map(({ semestre, seccion, modalidad, alumnos }, i) => ({
      semestre,
      seccion,
      modalidad,
      controles: alumnos.map((_, j) => control(i, j)),
    })),
    passwordHash: hashDemo,
  });
}
