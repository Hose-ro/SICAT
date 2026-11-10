import {
  crearCodigosActivacion,
  VIGENCIA_CODIGO_MS,
} from '../common/activacion.util';
import {
  Injectable,
  Optional,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { ModalidadGrupo, Prisma, Rol } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { UsuariosService } from '../usuarios/usuarios.service';
import { CreateGrupoDto } from './dto/create-grupo.dto';
import { UpdateGrupoDto } from './dto/update-grupo.dto';
import { hayConflictoHorario } from '../horarios/utils/conflicto-horario.util';
import { HorariosService } from '../horarios/horarios.service';
import { unidadesIniciales } from '../common/unidades.util';
import { gruposDelDocenteWhere } from '../common/grupo-ownership';
import {
  inscribirAlumnosDelGrupo,
  quitarInscripcionesDelGrupo,
} from '../common/inscripciones-grupo';
import { getCurrentAcademicPeriod } from '../common/periodo.util';
import {
  normalizeControlNumber,
  normalizeEmail,
  normalizeName,
  normalizePhone,
} from '../common/identity-normalization';
import { CrearAlumnoGrupoDto } from './dto/crear-alumno-grupo.dto';
import { ImportarAlumnosGrupoDto } from './dto/importar-alumnos-grupo.dto';
import { CompletarAlumnoGrupoDto } from './dto/completar-alumno-grupo.dto';
import { CorreoCodigosService } from '../common/correo-codigos.service';
import type { EntregaCodigos } from './dto/generar-codigos-activacion.dto';

/** Una fila de la lista, ya comparada con el grupo y con las cuentas. */
interface FilaAnalizada {
  nombre: string;
  numeroControl?: string;
  email?: string;
  telefono?: string;
  estado: 'NUEVO' | 'VINCULAR' | 'EN_GRUPO' | 'ERROR';
  alumnoId?: number;
  nombreActual?: string;
  nombreCambio?: boolean;
  motivo?: string;
}

/**
 * El mismo nombre aunque cambie el orden, los acentos o las mayúsculas:
 * "PÉREZ LÓPEZ ANA" y "Ana Perez Lopez" son la misma persona.
 */
export function claveDeNombre(nombre: string) {
  return nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-zñ\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(' ');
}

/** Código que alguien entrega en persona; `motivo` dice por qué no se envió. */
export interface CodigoParaEntregar {
  id: number;
  nombre: string;
  numeroControl: string | null;
  codigo: string | undefined;
  motivo?: 'SIN_CORREO' | 'ENVIO_FALLIDO';
}

const SECCIONES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/** El nombre del grupo lo escribe el administrador: se guarda normalizado. */
function normalizarNombreGrupo(nombre: string) {
  return nombre.trim().replace(/\s+/g, ' ').toUpperCase();
}

/** El periodo también es libre ("2026-A", "Agosto-Diciembre"): sólo se limpia. */
function normalizarPeriodo(periodo: string) {
  return periodo.trim().replace(/\s+/g, ' ');
}

/**
 * Letra de sección implícita en el nombre, o `undefined` si no la hay. En un
 * mixto la S que precede a la letra es parte de la convención (103-SA), no
 * la sección; en un escolarizado "103-SA" sería sección A con una S extraña,
 * así que ahí sólo cuenta la letra pegada al número o al guion.
 */
export function seccionDelNombre(nombre: string, modalidad: ModalidadGrupo) {
  const patron = modalidad === 'MIXTO' ? /[0-9-]S?([A-Z])$/ : /[0-9-]([A-Z])$/;
  return patron.exec(nombre)?.[1];
}

const INCLUDE_LIST = {
  carrera: { select: { id: true, nombre: true, codigo: true } },
  _count: {
    select: { alumnos: { where: { activo: true } }, materias: true },
  },
};

const INCLUDE_DETAIL = {
  carrera: { select: { id: true, nombre: true, codigo: true } },
  alumnos: {
    select: {
      id: true,
      nombre: true,
      numeroControl: true,
      email: true,
      sexo: true,
      activadoAt: true,
    },
    where: { activo: true },
  },
  materias: {
    select: {
      id: true,
      nombre: true,
      clave: true,
      dias: true,
      horaInicio: true,
      horaFin: true,
      semestre: true,
      docente: { select: { id: true, nombre: true } },
      aula: { select: { id: true, nombre: true } },
    },
  },
};

type GrupoDocentePayload = Prisma.GrupoGetPayload<{
  include: {
    carrera: { select: { id: true; nombre: true; codigo: true } };
    docentes: { select: { id: true } };
    _count: {
      select: { alumnos: { where: { activo: true } }; materias: true };
    };
    horarios: {
      select: {
        dias: true;
        horaInicio: true;
        horaFin: true;
        aula: { select: { id: true; nombre: true } };
        materia: {
          select: {
            id: true;
            nombre: true;
            clave: true;
            unidades: {
              select: { id: true; nombre: true; orden: true; status: true };
            };
          };
        };
      };
    };
  };
}>;

@Injectable()
export class GruposService {
  constructor(
    private prisma: PrismaService,
    private horarios: HorariosService,
    private usuarios: UsuariosService,
    @Optional() private correo?: CorreoCodigosService,
  ) {}

  // ─── Crear grupo ────────────────────────────────────────────────────────────

  async crearGrupo(dto: CreateGrupoDto) {
    const carrera = await this.prisma.carrera.findUnique({
      where: { id: dto.carreraId },
    });
    if (!carrera) throw new NotFoundException('Carrera no encontrada');

    const nombre = normalizarNombreGrupo(dto.nombre);
    const periodo = normalizarPeriodo(dto.periodo);
    const modalidad = dto.modalidad ?? 'ESCOLARIZADO';

    const existe = await this.prisma.grupo.findFirst({
      where: { nombre, periodo },
    });
    if (existe)
      throw new ConflictException(
        `Ya existe el grupo "${nombre}" en el periodo ${periodo}`,
      );

    const seccion = await this.resolverSeccion(
      nombre,
      { ...dto, periodo, modalidad },
      carrera.nombre,
    );

    // Obtener materias del catálogo de retícula para este semestre/carrera
    const reticulaMaterias = await this.prisma.reticulaMateria.findMany({
      where: { semestre: dto.semestre, carreraId: dto.carreraId, activo: true },
    });

    // Auto-crear Materia records que aún no existan (sin horario ni docente asignados)
    for (const rm of reticulaMaterias) {
      const existente = await this.prisma.materia.findFirst({
        where: { clave: rm.clave, carreraId: dto.carreraId },
      });
      if (!existente) {
        await this.prisma.materia.create({
          data: {
            nombre: rm.nombre,
            clave: rm.clave,
            semestre: rm.semestre,
            carreraId: dto.carreraId,
            horaInicio: '00:00',
            horaFin: '00:00',
            dias: '',
            numUnidades: 3,
            unidades: { create: unidadesIniciales(3) },
          },
        });
      }
    }

    const claves = reticulaMaterias.map((r) => r.clave);
    const secciones = await this.prisma.materia.findMany({
      where: { clave: { in: claves }, carreraId: dto.carreraId },
    });

    return this.prisma.grupo.create({
      data: {
        nombre,
        semestre: dto.semestre,
        seccion,
        carreraId: dto.carreraId,
        periodo,
        modalidad,
        materias: {
          connect: secciones.map((m) => ({ id: m.id })),
        },
      },
      include: INCLUDE_DETAIL,
    });
  }

  /**
   * La sección ya no se captura: se toma de la letra final del nombre
   * (103A, 103-A y el mixto 103-SA → A) y, si esa letra está ocupada o el
   * nombre no termina en letra, se asigna la primera libre de ese semestre,
   * carrera, periodo y modalidad. Sigue sirviendo para emparejar al alumno
   * que sube su horario.
   */
  private async resolverSeccion(
    nombre: string,
    dto: CreateGrupoDto & { modalidad: ModalidadGrupo },
    carreraNombre: string,
  ) {
    const clave = {
      semestre: dto.semestre,
      carreraId: dto.carreraId,
      periodo: dto.periodo,
      modalidad: dto.modalidad,
    };

    if (dto.seccion) {
      await this.ensureSeccionLibre(
        { ...clave, seccion: dto.seccion },
        carreraNombre,
      );
      return dto.seccion;
    }

    const ocupadas = await this.prisma.grupo.findMany({
      where: clave,
      select: { seccion: true },
    });
    const tomadas = new Set(ocupadas.map((grupo) => grupo.seccion));

    // Sólo se interpreta como sección la letra final que sigue a un número o
    // a un guion, con la S del grupo mixto opcional en medio (103A, 103-A,
    // 103-SA); en un nombre como "GRUPO NUEVO" la última letra no lo es.
    const sufijo = seccionDelNombre(nombre, dto.modalidad);
    if (sufijo && !tomadas.has(sufijo)) return sufijo;

    const libre = SECCIONES.find((letra) => !tomadas.has(letra));
    if (!libre) {
      throw new ConflictException(
        `El semestre ${dto.semestre} de ${carreraNombre} ya tiene 26 grupos ${dto.modalidad === 'MIXTO' ? 'mixtos' : 'escolarizados'} en el periodo ${dto.periodo}`,
      );
    }
    return libre;
  }

  /**
   * La base sólo admite una sección por semestre, carrera, periodo y
   * modalidad, aunque el nombre del grupo ahora sea libre.
   */
  private async ensureSeccionLibre(
    clave: {
      semestre: number;
      seccion: string;
      carreraId: number;
      periodo: string;
      modalidad: ModalidadGrupo;
    },
    carreraNombre: string,
    excluirGrupoId?: number,
  ) {
    const ocupada = await this.prisma.grupo.findFirst({
      where: {
        ...clave,
        ...(excluirGrupoId ? { id: { not: excluirGrupoId } } : {}),
      },
      select: { nombre: true },
    });
    if (ocupada) {
      throw new ConflictException(
        `La sección ${clave.seccion} del semestre ${clave.semestre} de ${carreraNombre} ya la ocupa el grupo ${clave.modalidad === 'MIXTO' ? 'mixto' : 'escolarizado'} "${ocupada.nombre}" en el periodo ${clave.periodo}`,
      );
    }
  }

  // ─── Listar grupos ──────────────────────────────────────────────────────────

  async listarGrupos(filtros: {
    carreraId?: number;
    semestre?: number;
    periodo?: string;
    modalidad?: ModalidadGrupo;
  }) {
    const grupos = await this.prisma.grupo.findMany({
      where: {
        activo: true,
        ...(filtros.carreraId && { carreraId: filtros.carreraId }),
        ...(filtros.semestre && { semestre: filtros.semestre }),
        ...(filtros.periodo && { periodo: filtros.periodo }),
        ...(filtros.modalidad && { modalidad: filtros.modalidad }),
      },
      include: INCLUDE_LIST,
      orderBy: [{ semestre: 'asc' }, { nombre: 'asc' }],
    });

    const sinActivar = await this.contarSinActivar(
      grupos.map((grupo) => grupo.id),
    );
    return grupos.map((grupo) => ({
      ...grupo,
      alumnosSinActivar: sinActivar.get(grupo.id) ?? 0,
    }));
  }

  /**
   * Cuántos alumnos de cada grupo no han activado su cuenta: así se ve qué
   * grupos van atrasados sin abrirlos uno por uno.
   */
  private async contarSinActivar(grupoIds: number[]) {
    if (grupoIds.length === 0) return new Map<number, number>();
    const filas = await this.prisma.usuario.groupBy({
      by: ['grupoId'],
      where: {
        grupoId: { in: grupoIds },
        rol: Rol.ALUMNO,
        activo: true,
        activadoAt: null,
      },
      _count: { _all: true },
    });
    return new Map(
      filas.map((fila) => [fila.grupoId as number, fila._count._all]),
    );
  }

  /**
   * Sólo lo necesario para elegir grupo al programar una clase: sin alumnos ni
   * materias, de modo que el docente no vea más de lo que necesita.
   */
  listarCatalogo(filtros: {
    carreraId?: number;
    semestre?: number;
    periodo?: string;
  }) {
    return this.prisma.grupo.findMany({
      where: {
        activo: true,
        ...(filtros.carreraId && { carreraId: filtros.carreraId }),
        ...(filtros.semestre && { semestre: filtros.semestre }),
        ...(filtros.periodo && { periodo: filtros.periodo }),
      },
      select: {
        id: true,
        nombre: true,
        semestre: true,
        seccion: true,
        periodo: true,
        modalidad: true,
        carreraId: true,
        carrera: { select: { id: true, nombre: true, codigo: true } },
      },
      orderBy: [{ semestre: 'asc' }, { nombre: 'asc' }],
    });
  }

  // ─── Mis grupos (docente) ───────────────────────────────────────────────────

  private gruposDelDocenteWhere(docenteId: number): Prisma.GrupoWhereInput {
    return gruposDelDocenteWhere(docenteId);
  }

  private incluirParaDocente(docenteId: number) {
    return {
      carrera: { select: { id: true, nombre: true, codigo: true } },
      docentes: { where: { id: docenteId }, select: { id: true } },
      _count: {
        select: { alumnos: { where: { activo: true } }, materias: true },
      },
      horarios: {
        where: { docenteId, activo: true },
        select: {
          dias: true,
          horaInicio: true,
          horaFin: true,
          aula: { select: { id: true, nombre: true } },
          materia: {
            select: {
              id: true,
              nombre: true,
              clave: true,
              unidades: {
                orderBy: { orden: 'asc' as const },
                select: { id: true, nombre: true, orden: true, status: true },
              },
            },
          },
        },
      },
    };
  }

  /**
   * `agregado` distingue el grupo que el docente puede quitar de su lista del
   * que viene de su horario, que sólo desaparece si se lo reprograman.
   */
  private formatearParaDocente(grupo: GrupoDocentePayload) {
    const { docentes, horarios, ...resto } = grupo;

    // Una materia puede ocupar varios bloques del horario con el mismo grupo,
    // así que se agrupan bajo la materia en vez de repetirla.
    const porMateria = new Map<
      number,
      {
        id: number;
        nombre: string;
        clave: string;
        unidadActiva: { id: number; nombre: string; orden: number } | null;
        horarios: Array<{
          dias: string;
          horaInicio: string;
          horaFin: string;
          aula: { id: number; nombre: string } | null;
        }>;
      }
    >();

    for (const bloque of horarios) {
      const { unidades, ...materia } = bloque.materia;
      if (!porMateria.has(materia.id)) {
        const activa = unidades.find((unidad) => unidad.status === 'ACTIVA');
        porMateria.set(materia.id, {
          ...materia,
          unidadActiva: activa
            ? { id: activa.id, nombre: activa.nombre, orden: activa.orden }
            : null,
          horarios: [],
        });
      }
      porMateria.get(materia.id)?.horarios.push({
        dias: bloque.dias,
        horaInicio: bloque.horaInicio,
        horaFin: bloque.horaFin,
        aula: bloque.aula,
      });
    }

    const materias = [...porMateria.values()].sort((a, b) =>
      a.nombre.localeCompare(b.nombre, 'es'),
    );
    return { ...resto, agregado: docentes.length > 0, materias };
  }

  async listarGruposDocente(docenteId: number) {
    const grupos = await this.prisma.grupo.findMany({
      where: this.gruposDelDocenteWhere(docenteId),
      include: this.incluirParaDocente(docenteId),
      orderBy: [{ semestre: 'asc' }, { nombre: 'asc' }],
    });
    const sinActivar = await this.contarSinActivar(
      grupos.map((grupo) => grupo.id),
    );
    return grupos.map((grupo) => ({
      ...this.formatearParaDocente(grupo),
      alumnosSinActivar: sinActivar.get(grupo.id) ?? 0,
    }));
  }

  async obtenerGrupoDocente(id: number, docenteId: number) {
    const grupo = await this.prisma.grupo.findFirst({
      where: { ...this.gruposDelDocenteWhere(docenteId), id },
      include: {
        ...this.incluirParaDocente(docenteId),
        alumnos: {
          where: { activo: true },
          select: {
            id: true,
            nombre: true,
            numeroControl: true,
            email: true,
            telefono: true,
            sexo: true,
            activadoAt: true,
          },
          orderBy: { nombre: 'asc' },
        },
      },
    });
    if (!grupo) {
      throw new NotFoundException('Grupo no encontrado entre tus grupos');
    }
    const { alumnos, ...resto } = grupo;
    const formateado = this.formatearParaDocente(resto);
    const externos = await this.alumnosExternosDelDocente(
      id,
      formateado.materias.map((materia) => materia.id),
    );
    return {
      ...formateado,
      alumnos: [...alumnos, ...externos].sort((a, b) =>
        a.nombre.localeCompare(b.nombre, 'es'),
      ),
    };
  }

  /** Materias que el docente imparte al grupo según su horario activo. */
  private async materiasDelDocenteEnGrupo(grupoId: number, docenteId: number) {
    const bloques = await this.prisma.horarioMateria.findMany({
      where: { grupoId, docenteId, activo: true },
      select: { materiaId: true },
    });
    return [...new Set(bloques.map((bloque) => bloque.materiaId))];
  }

  /**
   * Alumnos de fuera del grupo que el docente sumó a sus materias en él. No
   * pertenecen al grupo: sólo tienen inscripción en esas materias con este
   * grupo, así que no aparecen en las de otros docentes. `materias` dice en
   * cuáles están.
   */
  private async alumnosExternosDelDocente(
    grupoId: number,
    materiaIds: number[],
    alumnoIds?: number[],
  ) {
    if (materiaIds.length === 0) return [];
    const inscripciones = await this.prisma.inscripcion.findMany({
      where: {
        grupoId,
        materiaId: { in: materiaIds },
        estado: 'ACEPTADA',
        periodo: getCurrentAcademicPeriod(),
        ...(alumnoIds ? { alumnoId: { in: alumnoIds } } : {}),
        alumno: {
          rol: Rol.ALUMNO,
          activo: true,
          OR: [{ grupoId: null }, { grupoId: { not: grupoId } }],
        },
      },
      select: {
        materia: { select: { id: true, nombre: true } },
        alumno: {
          select: {
            id: true,
            nombre: true,
            numeroControl: true,
            email: true,
            telefono: true,
            sexo: true,
          },
        },
      },
    });

    const porAlumno = new Map<
      number,
      (typeof inscripciones)[number]['alumno'] & {
        externo: true;
        materias: { id: number; nombre: string }[];
      }
    >();
    for (const { alumno, materia } of inscripciones) {
      const actual = porAlumno.get(alumno.id) ?? {
        ...alumno,
        externo: true as const,
        materias: [],
      };
      actual.materias.push(materia);
      porAlumno.set(alumno.id, actual);
    }
    return [...porAlumno.values()];
  }

  async agregarGrupoDocente(docenteId: number, grupoId: number) {
    const grupo = await this.prisma.grupo.findUnique({
      where: { id: grupoId },
      select: { id: true, nombre: true, activo: true },
    });
    if (!grupo || !grupo.activo)
      throw new NotFoundException('Grupo no encontrado');

    const yaEsMio = await this.prisma.grupo.count({
      where: { id: grupoId, docentes: { some: { id: docenteId } } },
    });
    if (yaEsMio) {
      throw new ConflictException(
        `El grupo "${grupo.nombre}" ya está en tus grupos`,
      );
    }

    await this.prisma.grupo.update({
      where: { id: grupoId },
      data: { docentes: { connect: { id: docenteId } } },
    });

    return this.obtenerGrupoDocente(grupoId, docenteId);
  }

  /**
   * Sólo se suelta el vínculo que el docente creó: si el grupo sigue en su
   * horario continúa apareciendo en la lista, porque ahí no lo puso él.
   */
  async quitarGrupoDocente(docenteId: number, grupoId: number) {
    const agregado = await this.prisma.grupo.count({
      where: { id: grupoId, docentes: { some: { id: docenteId } } },
    });
    if (!agregado) {
      throw new NotFoundException('Ese grupo no lo agregaste a tus grupos');
    }

    await this.prisma.grupo.update({
      where: { id: grupoId },
      data: { docentes: { disconnect: { id: docenteId } } },
    });
    return { ok: true };
  }

  // ─── Alumnos de mis grupos (docente) ────────────────────────────────────────

  private async asegurarGrupoDelDocente(grupoId: number, docenteId: number) {
    const grupo = await this.prisma.grupo.findFirst({
      where: { ...this.gruposDelDocenteWhere(docenteId), id: grupoId },
      select: { id: true, nombre: true, carreraId: true, semestre: true },
    });
    if (!grupo) {
      throw new NotFoundException('Grupo no encontrado entre tus grupos');
    }
    return grupo;
  }

  /**
   * Alumnos de la carrera del grupo que todavía no están en él. Se devuelve
   * también el grupo actual de cada uno: el docente puede sumarlo a su
   * materia, pero el alumno sigue perteneciendo a ese grupo.
   */
  async buscarAlumnosParaGrupo(
    grupoId: number,
    docenteId: number,
    busqueda?: string,
  ) {
    const grupo = await this.asegurarGrupoDelDocente(grupoId, docenteId);
    const texto = busqueda?.trim();

    return this.prisma.usuario.findMany({
      where: {
        rol: Rol.ALUMNO,
        activo: true,
        carreraId: grupo.carreraId,
        AND: [
          // `NOT: { grupoId }` dejaría fuera a los que no tienen grupo, que
          // son justo los que el docente puede agregar.
          { OR: [{ grupoId: null }, { grupoId: { not: grupoId } }] },
          ...(texto
            ? [
                {
                  OR: [
                    {
                      nombre: { contains: texto, mode: 'insensitive' as const },
                    },
                    {
                      numeroControl: {
                        contains: texto,
                        mode: 'insensitive' as const,
                      },
                    },
                  ],
                },
              ]
            : []),
        ],
      },
      select: {
        id: true,
        nombre: true,
        numeroControl: true,
        semestre: true,
        sexo: true,
        grupo: { select: { id: true, nombre: true } },
      },
      orderBy: { nombre: 'asc' },
      take: 50,
    });
  }

  /**
   * El docente suma alumnos de fuera del grupo (sin grupo o de otro grupo)
   * sólo a sus materias en él. No los mete al grupo: eso los inscribiría en
   * todas las materias y aparecerían en las listas de los demás docentes.
   */
  async agregarAlumnosAMiGrupo(
    grupoId: number,
    docenteId: number,
    alumnoIds: number[],
    materiaIds?: number[],
  ) {
    await this.asegurarGrupoDelDocente(grupoId, docenteId);

    const misMaterias = await this.materiasDelDocenteEnGrupo(
      grupoId,
      docenteId,
    );
    if (misMaterias.length === 0) {
      throw new BadRequestException(
        'Todavía no impartes ninguna materia en este grupo: el alumno se agrega a una materia.',
      );
    }
    if (materiaIds?.some((materiaId) => !misMaterias.includes(materiaId))) {
      throw new BadRequestException(
        'Sólo puedes agregar alumnos a las materias que impartes en este grupo',
      );
    }

    const ids = [...new Set(alumnoIds)];
    const alumnos = await this.prisma.usuario.findMany({
      where: { id: { in: ids }, rol: Rol.ALUMNO, activo: true },
      select: { id: true },
    });
    if (alumnos.length !== ids.length) {
      throw new BadRequestException(
        'Uno o más alumnos no existen, no están activos o no tienen rol ALUMNO',
      );
    }

    await inscribirAlumnosDelGrupo(this.prisma, grupoId, {
      alumnoIds: ids,
      materiaIds: materiaIds ?? misMaterias,
    });
    return this.obtenerGrupoDocente(grupoId, docenteId);
  }

  /**
   * Da de alta la cuenta y la deja en el grupo, con su carrera y semestre.
   * El docente no le pone contraseña: la cuenta nace pendiente de activar y
   * el alumno la activa con su código, igual que los que vienen en la lista.
   */
  async crearAlumnoEnMiGrupo(
    grupoId: number,
    docenteId: number,
    dto: CrearAlumnoGrupoDto,
  ) {
    const grupo = await this.asegurarGrupoDelDocente(grupoId, docenteId);
    const entrega = dto.entrega ?? 'PERSONA';
    this.asegurarEntregaDisponible(entrega);

    const alumno = await this.usuarios.create({
      nombre: dto.nombre,
      numeroControl: dto.numeroControl,
      // Nadie la conoce: sólo existe porque la cuenta la exige.
      password: randomBytes(24).toString('hex'),
      email: dto.email,
      telefono: dto.telefono,
      carreraId: grupo.carreraId,
      semestre: grupo.semestre,
      rol: Rol.ALUMNO,
    });

    await this.prisma.usuario.update({
      where: { id: alumno.id },
      data: { grupoId, activadoAt: null },
    });
    await inscribirAlumnosDelGrupo(this.prisma, grupoId, {
      alumnoIds: [alumno.id],
    });

    const codigo = await this.entregarCodigos(
      [
        {
          id: alumno.id,
          nombre: alumno.nombre,
          numeroControl: alumno.numeroControl,
          email: alumno.email,
        },
      ],
      entrega,
    );
    return {
      alumno: {
        id: alumno.id,
        nombre: alumno.nombre,
        numeroControl: alumno.numeroControl,
      },
      ...codigo,
    };
  }

  /**
   * Alta masiva desde la lista que el docente sube (Excel/CSV). Igual que la
   * importación por materia, sólo el nombre es obligatorio y quien ya existe
   * se vincula en lugar de duplicarse; lo que cambia es el destino: aquí el
   * alumno queda en el grupo.
   */
  async importarAlumnosAMiGrupo(
    grupoId: number,
    docenteId: number,
    dto: ImportarAlumnosGrupoDto,
  ) {
    const grupo = await this.asegurarGrupoDelDocente(grupoId, docenteId);
    return this.importarAlumnosEnGrupo(grupo, dto);
  }

  /** El admin carga el padrón de cualquier grupo con la misma regla. */
  async importarAlumnosAGrupo(grupoId: number, dto: ImportarAlumnosGrupoDto) {
    const grupo = await this.prisma.grupo.findUnique({
      where: { id: grupoId },
      select: { id: true, nombre: true, carreraId: true, semestre: true },
    });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');
    return this.importarAlumnosEnGrupo(grupo, dto);
  }

  /**
   * Códigos de activación de los alumnos del grupo. Por defecto sólo de los
   * que no han activado; con `todos` también reemplaza los de quienes ya
   * entraron (sirve para recuperar cuentas sin correo).
   */
  async generarCodigosActivacion(
    grupoId: number,
    todos = false,
    entrega: EntregaCodigos = 'PERSONA',
  ) {
    const grupo = await this.prisma.grupo.findUnique({
      where: { id: grupoId },
      select: { id: true, nombre: true },
    });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');
    return this.emitirCodigos(grupo, todos, entrega);
  }

  /**
   * El docente reparte los códigos de su grupo, en persona o por correo. Sólo
   * a quienes no han activado: reemplazar el código de una cuenta en uso
   * equivale a cambiarle la contraseña, y eso lo hace la administración.
   */
  async generarCodigosDeMiGrupo(
    grupoId: number,
    docenteId: number,
    entrega: EntregaCodigos = 'PERSONA',
  ) {
    const grupo = await this.asegurarGrupoDelDocente(grupoId, docenteId);
    return this.emitirCodigos(
      { id: grupo.id, nombre: grupo.nombre },
      false,
      entrega,
    );
  }

  /** Si se pueden mandar códigos por correo y a qué dominio. */
  opcionesEntregaCodigos() {
    return {
      correo: this.correo?.disponible() ?? false,
      dominio: this.correo?.dominio ?? null,
    };
  }

  /**
   * Genera los códigos y, si se pidió por correo, manda cada uno al alumno.
   * El código enviado ya no se devuelve: sólo vuelven los que hay que
   * entregar en persona (sin correo válido o con envío fallido).
   */
  private async emitirCodigos(
    grupo: { id: number; nombre: string },
    todos: boolean,
    entrega: EntregaCodigos,
  ) {
    this.asegurarEntregaDisponible(entrega);
    const alumnos = await this.prisma.usuario.findMany({
      where: {
        grupoId: grupo.id,
        rol: Rol.ALUMNO,
        activo: true,
        ...(todos ? {} : { activadoAt: null }),
      },
      select: {
        id: true,
        nombre: true,
        numeroControl: true,
        email: true,
      },
      orderBy: { nombre: 'asc' },
    });
    return { grupo, ...(await this.entregarCodigos(alumnos, entrega)) };
  }

  private asegurarEntregaDisponible(entrega: EntregaCodigos) {
    if (entrega === 'CORREO' && !this.correo?.disponible()) {
      throw new BadRequestException(
        'El envío de códigos por correo no está configurado; entrégalos en persona',
      );
    }
  }

  /**
   * Genera un código por alumno y, si se pidió por correo, manda cada uno.
   * El código enviado ya no se devuelve: sólo vuelven los que hay que
   * entregar en persona (sin correo válido o con envío fallido).
   */
  private async entregarCodigos(
    alumnos: {
      id: number;
      nombre: string;
      numeroControl: string | null;
      email: string | null;
    }[],
    entrega: EntregaCodigos,
  ): Promise<{
    entrega: EntregaCodigos;
    vigenciaDias: number;
    enviados: number;
    alumnos: CodigoParaEntregar[];
  }> {
    const ahora = new Date();
    const codigos = await this.prisma.$transaction((tx) =>
      crearCodigosActivacion(
        tx,
        alumnos.map((alumno) => alumno.id),
        ahora,
      ),
    );
    const codigoPorAlumno = new Map(
      codigos.map((item) => [item.usuarioId, item.codigo]),
    );
    const vigenciaDias = Math.round(VIGENCIA_CODIGO_MS / 86_400_000);

    if (entrega !== 'CORREO' || !this.correo) {
      return {
        entrega: 'PERSONA',
        vigenciaDias,
        enviados: 0,
        alumnos: alumnos.map(({ id, nombre, numeroControl }) => ({
          id,
          nombre,
          numeroControl,
          codigo: codigoPorAlumno.get(id),
        })),
      };
    }

    const vence = new Date(ahora.getTime() + VIGENCIA_CODIGO_MS);
    const enPersona: CodigoParaEntregar[] = [];
    let enviados = 0;
    // Uno por uno: un grupo son pocas decenas y así el SMTP no rechaza ráfagas.
    for (const alumno of alumnos) {
      const codigo = codigoPorAlumno.get(alumno.id);
      const destino = this.correo.destinoValido(alumno.email);
      const base = {
        id: alumno.id,
        nombre: alumno.nombre,
        numeroControl: alumno.numeroControl,
        codigo,
      };
      if (!destino || !codigo) {
        enPersona.push({ ...base, motivo: 'SIN_CORREO' });
        continue;
      }
      const ok = await this.correo.enviarCodigo({
        email: destino,
        nombre: alumno.nombre,
        numeroControl: alumno.numeroControl,
        codigo,
        vence,
      });
      if (ok) enviados += 1;
      else enPersona.push({ ...base, motivo: 'ENVIO_FALLIDO' });
    }
    return { entrega: 'CORREO', vigenciaDias, enviados, alumnos: enPersona };
  }

  /**
   * Compara la lista con el grupo antes de importarla: quién es nuevo, quién
   * ya está (y si su nombre cambió), quién ya no viene y qué filas no se
   * pueden importar. No modifica nada.
   */
  private async analizarImportacion(
    grupo: { id: number; carreraId: number },
    filas: ImportarAlumnosGrupoDto['alumnos'],
  ) {
    const miembros = await this.prisma.usuario.findMany({
      where: { grupoId: grupo.id, rol: Rol.ALUMNO, activo: true },
      select: { id: true, nombre: true, numeroControl: true },
      orderBy: { nombre: 'asc' },
    });
    // Sin número de control ni correo, la fila sólo se puede reconocer por
    // el nombre, y sólo dentro del grupo (si no, se duplicaría la cuenta).
    const miembroPorNombre = new Map<string, (typeof miembros)[number]>();
    for (const miembro of miembros) {
      const clave = claveDeNombre(miembro.nombre);
      if (miembroPorNombre.has(clave)) miembroPorNombre.delete(clave);
      else miembroPorNombre.set(clave, miembro);
    }

    const analisis: FilaAnalizada[] = [];
    const reconocidos = new Set<number>();
    const vistos = new Set<string>();

    for (const fila of filas) {
      const nombre = normalizeName(fila.nombre ?? '');
      const numeroControl = fila.numeroControl
        ? normalizeControlNumber(fila.numeroControl)
        : undefined;
      const email = fila.email ? normalizeEmail(fila.email) : undefined;
      const telefono = fila.telefono
        ? normalizePhone(fila.telefono)
        : undefined;
      const base = { nombre, numeroControl, email, telefono };

      if (!nombre) {
        analisis.push({
          ...base,
          nombre: fila.nombre ?? '',
          estado: 'ERROR',
          motivo: 'Nombre vacío',
        });
        continue;
      }
      const claveFila = numeroControl
        ? `nc:${numeroControl.toUpperCase()}`
        : email
          ? `em:${email}`
          : `no:${claveDeNombre(nombre)}`;
      if (vistos.has(claveFila)) {
        analisis.push({
          ...base,
          estado: 'ERROR',
          motivo: 'Repetido en la lista',
        });
        continue;
      }
      vistos.add(claveFila);

      const existente =
        numeroControl || email
          ? await this.prisma.usuario.findFirst({
              where: {
                OR: [
                  numeroControl
                    ? {
                        numeroControl: {
                          equals: numeroControl,
                          mode: 'insensitive' as const,
                        },
                      }
                    : undefined,
                  email
                    ? { email: { equals: email, mode: 'insensitive' as const } }
                    : undefined,
                ].filter((clausula): clausula is NonNullable<typeof clausula> =>
                  Boolean(clausula),
                ),
              },
              select: {
                id: true,
                nombre: true,
                rol: true,
                grupoId: true,
                carreraId: true,
                grupo: { select: { nombre: true } },
              },
            })
          : (miembroPorNombre.get(claveDeNombre(nombre)) ?? null);

      if (!existente) {
        analisis.push({ ...base, estado: 'NUEVO' });
        continue;
      }
      if ('rol' in existente && existente.rol !== Rol.ALUMNO) {
        analisis.push({
          ...base,
          estado: 'ERROR',
          motivo:
            'Ese número de control o correo ya pertenece a un usuario que no es alumno',
        });
        continue;
      }
      const enEsteGrupo =
        !('grupoId' in existente) || existente.grupoId === grupo.id;
      if (enEsteGrupo) {
        reconocidos.add(existente.id);
        analisis.push({
          ...base,
          estado: 'EN_GRUPO',
          alumnoId: existente.id,
          nombreActual: existente.nombre,
          nombreCambio:
            claveDeNombre(existente.nombre) !== claveDeNombre(nombre),
        });
        continue;
      }
      if (existente.grupoId) {
        analisis.push({
          ...base,
          estado: 'ERROR',
          motivo: `Ya está en el grupo ${existente.grupo?.nombre ?? existente.grupoId}`,
        });
        continue;
      }
      if (existente.carreraId !== grupo.carreraId) {
        analisis.push({
          ...base,
          estado: 'ERROR',
          motivo: 'Pertenece a otra carrera',
        });
        continue;
      }
      analisis.push({ ...base, estado: 'VINCULAR', alumnoId: existente.id });
    }

    const ausentes = miembros.filter((miembro) => !reconocidos.has(miembro.id));
    return { analisis, ausentes };
  }

  /** Lo que pasaría al importar la lista, para revisarlo antes. */
  async compararImportacion(
    grupo: { id: number; carreraId: number },
    dto: ImportarAlumnosGrupoDto,
  ) {
    const { analisis, ausentes } = await this.analizarImportacion(
      grupo,
      dto.alumnos,
    );
    const resumen = (fila: FilaAnalizada) => ({
      nombre: fila.nombre,
      numeroControl: fila.numeroControl ?? null,
    });
    return {
      nuevos: analisis.filter((f) => f.estado === 'NUEVO').map(resumen),
      vinculados: analisis.filter((f) => f.estado === 'VINCULAR').map(resumen),
      sinCambios: analisis.filter(
        (f) => f.estado === 'EN_GRUPO' && !f.nombreCambio,
      ).length,
      cambios: analisis
        .filter((f) => f.estado === 'EN_GRUPO' && f.nombreCambio)
        .map((f) => ({
          alumnoId: f.alumnoId,
          numeroControl: f.numeroControl ?? null,
          nombreActual: f.nombreActual,
          nombreLista: f.nombre,
        })),
      ausentes,
      errores: analisis
        .filter((f) => f.estado === 'ERROR')
        .map((f) => ({ nombre: f.nombre, motivo: f.motivo })),
    };
  }

  async compararImportacionMiGrupo(
    grupoId: number,
    docenteId: number,
    dto: ImportarAlumnosGrupoDto,
  ) {
    const grupo = await this.asegurarGrupoDelDocente(grupoId, docenteId);
    return this.compararImportacion(grupo, dto);
  }

  async compararImportacionGrupo(
    grupoId: number,
    dto: ImportarAlumnosGrupoDto,
  ) {
    const grupo = await this.prisma.grupo.findUnique({
      where: { id: grupoId },
      select: { id: true, carreraId: true },
    });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');
    return this.compararImportacion(grupo, dto);
  }

  private async importarAlumnosEnGrupo(
    grupo: { id: number; nombre: string; carreraId: number; semestre: number },
    dto: ImportarAlumnosGrupoDto,
  ) {
    const grupoId = grupo.id;
    const resultado = {
      creados: 0,
      vinculados: 0,
      yaEnGrupo: 0,
      nombresActualizados: 0,
      quitados: 0,
      errores: [] as { nombre: string; motivo: string }[],
    };
    const agregados: number[] = [];
    const { analisis, ausentes } = await this.analizarImportacion(
      grupo,
      dto.alumnos,
    );

    for (const fila of analisis) {
      const { nombre, numeroControl, email, telefono } = fila;
      if (fila.estado === 'ERROR') {
        resultado.errores.push({ nombre, motivo: fila.motivo ?? 'No válido' });
        continue;
      }
      try {
        if (fila.estado === 'EN_GRUPO') {
          resultado.yaEnGrupo += 1;
          if (dto.actualizarNombres && fila.nombreCambio && fila.alumnoId) {
            await this.prisma.usuario.update({
              where: { id: fila.alumnoId },
              data: { nombre },
            });
            resultado.nombresActualizados += 1;
          }
          continue;
        }
        if (fila.estado === 'VINCULAR' && fila.alumnoId) {
          await this.prisma.usuario.update({
            where: { id: fila.alumnoId },
            data: { grupoId },
          });
          agregados.push(fila.alumnoId);
          resultado.vinculados += 1;
          continue;
        }

        // Sin cuenta previa: se crea con una contraseña aleatoria, igual que
        // en la importación por materia, y el alumno la activa con su código.
        const hash = await bcrypt.hash(randomBytes(24).toString('hex'), 12);
        const creado = await this.prisma.usuario.create({
          data: {
            nombre,
            numeroControl,
            email,
            telefono,
            password: hash,
            rol: Rol.ALUMNO,
            carreraId: grupo.carreraId,
            semestre: grupo.semestre,
            grupoId,
          },
          select: { id: true },
        });
        agregados.push(creado.id);
        resultado.creados += 1;
      } catch {
        resultado.errores.push({
          nombre,
          motivo: 'No se pudo registrar (dato duplicado o inválido)',
        });
      }
    }

    await inscribirAlumnosDelGrupo(this.prisma, grupoId, {
      alumnoIds: agregados,
    });

    // Quien ya no viene en la lista sale del grupo sólo si se pidió; su
    // cuenta y su historial se conservan.
    if (dto.quitarAusentes && ausentes.length > 0) {
      const ids = ausentes.map((alumno) => alumno.id);
      await this.prisma.usuario.updateMany({
        where: { id: { in: ids }, grupoId },
        data: { grupoId: null },
      });
      await quitarInscripcionesDelGrupo(this.prisma, grupoId, ids);
      resultado.quitados = ids.length;
    }

    return resultado;
  }

  /** Quita al alumno de mi grupo sin tocar su cuenta: queda sin grupo. */
  async quitarAlumnoDeMiGrupo(
    grupoId: number,
    docenteId: number,
    alumnoId: number,
  ) {
    await this.asegurarGrupoDelDocente(grupoId, docenteId);

    const alumno = await this.prisma.usuario.findUnique({
      where: { id: alumnoId },
    });
    if (alumno && alumno.grupoId !== grupoId) {
      const quitados = await this.quitarExternosDelDocente(grupoId, docenteId, [
        alumnoId,
      ]);
      if (quitados > 0) return { ok: true };
    }
    if (!alumno || alumno.grupoId !== grupoId) {
      throw new NotFoundException('El alumno no pertenece a este grupo');
    }

    await this.prisma.usuario.update({
      where: { id: alumnoId },
      data: { grupoId: null },
    });
    await quitarInscripcionesDelGrupo(this.prisma, grupoId, [alumnoId]);
    return { ok: true };
  }

  /**
   * Al alumno externo sólo se le quitan las inscripciones en las materias del
   * docente: si otro docente también lo sumó a la suya, ahí se queda.
   * Devuelve cuántos alumnos dejaron de estar en sus materias.
   */
  private async quitarExternosDelDocente(
    grupoId: number,
    docenteId: number,
    alumnoIds: number[],
  ) {
    const materiaIds = await this.materiasDelDocenteEnGrupo(grupoId, docenteId);
    const externos = await this.alumnosExternosDelDocente(
      grupoId,
      materiaIds,
      alumnoIds,
    );
    if (externos.length === 0) return 0;
    await this.prisma.inscripcion.deleteMany({
      where: {
        grupoId,
        materiaId: { in: materiaIds },
        alumnoId: { in: externos.map((alumno) => alumno.id) },
        periodo: getCurrentAcademicPeriod(),
      },
    });
    return externos.length;
  }

  /**
   * Quita de golpe a varios alumnos del grupo. Se ignora en silencio a quien
   * ya no esté en el grupo: la lista del docente pudo cambiar entre que
   * seleccionó y confirmó, y eso no es motivo para tumbar la operación
   * completa.
   */
  async quitarAlumnosDeMiGrupo(
    grupoId: number,
    docenteId: number,
    alumnoIds: number[],
  ) {
    await this.asegurarGrupoDelDocente(grupoId, docenteId);

    const ids = [...new Set(alumnoIds)];
    if (ids.length === 0) return { quitados: 0 };

    const miembros = (
      await this.prisma.usuario.findMany({
        where: { id: { in: ids }, grupoId, rol: Rol.ALUMNO },
        select: { id: true },
      })
    ).map((alumno) => alumno.id);
    const externos = await this.quitarExternosDelDocente(
      grupoId,
      docenteId,
      ids.filter((id) => !miembros.includes(id)),
    );

    if (miembros.length > 0) {
      await this.prisma.usuario.updateMany({
        where: { id: { in: miembros } },
        data: { grupoId: null },
      });
      await quitarInscripcionesDelGrupo(this.prisma, grupoId, miembros);
    }
    return { quitados: miembros.length + externos };
  }

  /**
   * Completa o corrige los datos de un alumno de mi grupo (por ejemplo uno
   * importado sólo con el nombre). Sólo alcanza a quien ya está en el grupo,
   * igual que el resto de las acciones de este bloque.
   */
  async actualizarAlumnoDeMiGrupo(
    grupoId: number,
    docenteId: number,
    alumnoId: number,
    dto: CompletarAlumnoGrupoDto,
  ) {
    await this.asegurarGrupoDelDocente(grupoId, docenteId);

    const alumno = await this.prisma.usuario.findUnique({
      where: { id: alumnoId },
    });
    const esExterno =
      alumno?.grupoId !== grupoId &&
      (
        await this.alumnosExternosDelDocente(
          grupoId,
          await this.materiasDelDocenteEnGrupo(grupoId, docenteId),
          [alumnoId],
        )
      ).length > 0;
    if (!alumno || (alumno.grupoId !== grupoId && !esExterno)) {
      throw new NotFoundException('El alumno no pertenece a este grupo');
    }

    const nombre = dto.nombre ? normalizeName(dto.nombre) : undefined;
    const numeroControl = dto.numeroControl
      ? normalizeControlNumber(dto.numeroControl)
      : undefined;
    const email = dto.email ? normalizeEmail(dto.email) : undefined;
    const telefono = dto.telefono ? normalizePhone(dto.telefono) : undefined;

    if (numeroControl || email) {
      const conflicto = await this.prisma.usuario.findFirst({
        where: {
          id: { not: alumnoId },
          OR: [
            numeroControl
              ? {
                  numeroControl: {
                    equals: numeroControl,
                    mode: 'insensitive' as const,
                  },
                }
              : undefined,
            email
              ? { email: { equals: email, mode: 'insensitive' as const } }
              : undefined,
          ].filter((clausula): clausula is NonNullable<typeof clausula> =>
            Boolean(clausula),
          ),
        },
        select: { id: true },
      });
      if (conflicto) {
        throw new ConflictException(
          'Ese número de control o correo ya pertenece a otro usuario',
        );
      }
    }

    // Sin contraseña: el docente no la conoce ni la cambia. Si el alumno la
    // olvidó, la administración le genera un código de acceso nuevo.
    return this.prisma.usuario.update({
      where: { id: alumnoId },
      data: {
        nombre,
        numeroControl,
        email,
        telefono,
        sexo: dto.sexo,
      },
      select: {
        id: true,
        nombre: true,
        numeroControl: true,
        email: true,
        telefono: true,
        sexo: true,
      },
    });
  }

  // ─── Detalle de grupo ───────────────────────────────────────────────────────

  async obtenerGrupo(id: number) {
    const grupo = await this.prisma.grupo.findUnique({
      where: { id },
      include: INCLUDE_DETAIL,
    });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');
    return grupo;
  }

  // ─── Editar grupo ───────────────────────────────────────────────────────────

  async editarGrupo(id: number, dto: UpdateGrupoDto) {
    const grupo = await this.prisma.grupo.findUnique({
      where: { id },
      include: { carrera: true },
    });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');

    const nuevoNombre = dto.nombre
      ? normalizarNombreGrupo(dto.nombre)
      : grupo.nombre;
    const nuevaSeccion = dto.seccion ?? grupo.seccion;
    const nuevoPeriodo = dto.periodo
      ? normalizarPeriodo(dto.periodo)
      : grupo.periodo;
    const nuevaModalidad = dto.modalidad ?? grupo.modalidad;

    if (nuevoNombre !== grupo.nombre || nuevoPeriodo !== grupo.periodo) {
      const existe = await this.prisma.grupo.findFirst({
        where: { nombre: nuevoNombre, periodo: nuevoPeriodo, id: { not: id } },
      });
      if (existe) {
        throw new ConflictException(
          `Ya existe el grupo "${nuevoNombre}" en el periodo ${nuevoPeriodo}`,
        );
      }
    }

    if (
      nuevaSeccion !== grupo.seccion ||
      nuevoPeriodo !== grupo.periodo ||
      nuevaModalidad !== grupo.modalidad
    ) {
      await this.ensureSeccionLibre(
        {
          semestre: grupo.semestre,
          seccion: nuevaSeccion,
          carreraId: grupo.carreraId,
          periodo: nuevoPeriodo,
          modalidad: nuevaModalidad,
        },
        grupo.carrera.nombre,
        id,
      );
    }

    return this.prisma.grupo.update({
      where: { id },
      data: {
        ...(dto.nombre && { nombre: nuevoNombre }),
        ...(dto.seccion && { seccion: dto.seccion }),
        ...(dto.periodo && { periodo: nuevoPeriodo }),
        ...(dto.modalidad && { modalidad: dto.modalidad }),
      },
      include: INCLUDE_DETAIL,
    });
  }

  // ─── Eliminar grupo (soft delete) ──────────────────────────────────────────

  async eliminarGrupo(id: number) {
    const grupo = await this.prisma.grupo.findUnique({ where: { id } });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');
    return this.prisma.grupo.update({ where: { id }, data: { activo: false } });
  }

  // ─── Eliminar grupo (definitivo) ───────────────────────────────────────────

  /**
   * Borra el grupo y sus bloques de horario, que sólo existen para él. Los
   * alumnos quedan sin grupo y el historial académico se conserva a nivel de
   * materia: sesiones de clase, tareas, calificaciones e importaciones sólo
   * pierden la referencia al grupo.
   */
  async eliminarGrupoDefinitivo(id: number) {
    const grupo = await this.prisma.grupo.findUnique({ where: { id } });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');

    return this.prisma.$transaction(async (tx) => {
      const alumnos = await tx.usuario.updateMany({
        where: { grupoId: id },
        data: { grupoId: null },
      });
      const horarios = await tx.horarioMateria.deleteMany({
        where: { grupoId: id },
      });
      const sesiones = await tx.claseSesion.updateMany({
        where: { grupoId: id },
        data: { grupoId: null },
      });
      const tareas = await tx.tarea.updateMany({
        where: { grupoId: id },
        data: { grupoId: null },
      });
      const calificaciones = await tx.calificacionUnidad.updateMany({
        where: { grupoId: id },
        data: { grupoId: null },
      });
      const importaciones = await tx.importacionHorario.updateMany({
        where: { grupoId: id },
        data: { grupoId: null },
      });
      const eliminado = await tx.grupo.delete({ where: { id } });

      return {
        ...eliminado,
        horariosEliminados: horarios.count,
        liberados: {
          alumnos: alumnos.count,
          sesiones: sesiones.count,
          tareas: tareas.count,
          calificaciones: calificaciones.count,
          importaciones: importaciones.count,
        },
      };
    });
  }

  /**
   * Borrado definitivo en lote: reusa eliminarGrupoDefinitivo por cada id,
   * uno por uno, para que un id inválido no tumbe a los demás.
   */
  async eliminarGruposDefinitivo(ids: number[]) {
    const unicos = [...new Set(ids)];
    const errores: { id: number; motivo: string }[] = [];
    let eliminados = 0;
    for (const id of unicos) {
      try {
        await this.eliminarGrupoDefinitivo(id);
        eliminados += 1;
      } catch (error) {
        errores.push({
          id,
          motivo:
            error instanceof Error ? error.message : 'No se pudo eliminar',
        });
      }
    }
    return { eliminados, errores };
  }

  // ─── Asignar alumnos ────────────────────────────────────────────────────────

  async asignarAlumnos(grupoId: number, alumnoIds: number[]) {
    const grupo = await this.prisma.grupo.findUnique({
      where: { id: grupoId },
    });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');

    const alumnos = await this.prisma.usuario.findMany({
      where: { id: { in: alumnoIds } },
    });

    const noAlumnos = alumnos.filter((a) => a.rol !== 'ALUMNO');
    if (noAlumnos.length > 0) {
      throw new BadRequestException(
        `Los siguientes usuarios no tienen rol ALUMNO: ${noAlumnos.map((a) => a.nombre).join(', ')}`,
      );
    }

    const deOtraCarrera = alumnos.filter(
      (a) => a.carreraId !== grupo.carreraId,
    );
    if (deOtraCarrera.length > 0) {
      throw new BadRequestException(
        `Los siguientes alumnos no pertenecen a la carrera del grupo: ${deOtraCarrera.map((a) => a.nombre).join(', ')}`,
      );
    }

    const yaEnOtroGrupo = alumnos.filter(
      (a) => a.grupoId !== null && a.grupoId !== grupoId,
    );
    if (yaEnOtroGrupo.length > 0) {
      throw new ConflictException(
        `Los siguientes alumnos ya están en otro grupo: ${yaEnOtroGrupo.map((a) => a.nombre).join(', ')}`,
      );
    }

    await this.prisma.usuario.updateMany({
      where: { id: { in: alumnoIds } },
      data: { grupoId },
    });
    await inscribirAlumnosDelGrupo(this.prisma, grupoId, { alumnoIds });

    return this.obtenerGrupo(grupoId);
  }

  // ─── Quitar alumno ──────────────────────────────────────────────────────────

  async quitarAlumno(grupoId: number, alumnoId: number) {
    const grupo = await this.prisma.grupo.findUnique({
      where: { id: grupoId },
    });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');

    const alumno = await this.prisma.usuario.findUnique({
      where: { id: alumnoId },
    });
    if (!alumno || alumno.grupoId !== grupoId) {
      throw new NotFoundException('El alumno no pertenece a este grupo');
    }

    await this.prisma.usuario.update({
      where: { id: alumnoId },
      data: { grupoId: null },
    });
    await quitarInscripcionesDelGrupo(this.prisma, grupoId, [alumnoId]);
    return this.obtenerGrupo(grupoId);
  }

  // ─── Listar alumnos del grupo ───────────────────────────────────────────────

  async getAlumnos(grupoId: number) {
    const grupo = await this.prisma.grupo.findUnique({
      where: { id: grupoId },
      include: {
        alumnos: {
          select: {
            id: true,
            nombre: true,
            numeroControl: true,
            email: true,
            sexo: true,
          },
          where: { activo: true },
        },
      },
    });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');
    return grupo.alumnos;
  }

  // ─── Agregar materias ───────────────────────────────────────────────────────

  async agregarMaterias(grupoId: number, materiaIds: number[]) {
    const grupo = await this.prisma.grupo.findUnique({
      where: { id: grupoId },
      include: { materias: true },
    });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');

    const materias = await this.prisma.materia.findMany({
      where: { id: { in: materiaIds } },
    });
    if (materias.length !== materiaIds.length) {
      throw new BadRequestException('Una o más materias no fueron encontradas');
    }

    // El grupo cursa un semestre concreto. Sólo se revisan las materias que
    // llegan en esta petición: las ya asignadas se conservan como estén.
    const deOtroSemestre = materias.filter(
      (materia) =>
        materia.semestre != null && materia.semestre !== grupo.semestre,
    );
    if (deOtroSemestre.length) {
      throw new BadRequestException(
        `El grupo ${grupo.nombre} es de ${grupo.semestre}° semestre y estas materias no lo son: ${deOtroSemestre
          .map((materia) => `${materia.nombre} (${materia.semestre}°)`)
          .join(', ')}.`,
      );
    }

    // Validar conflictos de horario con las materias ya asignadas al grupo
    for (const nueva of materias) {
      for (const existente of grupo.materias) {
        if (
          nueva.id !== existente.id &&
          hayConflictoHorario(nueva, existente)
        ) {
          throw new ConflictException(
            `Conflicto de horario: "${nueva.nombre}" (${nueva.dias} ${nueva.horaInicio}-${nueva.horaFin}) ` +
              `choca con "${existente.nombre}" (${existente.dias} ${existente.horaInicio}-${existente.horaFin})`,
          );
        }
      }
    }

    const actualizado = await this.prisma.grupo.update({
      where: { id: grupoId },
      data: { materias: { connect: materiaIds.map((id) => ({ id })) } },
      include: INCLUDE_DETAIL,
    });
    await inscribirAlumnosDelGrupo(this.prisma, grupoId, { materiaIds });
    return actualizado;
  }

  // ─── Quitar materia ─────────────────────────────────────────────────────────

  async quitarMateria(grupoId: number, materiaId: number) {
    const grupo = await this.prisma.grupo.findUnique({
      where: { id: grupoId },
      include: { materias: { where: { id: materiaId }, select: { id: true } } },
    });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');
    if (grupo.materias.length === 0) {
      throw new NotFoundException('La materia no pertenece a este grupo');
    }

    return this.prisma.grupo.update({
      where: { id: grupoId },
      data: { materias: { disconnect: { id: materiaId } } },
      include: INCLUDE_DETAIL,
    });
  }

  // ─── Listar materias del grupo ──────────────────────────────────────────────

  async getMaterias(grupoId: number) {
    const grupo = await this.prisma.grupo.findUnique({
      where: { id: grupoId },
      include: {
        materias: {
          select: {
            id: true,
            nombre: true,
            clave: true,
            dias: true,
            horaInicio: true,
            horaFin: true,
            semestre: true,
            docente: { select: { id: true, nombre: true } },
            aula: { select: { id: true, nombre: true } },
          },
        },
      },
    });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');
    return grupo.materias;
  }

  // ─── Horario del grupo ──────────────────────────────────────────────────────

  async obtenerHorario(grupoId: number) {
    const grupo = await this.prisma.grupo.findUnique({
      where: { id: grupoId },
      include: {
        carrera: { select: { id: true, nombre: true } },
        materias: {
          include: {
            docente: { select: { id: true, nombre: true } },
            aula: { select: { id: true, nombre: true } },
          },
          orderBy: { horaInicio: 'asc' },
        },
      },
    });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');
    return grupo;
  }

  // ─── Estado de la retícula para un grupo ───────────────────────────────────
  // Devuelve las materias de la retícula del semestre/carrera del grupo,
  // cada una con estado: ASIGNADA | DISPONIBLE | FALTANTE

  async asignarAula(
    grupoId: number,
    aulaId: number | null,
    horarioId?: number,
  ) {
    const grupo = await this.prisma.grupo.findUnique({
      where: { id: grupoId },
    });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');

    return this.horarios.asignarAulaGrupo(grupoId, aulaId, horarioId);
  }

  async getReticulaStatus(grupoId: number) {
    const grupo = await this.prisma.grupo.findUnique({
      where: { id: grupoId },
      include: { materias: { select: { id: true, clave: true } } },
    });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');

    const reticulaMaterias = await this.prisma.reticulaMateria.findMany({
      where: {
        semestre: grupo.semestre,
        carreraId: grupo.carreraId,
        activo: true,
      },
      orderBy: { nombre: 'asc' },
    });

    const clavesEnGrupo = new Set(grupo.materias.map((m) => m.clave));
    const idsEnGrupo = new Set(grupo.materias.map((m) => m.id));

    const result = await Promise.all(
      reticulaMaterias.map(async (rm) => {
        const materia = await this.prisma.materia.findFirst({
          where: { clave: rm.clave, carreraId: grupo.carreraId },
          select: {
            id: true,
            nombre: true,
            clave: true,
            horaInicio: true,
            horaFin: true,
            dias: true,
            docenteId: true,
          },
        });
        let estado: 'ASIGNADA' | 'DISPONIBLE' | 'FALTANTE' = 'FALTANTE';
        if (materia) {
          estado = idsEnGrupo.has(materia.id) ? 'ASIGNADA' : 'DISPONIBLE';
        }
        return {
          reticulaId: rm.id,
          clave: rm.clave,
          nombre: rm.nombre,
          semestre: rm.semestre,
          horasTeoria: rm.horasTeoria,
          horasPractica: rm.horasPractica,
          creditos: rm.creditos,
          estado,
          materiaId: materia?.id ?? null,
        };
      }),
    );

    return result;
  }

  // ─── Validar conflicto de grupo (usado por módulo de horarios) ──────────────

  async validarConflictoGrupo(materiaId: number): Promise<void> {
    const materia = await this.prisma.materia.findUnique({
      where: { id: materiaId },
      include: {
        grupos: {
          include: {
            materias: { where: { id: { not: materiaId } } },
          },
        },
      },
    });
    if (!materia) return;

    for (const grupo of materia.grupos) {
      for (const otraMateria of grupo.materias) {
        if (hayConflictoHorario(materia, otraMateria)) {
          throw new ConflictException(
            `Conflicto de grupo: el grupo "${grupo.nombre}" ya tiene "${otraMateria.nombre}" ` +
              `(${otraMateria.dias} ${otraMateria.horaInicio}-${otraMateria.horaFin})`,
          );
        }
      }
    }
  }
}
