import { fechaHora, NIVEL } from './concentrado-cierre';
import {
  crearPdfInstitucional,
  firmas,
  observaciones,
  tabla,
  tablaDatos,
  tituloSeccion,
} from './formato-institucional';

type ResultadoMateria = {
  estado: string;
  final: number | null;
  nivel: string | null;
} | null;

export type DatosKardex = {
  alumno: {
    nombre: string;
    numeroControl: string | null;
    semestre: number | null;
    carrera: string | null;
  };
  periodos: Array<{
    etiqueta: string;
    semestre: number | null;
    materias: Array<{
      materia: { nombre: string; clave: string };
      grupo: { nombre: string } | null;
      docente: string | null;
      resultado: ResultadoMateria;
      asistencia: { clases: number; faltas: number };
    }>;
  }>;
  jefeCarrera?: string | null;
  resumen: {
    cursadas: number;
    acreditadas: number;
    noAcreditadas: number;
    promedio: number | null;
  };
};

const ROJO = '#B00020';

function resultado(r: ResultadoMateria) {
  if (!r) return 'Sin acta de cierre';
  if (r.estado === 'ACREDITADO')
    return r.nivel ? `Acreditada · ${NIVEL[r.nivel]}` : 'Acreditada';
  if (r.estado === 'NO_ACREDITADO')
    return { texto: 'No acreditada', color: ROJO, negrita: true };
  return 'Pendiente de segunda oportunidad';
}

/** Historial académico en el formato institucional: datos del alumno, resumen y una tabla por periodo. */
export function pdfKardex(k: DatosKardex): Promise<Buffer> {
  const { doc, terminar } = crearPdfInstitucional({
    titulo: 'HISTORIAL ACADÉMICO DEL ALUMNO',
    subtitulo: k.alumno.carrera ?? undefined,
  });
  tablaDatos(doc, [
    ['Alumno', k.alumno.nombre],
    ['Número de control', k.alumno.numeroControl ?? '—'],
    ['Carrera', k.alumno.carrera ?? '—'],
    ['Semestre actual', k.alumno.semestre ? `${k.alumno.semestre}.º` : '—'],
    ['Fecha de emisión', fechaHora(new Date())],
  ]);

  tituloSeccion(doc, 'Resumen');
  tabla(doc, {
    columnas: ['Promedio', 'Acreditadas', 'No acreditadas', 'Cursadas'],
    anchos: [1, 1, 1, 1],
    alinear: ['center', 'center', 'center', 'center'],
    filas: [
      [
        k.resumen.promedio ?? '—',
        k.resumen.acreditadas,
        k.resumen.noAcreditadas,
        k.resumen.cursadas,
      ],
    ],
  });

  for (const periodo of k.periodos) {
    tituloSeccion(
      doc,
      periodo.semestre
        ? `${periodo.semestre}.º semestre · ${periodo.etiqueta}`
        : periodo.etiqueta,
    );
    tabla(doc, {
      columnas: [
        'Clave',
        'Materia',
        'Grupo',
        'Docente',
        'Calificación',
        'Faltas',
        'Resultado',
      ],
      anchos: [54, 118, 40, 100, 68, 38, 116],
      alinear: ['left', 'left', 'center', 'left', 'center', 'center', 'left'],
      filas: periodo.materias.map((m) => [
        m.materia.clave,
        m.materia.nombre,
        m.grupo?.nombre ?? '—',
        m.docente ?? '—',
        m.resultado?.final ?? '—',
        m.asistencia.clases ? m.asistencia.faltas : '—',
        resultado(m.resultado),
      ]),
    });
  }
  if (!k.periodos.length)
    tabla(doc, {
      anchos: [1],
      filas: [],
      vacio: 'Sin materias en periodos cerrados.',
    });

  firmas(doc, [
    { cargo: 'Alumno', nombre: k.alumno.nombre },
    { cargo: 'Jefe de carrera', nombre: k.jefeCarrera },
  ]);

  observaciones(doc, [
    'El promedio sólo considera las materias acreditadas.',
    'Documento informativo generado por SICAT con las actas de cierre de cada curso; no sustituye al kárdex oficial de Servicios Escolares.',
  ]);
  return terminar();
}
