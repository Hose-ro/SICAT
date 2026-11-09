import { Button } from '@/components/ui/button'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  FileSpreadsheet,
  FileText,
  LayoutGrid,
  List,
  RefreshCcw,
  RotateCcw,
  Save,
  Search,
  X,
} from 'lucide-react'
import api from '../api/axios'
import SexoBadge from '../components/SexoBadge'
import useUnsavedChangesGuard from '@/hooks/useUnsavedChangesGuard'
import useAnimarCambio from '@/hooks/useAnimarCambio'
import { useIsMobile } from '@/hooks/use-mobile'
import { confirmAction, notify } from '@/lib/feedback'
import { useAuthStore } from '../store/authStore'
import { useCalificacionStore } from '../store/calificacionStore'
import { desglosePorCategoria } from '../lib/calificaciones'
import CriteriosGuiados from '@/components/calificaciones/CriteriosGuiados'
import DesempenoChip from '@/components/calificaciones/DesempenoChip'
import FiltroDesempeno from '@/components/calificaciones/FiltroDesempeno'
import { DESEMPENO, infoDesempeno, normalizarDesempeno } from '@/lib/desempeno'
import { Chip } from '@/components/Chip'
import { cn } from '@/lib/utils'
import { moverFoco } from '@/lib/capturaTeclado'
import { Segmentado } from '@/pages/docente/components/tareas/Controles'
import { TONO, resultadoCurso } from '@/lib/estadosAlumno'

// Mínima aprobatoria, la misma que usa el servidor.
const CALIFICACION_APROBATORIA = 70

// El semáforo lo calcula el servidor; un reporte sin `desempeno` (servidor
// anterior) se traduce de `estado`.
const DESEMPENO_DE_ESTADO = { APROBADO: 'APROBADO', REQUIERE_ATENCION: 'REPROBADO', PENDIENTE: 'SIN_CALIFICAR' }
const desempenoDe = (row) =>
  normalizarDesempeno(row?.desempeno, getCalificacionFinal(row ?? {})) ?? DESEMPENO_DE_ESTADO[row?.estado] ?? 'SIN_CALIFICAR'

function resumenDesempeno(rows) {
  const cuenta = (estado) => rows.filter((row) => desempenoDe(row) === estado).length
  return {
    total: rows.length,
    aprobados: cuenta('APROBADO'),
    reprobados: cuenta('REPROBADO'),
    sinCalificar: cuenta('SIN_CALIFICAR'),
  }
}

function formatGrade(value) {
  return typeof value === 'number' ? value : '-'
}

function getCalificacionFinal(row) {
  return row.calificacionFinal ?? row.calificacionSugerida
}

function getRowKey(row) {
  return `${row.materia?.id}-${row.unidad?.id ?? row.unidad?.orden}-${row.alumno?.id}`
}

// Valores guardados en el servidor, con la misma forma que un borrador.
function getServerDraft(row) {
  return {
    calificacionManual: row.calificacionManual == null ? '' : String(row.calificacionManual),
    puntosExtra: row.puntosExtra == null ? '' : String(row.puntosExtra),
    observacion: row.observacionManual ?? '',
  }
}

function isSameDraft(a, b) {
  return a.calificacionManual === b.calificacionManual && a.puntosExtra === b.puntosExtra && a.observacion === b.observacion
}

// Mismo rango que valida el servidor; vacío significa "usar la calculada".
function validarCalificacion(value) {
  const text = String(value ?? '').trim()
  if (text === '') return null
  const number = Number(text)
  if (!Number.isFinite(number) || number < 1 || number > 100) return 'Debe estar entre 1 y 100'
  return null
}

// Puntos que se suman a la calificación sin tocar los criterios; vacío es 0.
function validarPuntosExtra(value) {
  const text = String(value ?? '').trim()
  if (text === '') return null
  const number = Number(text)
  if (!Number.isFinite(number) || number < 0 || number > 100) return 'Debe estar entre 0 y 100'
  return null
}

function borradorInvalido(draft) {
  return Boolean(validarCalificacion(draft.calificacionManual) || validarPuntosExtra(draft.puntosExtra))
}

function plural(count, singular, pluralForm) {
  return `${count} ${count === 1 ? singular : pluralForm}`
}

function normalizar(text) {
  return String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('es')
}

const byNombre = (a, b) =>
  (a.alumno?.nombre ?? '').localeCompare(b.alumno?.nombre ?? '', 'es') ||
  (a.unidad?.orden ?? 0) - (b.unidad?.orden ?? 0)

// Se ordena con los valores guardados para que las filas no salten mientras
// el docente escribe.
const ORDENES = {
  nombre: { label: 'Nombre', compare: byNombre },
  control: {
    label: 'No. control',
    compare: (a, b) =>
      (a.alumno?.numeroControl ?? '').localeCompare(b.alumno?.numeroControl ?? '', 'es', { numeric: true }) || byNombre(a, b),
  },
  menor: {
    label: 'Calificación: menor primero',
    compare: (a, b) => (getCalificacionFinal(a) ?? Infinity) - (getCalificacionFinal(b) ?? Infinity) || byNombre(a, b),
  },
  mayor: {
    label: 'Calificación: mayor primero',
    compare: (a, b) => (getCalificacionFinal(b) ?? -Infinity) - (getCalificacionFinal(a) ?? -Infinity) || byNombre(a, b),
  },
}

// Igual que el nombre que arma el servidor, que el navegador no deja leer
// porque la API no expone Content-Disposition.
function nombreExportacion(reporte, materiaId) {
  return [
    'calificaciones',
    reporte?.materia?.clave ?? `materia-${materiaId}`,
    reporte?.unidadSeleccionada?.orden ? `unidad-${reporte.unidadSeleccionada.orden}` : 'unidades',
    reporte?.grupoSeleccionado?.nombre,
  ]
    .filter(Boolean)
    .map(normalizar)
    .join('-')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function StatusBadge({ row }) {
  return <DesempenoChip estado={desempenoDe(row)} />
}

/**
 * Semáforo con lo que hay en pantalla. Sin cambios es el del servidor; con un
 * borrador se recalcula igual que en common/desempeno.util.ts.
 */
function desempenoConBorrador(row, final, dirty) {
  if (!dirty) return desempenoDe(row)
  if (final == null) return 'SIN_CALIFICAR'
  return final >= CALIFICACION_APROBATORIA ? 'APROBADO' : 'REPROBADO'
}

/** Calificación final (con extra) en el color de su estado; el texto dice cuál. */
function CalificacionFinal({ row, drafts }) {
  const draft = drafts[getRowKey(row)] ?? getServerDraft(row)
  const final = valorEfectivo(row, draft)
  const info = infoDesempeno(desempenoConBorrador(row, final, Boolean(drafts[getRowKey(row)])))
  return (
    <Chip tone={info.tono} className="h-auto gap-1.5 py-1 pl-2.5 pr-3">
      <span aria-hidden="true" className={cn('size-2 rounded-full', info.punto)} />
      <span className="text-base font-semibold tabular-nums">{final ?? '–'}</span>
      <span>{info.label}</span>
    </Chip>
  )
}

const ESTADO_UNIDAD = {
  ACTIVA: { label: 'Abierta', tone: 'success' },
  FINALIZADA: { label: 'Cerrada', tone: 'muted' },
  PENDIENTE: { label: 'Sin abrir', tone: 'muted' },
}
const textoGrupo = (grupo) => (grupo ? `Grupo ${grupo.nombre}` : 'Todos los grupos')
const textoUnidad = (unidad) => unidad?.nombre ?? 'Todas las unidades'

// Qué se está capturando, siempre a la vista: los selectores quedan arriba y
// la tabla es larga. En el teléfono cabe en una línea con etiquetas cortas.
function ContextoCaptura({ materia, grupo, unidad, listo }) {
  const estado = ESTADO_UNIDAD[unidad?.status]
  // La barra queda fija arriba mientras la tabla cambia: aquí se nota la unidad nueva.
  const unidadRef = useRef(null)
  useAnimarCambio(unidadRef, unidad ? unidadKey(unidad) : 'todas', { listo })
  return (
    <section
      aria-label="Contexto de captura"
      aria-live="polite"
      className="sticky top-[var(--alto-topbar,0px)] z-20 flex items-center gap-x-3 gap-y-2 rounded-[var(--radius-card)] border border-l-4 border-border border-l-primary bg-[color-mix(in_oklab,var(--primary)_7%,var(--card))] px-3 py-2 md:flex-wrap md:justify-between md:gap-x-4 md:px-5 md:py-4"
    >
      <h2 className="min-w-0 flex-1 truncate text-sm font-semibold leading-snug text-foreground md:text-xl">
        {materia.nombre}
        {materia.clave && <span className="font-normal text-muted-foreground max-md:hidden"> · {materia.clave}</span>}
      </h2>
      {/* Grupo y unidad en texto gris, un paso por debajo de la clave. */}
      <p className="flex shrink-0 items-baseline gap-x-1.5 text-xs leading-snug text-muted-foreground md:gap-x-2.5 md:text-base">
        <span className="font-medium">
          {grupo ? (
            <><span className="max-md:sr-only">Grupo </span>{grupo.nombre}</>
          ) : (
            <>Todos<span className="max-md:sr-only"> los grupos</span></>
          )}
        </span>
        <span aria-hidden="true">·</span>
        <span ref={unidadRef} className="font-medium">
          {unidad ? (
            unidad.orden ? (
              <><span aria-hidden="true" className="md:hidden">U{unidad.orden}</span><span className="max-md:sr-only">{unidad.nombre}</span></>
            ) : unidad.nombre
          ) : (
            <>Todas<span className="max-md:sr-only"> las unidades</span></>
          )}
        </span>
        {estado && (
          <span>
            <span aria-hidden="true">· </span>{estado.label}
          </span>
        )}
      </p>
    </section>
  )
}

const FIELD_LABEL = 'text-sm font-medium text-foreground'
const FIELD_INPUT = 'h-10 rounded-[10px] border border-input bg-background px-3 text-base text-foreground outline-none transition-[border-color,box-shadow] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm'

function SelectField({ label, value, onChange, children, disabled = false }) {
  return (
    <label className="flex min-w-[12rem] flex-col gap-1">
      <span className={FIELD_LABEL}>{label}</span>
      <select value={value} onChange={onChange} disabled={disabled} className={FIELD_INPUT}>
        {children}
      </select>
    </label>
  )
}

function EmptyState({ children }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-dashed border-border px-6 py-14 text-center text-sm text-muted-foreground">
      {children}
    </div>
  )
}

// Enter baja al siguiente alumno de la misma columna y Shift+Enter sube, como
// en una hoja de cálculo. Funciona igual en la tabla, la matriz y las tarjetas.
function unidadKey(unidad) {
  return unidad?.id ?? `orden-${unidad?.orden}`
}

// Nombre accesible de la celda; con varias unidades a la vista, el nombre del
// alumno solo no basta para distinguir los campos.
function etiquetaCelda(row, conUnidad) {
  const nombre = row.alumno?.nombre ?? 'alumno'
  return conUnidad && row.unidad?.nombre ? `${nombre} en ${row.unidad.nombre}` : nombre
}

// Lo que valdría la celda si se guardara ahora: la captura válida o, si está
// vacía, la calculada.
function valorEfectivo(row, draft) {
  const manual = draft.calificacionManual.trim()
  const base = manual === '' ? row.calificacionCalculada ?? null : validarCalificacion(manual) ? null : Number(manual)
  const extra = draft.puntosExtra.trim()
  if (base == null || extra === '' || validarPuntosExtra(extra)) return base
  return Math.min(100, Math.round((base + Number(extra)) * 10) / 10)
}

function promedio(values) {
  const numbers = values.filter((value) => typeof value === 'number')
  return numbers.length ? Number((numbers.reduce((sum, value) => sum + value, 0) / numbers.length).toFixed(1)) : null
}

function agruparPorAlumno(rows) {
  const alumnos = new Map()
  for (const row of rows) {
    const id = row.alumno?.id
    if (!alumnos.has(id)) alumnos.set(id, { alumno: row.alumno, grupo: row.grupo, celdas: {} })
    alumnos.get(id).celdas[unidadKey(row.unidad)] = row
  }
  // `calificacionFinal` con el promedio guardado permite reutilizar ORDENES.
  return [...alumnos.values()].map((item) => ({
    ...item,
    calificacionFinal: promedio(Object.values(item.celdas).map(getCalificacionFinal)),
  }))
}

function CalificacionInput({ row, drafts, conUnidad, columna, compact = false, onDraftChange }) {
  const rowKey = getRowKey(row)
  const etiqueta = etiquetaCelda(row, conUnidad)
  const dirty = Boolean(drafts[rowKey])
  const draft = drafts[rowKey] ?? getServerDraft(row)
  const manual = draft.calificacionManual.trim() !== ''
  const invalid = validarCalificacion(draft.calificacionManual)
  const calculada = row.calificacionCalculada
  const hintId = `calificacion-${rowKey}`

  return (
    <div>
      <div className="flex items-center gap-1">
        <input
          data-captura="calificacion"
          data-columna={columna}
          aria-label={`Calificación de ${etiqueta}`}
          aria-describedby={hintId}
          aria-invalid={Boolean(invalid)}
          title={calculada == null ? undefined : `Calculada: ${calculada}`}
          type="number"
          inputMode="numeric"
          min="1"
          max="100"
          value={draft.calificacionManual}
          placeholder={calculada == null ? '-' : String(calculada)}
          disabled={!row.unidad?.id}
          onChange={(event) => onDraftChange(row, 'calificacionManual', event.target.value)}
          onKeyDown={moverFoco}
          className={`${compact ? 'w-20' : 'w-24'} rounded-2xl border border-border bg-card px-3 py-2 text-base font-semibold text-foreground outline-none transition placeholder:font-normal placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 aria-invalid:border-destructive disabled:cursor-not-allowed disabled:bg-background ${dirty ? 'border-warning' : ''}`}
        />
        {compact && manual && (
          <Button
            variant="ghost"
            size="icon-sm"
            type="button"
            onClick={() => onDraftChange(row, 'calificacionManual', '')}
            aria-label={`Usar la calificación calculada para ${etiqueta}`}
            title="Usar la calculada"
          >
            <RotateCcw aria-hidden="true" />
          </Button>
        )}
      </div>
      <div id={hintId} className="mt-1 flex flex-wrap items-center gap-x-1 text-xs">
        {invalid ? (
          <span className="font-medium text-destructive-foreground">{compact ? '1 a 100' : invalid}</span>
        ) : manual ? (
          <>
            <span className="font-medium text-foreground">Manual</span>
            {!compact && <span className="text-muted-foreground">· calculada {formatGrade(calculada)}</span>}
          </>
        ) : (
          <span className="text-muted-foreground">{calculada == null ? 'Sin datos' : 'Calculada'}</span>
        )}
        {dirty && <span className="font-medium text-warning-foreground">· Sin guardar</span>}
      </div>
      {!compact && manual && (
        <Button
          variant="ghost"
          size="sm"
          type="button"
          onClick={() => onDraftChange(row, 'calificacionManual', '')}
          aria-label={`Usar la calificación calculada para ${etiqueta}`}
          className="mt-1 -ml-2 text-xs"
        >
          <RotateCcw aria-hidden="true" />
          Usar calculada
        </Button>
      )}
    </div>
  )
}

function PuntosExtraInput({ row, drafts, conUnidad, onDraftChange }) {
  const rowKey = getRowKey(row)
  const draft = drafts[rowKey] ?? getServerDraft(row)
  const invalid = validarPuntosExtra(draft.puntosExtra)
  const conPuntos = draft.puntosExtra.trim() !== '' && Number(draft.puntosExtra) > 0
  const hintId = `extra-${rowKey}`

  return (
    <div>
      <input
        data-captura="calificacion"
        data-columna="extra"
        aria-label={`Puntos extra de ${etiquetaCelda(row, conUnidad)}`}
        aria-describedby={hintId}
        aria-invalid={Boolean(invalid)}
        type="number"
        inputMode="decimal"
        min="0"
        max="100"
        step="0.5"
        value={draft.puntosExtra}
        placeholder="+0"
        disabled={!row.unidad?.id}
        onChange={(event) => onDraftChange(row, 'puntosExtra', event.target.value)}
        onKeyDown={moverFoco}
        className="w-20 rounded-2xl border border-border bg-card px-3 py-2 text-base font-semibold text-foreground outline-none transition placeholder:font-normal placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 aria-invalid:border-destructive disabled:cursor-not-allowed disabled:bg-background"
      />
      <div id={hintId} className="mt-1 text-xs">
        {invalid ? (
          <span className="font-medium text-destructive-foreground">{invalid}</span>
        ) : conPuntos ? (
          <span className="text-muted-foreground">Se suma a la final</span>
        ) : (
          <span className="text-muted-foreground">Sin extra</span>
        )}
      </div>
    </div>
  )
}

function ObservacionInput({ row, drafts, conUnidad, onDraftChange }) {
  const draft = drafts[getRowKey(row)] ?? getServerDraft(row)
  return (
    <input
      aria-label={`Observación de ${etiquetaCelda(row, conUnidad)}`}
      type="text"
      value={draft.observacion}
      disabled={!row.unidad?.id}
      onChange={(event) => onDraftChange(row, 'observacion', event.target.value)}
      className="w-full rounded-2xl border border-border bg-card px-3 py-2 text-sm text-foreground outline-none transition focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:bg-background"
      placeholder="Observación opcional"
      maxLength={180}
    />
  )
}

function resumenAvance(row) {
  const tareas = `Tareas ${row.tareas?.calificadas ?? 0}/${row.tareas?.total ?? 0}`
  const promedioTareas = typeof row.promedioTareas === 'number' ? ` (prom. ${row.promedioTareas})` : ''
  const desglose = desglosePorCategoria(row)
  const participacion = row.participacion ? ` · Participación ${row.participacion} ${row.participacion === 1 ? 'pt' : 'pts'}` : ''
  return `${tareas}${promedioTareas}${desglose ? ` [${desglose}]` : ''} · Asistencia ${row.asistencia?.porcentaje ?? 0}%${participacion}`
}

function PromedioBadge({ value }) {
  if (value == null) return <span className="text-muted-foreground">-</span>
  return (
    <span className={`text-base font-semibold ${value >= CALIFICACION_APROBATORIA ? 'text-success-foreground' : 'text-warning-foreground'}`}>
      {value}
    </span>
  )
}

function CapturaTable({ rows, drafts, showGrupo, showUnidad, onDraftChange }) {
  return (
    <div className="overflow-hidden rounded-[1.75rem] border border-border bg-card">
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabla de calificaciones">
        <table className="min-w-full divide-y divide-border text-sm">
          <thead className="bg-background text-left text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            <tr>
              <th className="px-4 py-3">No. control</th>
              <th className="px-4 py-3">Alumno</th>
              {showGrupo && <th className="px-4 py-3">Grupo</th>}
              {showUnidad && <th className="px-4 py-3">Unidad</th>}
              <th className="px-4 py-3">Calificación</th>
              <th className="px-4 py-3" title="Se suman a la calificación sin cambiar los criterios">Extra</th>
              <th className="px-4 py-3">Calificación final</th>
              <th className="px-4 py-3">Observación</th>
              <th className="px-4 py-3">Tareas</th>
              <th className="px-4 py-3">Asistencia</th>
            </tr>
          </thead>
          <tbody data-captura-grupo className="divide-y divide-border text-foreground">
            {rows.map((row) => {
              const rowKey = getRowKey(row)
              return (
                <tr key={rowKey} className={drafts[rowKey] ? 'bg-warning/5' : undefined}>
                  <td className="whitespace-nowrap px-4 py-3 align-top text-muted-foreground">{row.alumno?.numeroControl || '-'}</td>
                  <td className="min-w-[14rem] px-4 py-3 align-top font-medium text-foreground">
                    <span className="flex items-center gap-2">
                      <SexoBadge sexo={row.alumno?.sexo} />
                      {row.alumno?.nombre}
                    </span>
                  </td>
                  {showGrupo && <td className="whitespace-nowrap px-4 py-3 align-top">{row.grupo?.nombre || '-'}</td>}
                  {showUnidad && <td className="whitespace-nowrap px-4 py-3 align-top">{row.unidad?.nombre || '-'}</td>}
                  <td className="min-w-[11rem] px-4 py-3 align-top">
                    <CalificacionInput row={row} drafts={drafts} conUnidad={showUnidad} columna="lista" onDraftChange={onDraftChange} />
                  </td>
                  <td className="min-w-[7rem] px-4 py-3 align-top">
                    <PuntosExtraInput row={row} drafts={drafts} conUnidad={showUnidad} onDraftChange={onDraftChange} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 align-top">
                    <CalificacionFinal row={row} drafts={drafts} />
                  </td>
                  <td className="min-w-[12rem] px-4 py-3 align-top">
                    <ObservacionInput row={row} drafts={drafts} conUnidad={showUnidad} onDraftChange={onDraftChange} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 align-top text-muted-foreground">
                    {row.tareas?.calificadas ?? 0}/{row.tareas?.total ?? 0} calificadas
                    {typeof row.promedioTareas === 'number' && <p className="text-xs">Promedio {row.promedioTareas}</p>}
                    {desglosePorCategoria(row) && <p className="text-xs">{desglosePorCategoria(row)}</p>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 align-top text-muted-foreground">
                    {row.asistencia?.porcentaje ?? 0}%
                    {row.participacion > 0 && <p className="text-xs">Participación {row.participacion} {row.participacion === 1 ? 'pt' : 'pts'}</p>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// En teléfono una tabla de 9 columnas obliga a desplazarse de lado; cada
// alumno pasa a ser una tarjeta con lo necesario para capturar.
function CapturaCards({ rows, drafts, showGrupo, showUnidad, onDraftChange }) {
  return (
    <ul data-captura-grupo className="space-y-3" aria-label="Lista de calificaciones">
      {rows.map((row) => {
        const rowKey = getRowKey(row)
        const detalle = [row.alumno?.numeroControl, showUnidad && row.unidad?.nombre, showGrupo && row.grupo?.nombre].filter(Boolean).join(' · ')
        return (
          <li key={rowKey} className={`rounded-3xl border p-4 ${drafts[rowKey] ? 'border-warning/40 bg-warning/5' : 'border-border bg-card'}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-medium text-foreground">
                  <SexoBadge sexo={row.alumno?.sexo} />
                  {row.alumno?.nombre}
                </p>
                {detalle && <p className="text-xs text-muted-foreground">{detalle}</p>}
              </div>
            </div>
            <div className="mt-3 flex flex-col gap-3">
              <div className="flex flex-wrap items-start gap-4">
                <CalificacionInput row={row} drafts={drafts} conUnidad={showUnidad} columna="lista" onDraftChange={onDraftChange} />
                <PuntosExtraInput row={row} drafts={drafts} conUnidad={showUnidad} onDraftChange={onDraftChange} />
                <div>
                  <p className="mb-1 text-xs text-muted-foreground">Final</p>
                  <CalificacionFinal row={row} drafts={drafts} />
                </div>
              </div>
              <ObservacionInput row={row} drafts={drafts} conUnidad={showUnidad} onDraftChange={onDraftChange} />
            </div>
            <p className="mt-3 text-xs text-muted-foreground">{resumenAvance(row)}</p>
          </li>
        )
      })}
    </ul>
  )
}

// Filas = alumnos, columnas = unidades. Sólo captura calificaciones; las
// observaciones se escriben en la vista de lista.
function MatrizTable({ alumnos, unidades, drafts, showGrupo, onDraftChange }) {
  return (
    <div className="overflow-hidden rounded-[1.75rem] border border-border bg-card">
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Matriz de calificaciones">
        <table className="min-w-full divide-y divide-border text-sm">
          <thead className="bg-background text-left text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            <tr>
              <th className="sticky left-0 z-[1] bg-background px-4 py-3">Alumno</th>
              {showGrupo && <th className="px-4 py-3">Grupo</th>}
              {unidades.map((unidad) => <th key={unidadKey(unidad)} className="px-3 py-3">{unidad.nombre}</th>)}
              <th className="px-4 py-3">Promedio</th>
            </tr>
          </thead>
          <tbody data-captura-grupo className="divide-y divide-border text-foreground">
            {alumnos.map((item) => {
              const celdas = unidades.map((unidad) => item.celdas[unidadKey(unidad)])
              return (
                <tr key={item.alumno?.id}>
                  <th scope="row" className="sticky left-0 z-[1] min-w-[12rem] bg-card px-4 py-3 text-left align-top font-medium">
                    <span className="flex items-center gap-2">
                      <SexoBadge sexo={item.alumno?.sexo} />
                      {item.alumno?.nombre}
                    </span>
                    <p className="text-xs font-normal text-muted-foreground">{item.alumno?.numeroControl}</p>
                  </th>
                  {showGrupo && <td className="whitespace-nowrap px-4 py-3 align-top">{item.grupo?.nombre || '-'}</td>}
                  {unidades.map((unidad, index) => (
                    <td key={unidadKey(unidad)} className="min-w-[8.5rem] px-3 py-3 align-top">
                      {celdas[index] ? (
                        <CalificacionInput row={celdas[index]} drafts={drafts} conUnidad columna={String(unidadKey(unidad))} compact onDraftChange={onDraftChange} />
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                  ))}
                  <td className="whitespace-nowrap px-4 py-3 align-top">
                    <PromedioBadge value={promedio(celdas.filter(Boolean).map((row) => valorEfectivo(row, drafts[getRowKey(row)] ?? getServerDraft(row))))} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function MatrizCards({ alumnos, unidades, drafts, showGrupo, onDraftChange }) {
  return (
    <ul data-captura-grupo className="space-y-3" aria-label="Matriz de calificaciones">
      {alumnos.map((item) => {
        const celdas = unidades.map((unidad) => item.celdas[unidadKey(unidad)])
        const dirty = celdas.some((row) => row && drafts[getRowKey(row)])
        const detalle = [item.alumno?.numeroControl, showGrupo && item.grupo?.nombre].filter(Boolean).join(' · ')
        return (
          <li key={item.alumno?.id} className={`rounded-3xl border p-4 ${dirty ? 'border-warning/40 bg-warning/5' : 'border-border bg-card'}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-medium text-foreground">
                  <SexoBadge sexo={item.alumno?.sexo} />
                  {item.alumno?.nombre}
                </p>
                {detalle && <p className="text-xs text-muted-foreground">{detalle}</p>}
              </div>
              <p className="text-right text-xs text-muted-foreground">
                Promedio
                <span className="block">
                  <PromedioBadge value={promedio(celdas.filter(Boolean).map((row) => valorEfectivo(row, drafts[getRowKey(row)] ?? getServerDraft(row))))} />
                </span>
              </p>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 min-[420px]:grid-cols-3">
              {unidades.map((unidad, index) => (
                <div key={unidadKey(unidad)}>
                  <p className="mb-1 text-xs font-semibold text-muted-foreground">{unidad.nombre}</p>
                  {celdas[index] ? (
                    <CalificacionInput row={celdas[index]} drafts={drafts} conUnidad columna={String(unidadKey(unidad))} compact onDraftChange={onDraftChange} />
                  ) : (
                    <span className="text-muted-foreground">-</span>
                  )}
                </div>
              ))}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function DocenteCalificaciones() {
  const {
    reporteDocente,
    loading,
    error,
    obtenerDocente,
    exportarCaptura,
    guardarLote,
  } = useCalificacionStore()
  const [materias, setMaterias] = useState([])
  // Los filtros viven en la URL para que el docente vuelva al mismo grupo y
  // unidad al regresar o recargar.
  const [searchParams, setSearchParams] = useSearchParams()
  const materiaParam = searchParams.get('materia') ?? ''
  const grupoParam = searchParams.get('grupo') ?? ''
  const unidadParam = searchParams.get('unidad') ?? ''
  const vistaParam = searchParams.get('vista') === 'matriz' ? 'matriz' : 'lista'
  // Unidad que se ve en la lista cuando el reporte trae todas: sólo filtra en
  // pantalla, así que cambiarla no recarga ni descarta lo capturado. Vacío es
  // la unidad abierta; 'todas' muestra el curso completo.
  const enUnidadParam = searchParams.get('en-unidad') ?? ''
  const isMobile = useIsMobile()
  const filters = useMemo(
    () => ({ materiaId: materiaParam, grupoId: grupoParam, unidadId: unidadParam }),
    [materiaParam, grupoParam, unidadParam],
  )
  const reportQuery = useMemo(() => ({
    materiaId: filters.materiaId,
    grupoId: filters.grupoId || undefined,
    unidadId: filters.unidadId || undefined,
  }), [filters])
  const [busqueda, setBusqueda] = useState('')
  const [orden, setOrden] = useState('nombre')
  const [estadoFiltro, setEstadoFiltro] = useState(null)
  const [downloading, setDownloading] = useState(null)
  const [drafts, setDrafts] = useState({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.get('/materias/mis-materias')
      .then((response) => setMaterias(response.data || []))
      .catch(() => setMaterias([]))
  }, [])

  // Con una sola materia no tiene sentido obligar a elegirla.
  useEffect(() => {
    if (!filters.materiaId && materias.length === 1) {
      setSearchParams({ materia: String(materias[0].id) }, { replace: true })
    }
  }, [materias, filters.materiaId, setSearchParams])

  useEffect(() => {
    if (!reportQuery.materiaId) return
    obtenerDocente(reportQuery).catch(() => {})
  }, [reportQuery, obtenerDocente])

  const selectedMateria = useMemo(
    () => materias.find((materia) => materia.id === Number(filters.materiaId)),
    [materias, filters.materiaId],
  )
  const selectedGrupo = useMemo(
    () => (selectedMateria?.grupos ?? []).find((grupo) => String(grupo.id) === filters.grupoId) ?? null,
    [selectedMateria, filters.grupoId],
  )
  // Sin memoizar, el `[]` era un array nuevo en cada render y los efectos que
  // dependen de `rows` entraban en bucle.
  const rows = useMemo(
    () => (filters.materiaId ? reporteDocente?.rows ?? [] : []),
    [filters.materiaId, reporteDocente?.rows],
  )
  const metrics = filters.materiaId ? reporteDocente?.metrics ?? {} : {}
  const canExport = Boolean(filters.materiaId)

  const coincideBusqueda = useMemo(() => {
    const query = normalizar(busqueda.trim())
    return (alumno) => !query || normalizar(`${alumno?.nombre ?? ''} ${alumno?.numeroControl ?? ''}`).includes(query)
  }, [busqueda])

  const unidadesReporte = useMemo(() => {
    const unidades = new Map()
    for (const row of rows) if (row.unidad) unidades.set(unidadKey(row.unidad), row.unidad)
    return [...unidades.values()].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0))
  }, [rows])
  // La matriz sólo tiene sentido con varias unidades a la vista.
  const puedeVerMatriz = !filters.unidadId && unidadesReporte.length > 1
  const vista = puedeVerMatriz ? vistaParam : 'lista'
  // Con todas las unidades, la lista repetiría a cada alumno una vez por
  // unidad; por eso arranca en la abierta, con el mismo criterio del servidor.
  const unidadAbierta = useMemo(
    () => unidadesReporte.find((unidad) => unidad.status === 'ACTIVA')
      ?? [...unidadesReporte].reverse().find((unidad) => unidad.status === 'FINALIZADA')
      ?? unidadesReporte[0]
      ?? null,
    [unidadesReporte],
  )
  const unidadLista = vista === 'lista' && puedeVerMatriz && enUnidadParam !== 'todas'
    ? unidadesReporte.find((unidad) => String(unidadKey(unidad)) === enUnidadParam) ?? unidadAbierta
    : null
  const unidadPorDefecto = Boolean(unidadLista) && unidadLista === unidadAbierta && !enUnidadParam
  // La unidad que de verdad muestra la tabla: la del filtro o, si no hay, la
  // de la pestaña. Con la matriz o con Todas, ninguna.
  const unidadContexto = filters.unidadId
    ? [...unidadesReporte, ...(selectedMateria?.unidades ?? [])].find((unidad) => String(unidad.id) === filters.unidadId) ?? null
    : unidadLista
  const datosListos = !loading && rows.length > 0
  // Al cambiar de unidad, grupo o vista las filas se reemplazan en el mismo
  // lugar; sin esta señal el cambio pasa desapercibido.
  const listaRef = useRef(null)
  useAnimarCambio(
    listaRef,
    `${vista}:${filters.grupoId}:${unidadContexto ? unidadKey(unidadContexto) : 'todas'}`,
    { selector: '[data-captura-grupo] > *', listo: datosListos },
  )
  const rowsLista = useMemo(
    () => (unidadLista ? rows.filter((row) => unidadKey(row.unidad) === unidadKey(unidadLista)) : rows),
    [rows, unidadLista],
  )

  const visibleRows = useMemo(
    () => rowsLista
      .filter((row) => (!estadoFiltro || desempenoDe(row) === estadoFiltro) && coincideBusqueda(row.alumno))
      .sort(ORDENES[orden].compare),
    [rowsLista, coincideBusqueda, estadoFiltro, orden],
  )
  // En la matriz, un alumno aparece con el filtro de estado si alguna de sus
  // unidades está en ese estado.
  const visibleAlumnos = useMemo(
    () => agruparPorAlumno(rows)
      .filter((item) => (!estadoFiltro || Object.values(item.celdas).some((row) => desempenoDe(row) === estadoFiltro)) && coincideBusqueda(item.alumno))
      .sort(ORDENES[orden].compare),
    [rows, coincideBusqueda, estadoFiltro, orden],
  )
  const setParam = (name, value) => {
    setSearchParams((prev) => {
      const params = new URLSearchParams(prev)
      if (value) params.set(name, value)
      else params.delete(name)
      return params
    }, { replace: true })
  }
  const setVista = (next) => setParam('vista', next === 'matriz' ? 'matriz' : '')

  // `drafts` sólo guarda las filas que el docente cambió y aún no guarda. Así,
  // cuando el servidor devuelve el reporte actualizado, los cambios pendientes
  // de las demás filas se conservan. Cuentan también las filas ocultas por la
  // búsqueda o el filtro de estado.
  const dirtyRows = useMemo(
    () => rows.filter((row) => row.unidad?.id && drafts[getRowKey(row)]),
    [rows, drafts],
  )
  const dirtyCount = dirtyRows.length
  const invalidCount = dirtyRows.filter((row) => borradorInvalido(drafts[getRowKey(row)])).length
  const unsavedMessage = (accion) => ({
    title: 'Cambios sin guardar',
    description: `Tienes ${plural(dirtyCount, 'calificación', 'calificaciones')} sin guardar. Si ${accion}, se perderán.`,
    confirmLabel: 'Descartar cambios',
  })
  useUnsavedChangesGuard(dirtyCount > 0, unsavedMessage('sales de esta página'))

  const changeFilters = async (next) => {
    if (dirtyCount > 0 && !(await confirmAction(unsavedMessage('cambias el filtro')))) return
    setDrafts({})
    setEstadoFiltro(null)
    const params = { materia: next.materiaId, grupo: next.grupoId, unidad: next.unidadId, vista: vistaParam === 'matriz' ? 'matriz' : '' }
    setSearchParams(Object.fromEntries(Object.entries(params).filter(([, value]) => value)), { replace: true })
  }

  const handleExport = async (formato) => {
    if (!canExport) return
    setDownloading(formato)
    try {
      await exportarCaptura(reportQuery, formato, nombreExportacion(reporteDocente, filters.materiaId))
    } catch {
      // El store ya expone el mensaje en `error`.
    } finally {
      setDownloading(null)
    }
  }

  const handleDraftChange = useCallback((row, field, value) => {
    const rowKey = getRowKey(row)
    const serverDraft = getServerDraft(row)
    setDrafts((prev) => {
      const next = { ...serverDraft, ...prev[rowKey], [field]: value }
      if (isSameDraft(next, serverDraft)) {
        const { [rowKey]: _discarded, ...rest } = prev
        return rest
      }
      return { ...prev, [rowKey]: next }
    })
  }, [])

  const handleSaveAll = async () => {
    if (!dirtyCount || invalidCount || saving) return
    const snapshot = Object.fromEntries(dirtyRows.map((row) => [getRowKey(row), drafts[getRowKey(row)]]))
    setSaving(true)
    try {
      await guardarLote({
        materiaId: Number(filters.materiaId),
        grupoId: filters.grupoId ? Number(filters.grupoId) : undefined,
        calificaciones: dirtyRows.map((row) => {
          const draft = snapshot[getRowKey(row)]
          const manual = draft.calificacionManual.trim()
          const extra = draft.puntosExtra.trim()
          return {
            alumnoId: row.alumno.id,
            unidadId: row.unidad.id,
            calificacionManual: manual === '' ? null : Number(manual),
            puntosExtra: extra === '' ? null : Number(extra),
            observacion: draft.observacion,
          }
        }),
      }, { grupoId: reportQuery.grupoId, unidadId: reportQuery.unidadId })
      // Si el docente siguió escribiendo mientras se guardaba, se conserva lo nuevo.
      setDrafts((prev) => Object.fromEntries(Object.entries(prev).filter(([key, value]) => snapshot[key] !== value)))
      notify(`Se ${dirtyCount === 1 ? 'guardó' : 'guardaron'} ${plural(dirtyCount, 'calificación', 'calificaciones')}.`, 'success')
    } catch {
      // El store ya expone el mensaje en `error`; los borradores se conservan.
    } finally {
      setSaving(false)
    }
  }

  const handleDiscard = async () => {
    const confirmed = await confirmAction({
      title: 'Descartar cambios',
      description: `Se perderán ${plural(dirtyCount, 'calificación', 'calificaciones')} sin guardar.`,
      confirmLabel: 'Descartar cambios',
    })
    if (confirmed) setDrafts({})
  }

  const hayFiltrosSecundarios = Boolean(filters.grupoId || filters.unidadId)
  const listaProps = {
    rows: visibleRows,
    drafts,
    showGrupo: !filters.grupoId,
    showUnidad: !filters.unidadId && !unidadLista,
    onDraftChange: handleDraftChange,
  }
  const matrizProps = {
    alumnos: visibleAlumnos,
    unidades: unidadesReporte,
    drafts,
    showGrupo: !filters.grupoId,
    onDraftChange: handleDraftChange,
  }

  return (
    <div className="space-y-6">
      <section className="px-1 py-2">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <h1 className="text-3xl font-semibold tracking-tight text-foreground">Calificaciones</h1>
            <p className="mt-2 text-sm text-muted-foreground">Selecciona el grupo, revisa sus criterios y captura las calificaciones.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {/* Al final del semestre: segunda oportunidad, final y concentrado. */}
            <Link to={`/calificaciones/cierre${filters.materiaId ? `?materia=${filters.materiaId}${filters.grupoId ? `&grupo=${filters.grupoId}` : ''}` : ''}`}
              className="inline-flex min-h-9 items-center rounded-[10px] border border-border bg-background px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted">
              Cierre de curso
            </Link>
            <Button variant="outline"
              type="button"
              disabled={!canExport || downloading !== null}
              onClick={() => handleExport('excel')}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
            >
              <FileSpreadsheet className="h-4 w-4" />
              {downloading === 'excel' ? 'Generando...' : 'Excel'}
            </Button>
            <Button variant="outline"
              type="button"
              disabled={!canExport || downloading !== null}
              onClick={() => handleExport('pdf')}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
            >
              <FileText className="h-4 w-4" />
              {downloading === 'pdf' ? 'Generando...' : 'PDF'}
            </Button>
          </div>
        </div>
        {!canExport && (
          <p className="mt-4 text-sm text-muted-foreground lg:text-right">Elige una materia para exportar.</p>
        )}
        {dirtyCount > 0 && (
          <p className="mt-4 text-sm text-warning-foreground lg:text-right">
            La exportación usa las calificaciones guardadas; no incluye tus {plural(dirtyCount, 'cambio', 'cambios')} sin guardar.
          </p>
        )}
      </section>

      {selectedMateria && <ContextoCaptura materia={selectedMateria} grupo={selectedGrupo} unidad={unidadContexto} listo={datosListos} />}

      <div className="grid items-start gap-5 xl:grid-cols-[18rem_minmax(0,1fr)]">
        <section aria-labelledby="contexto-calificaciones" className="min-w-0 rounded-[var(--radius-card)] border border-border bg-card p-5 sm:p-6">
          <span className="text-xs font-semibold tabular-nums text-muted-foreground">01 · CONTEXTO ACADÉMICO</span>
          <h2 id="contexto-calificaciones" className="mt-2 text-lg font-semibold tracking-tight">Selecciona el contexto</h2>
          <p className="mt-2 text-sm text-muted-foreground">La materia y el grupo determinan qué criterios puedes consultar.</p>
          <div className="mt-6 flex flex-col gap-5 [&_select]:min-w-0 [&_select]:w-full">
            <SelectField label="Materia" value={filters.materiaId}
              onChange={(event) => changeFilters({ materiaId: event.target.value, grupoId: '', unidadId: '' })}>
              <option value="">Selecciona materia</option>
              {materias.map((materia) => <option key={materia.id} value={materia.id}>{materia.nombre}</option>)}
            </SelectField>
            <div>
              <SelectField label="Grupo" value={filters.grupoId} disabled={!selectedMateria}
                onChange={(event) => changeFilters({ ...filters, grupoId: event.target.value })}>
                <option value="">Todos los grupos</option>
                {(selectedMateria?.grupos ?? []).map((grupo) => <option key={grupo.id} value={grupo.id}>{grupo.nombre}</option>)}
              </SelectField>
            </div>
            <div>
              <SelectField label="Unidad" value={filters.unidadId} disabled={!selectedMateria}
                onChange={(event) => changeFilters({ ...filters, unidadId: event.target.value })}>
                <option value="">Todas las unidades</option>
                {(selectedMateria?.unidades ?? []).map((unidad) => <option key={unidad.id} value={unidad.id}>{unidad.nombre}</option>)}
              </SelectField>
            </div>
            <Button variant="ghost" type="button" disabled={!hayFiltrosSecundarios}
              onClick={() => changeFilters({ ...filters, grupoId: '', unidadId: '' })} className="self-start px-0">
              <RefreshCcw aria-hidden="true" />Limpiar grupo y unidad
            </Button>
          </div>
        </section>
        <CriteriosGuiados key={`${filters.materiaId}:${filters.grupoId}`} materiaId={filters.materiaId}
          materiaNombre={selectedMateria?.nombre} grupo={selectedGrupo} unidadId={filters.unidadId}
          unidades={selectedMateria?.unidades ?? []}
          onGuardado={() => obtenerDocente(reportQuery, { silent: true }).catch(() => {})} />
      </div>

      {filters.materiaId && reporteDocente?.tareasSinCategoria > 0 && (
        <div role="status" className="rounded-2xl border border-warning/45 bg-warning/18 px-4 py-3 text-sm text-warning-foreground">
          {plural(reporteDocente.tareasSinCategoria, 'actividad no tiene', 'actividades no tienen')} un criterio de este grupo y no
          {reporteDocente.tareasSinCategoria === 1 ? ' cuenta' : ' cuentan'} en la calificación.{' '}
          <Link to={`/tareas?materia=${filters.materiaId}${filters.grupoId ? `&grupo=${filters.grupoId}` : ''}`} className="font-semibold underline underline-offset-2">Asignarles criterio en Tareas</Link>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-2xl border border-destructive/45 bg-destructive/18 px-4 py-3 text-sm text-destructive-foreground">
          {Array.isArray(error) ? error.join(', ') : error}
        </div>
      )}

      {filters.materiaId && (
        <section aria-label="Resumen" className="rounded-[var(--radius-card)] border border-border bg-card p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="text-sm text-muted-foreground">
              Promedio general{' '}
              <span className="text-lg font-semibold tabular-nums text-foreground">{formatGrade(metrics.promedioGeneral)}</span>
            </p>
            <p className="text-xs text-muted-foreground">
              Verde: aprobado, {CALIFICACION_APROBATORIA} o más · Rojo: reprobado, menos de {CALIFICACION_APROBATORIA}.
            </p>
          </div>
          <FiltroDesempeno className="mt-3" resumen={resumenDesempeno(vista === 'lista' ? rowsLista : rows)} value={estadoFiltro ?? 'TODOS'}
            onChange={(valor) => setEstadoFiltro(valor === 'TODOS' ? null : valor)} />
        </section>
      )}

      <section className="rounded-[2rem] border border-border bg-card p-5">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Lista para captura</h2>
            {selectedMateria && (
              <p className="text-sm font-medium text-foreground">{textoGrupo(selectedGrupo)} · {textoUnidad(unidadContexto)}</p>
            )}
            {filters.materiaId && typeof metrics.totalAlumnos === 'number' && (
              <p className="text-sm text-muted-foreground">{plural(metrics.totalAlumnos, 'alumno', 'alumnos')}</p>
            )}
          </div>
        </div>

        {filters.materiaId && rows.length > 0 && (
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <label className="flex flex-1 flex-col gap-1 sm:min-w-[16rem]">
              <span className={FIELD_LABEL}>Buscar alumno</span>
              <span className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <input
                  type="search"
                  value={busqueda}
                  onChange={(event) => setBusqueda(event.target.value)}
                  placeholder="Nombre o no. control"
                  className={`${FIELD_INPUT} w-full pl-10`}
                />
              </span>
            </label>
            <SelectField label="Ordenar por" value={orden} onChange={(event) => setOrden(event.target.value)}>
              {Object.entries(ORDENES).map(([key, { label }]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </SelectField>
            {puedeVerMatriz && (
              <div className="flex flex-col gap-1">
                <span className={FIELD_LABEL} id="vista-captura">Vista</span>
                <div role="group" aria-labelledby="vista-captura" className="inline-flex rounded-2xl border border-border bg-background p-1">
                  {[['lista', 'Lista'], ['matriz', 'Por alumno']].map(([value, label]) => (
                    <Button
                      key={value}
                      type="button"
                      variant={vista === value ? 'default' : 'ghost'}
                      aria-pressed={vista === value}
                      onClick={() => setVista(value)}
                      className="rounded-xl px-3"
                    >
                      {value === 'lista' ? <List aria-hidden="true" /> : <LayoutGrid aria-hidden="true" />}
                      {label}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            {puedeVerMatriz && vista === 'lista' && (
              <div className="flex min-w-0 flex-col gap-1 sm:basis-full">
                <span className={FIELD_LABEL} aria-hidden="true">Unidad</span>
                <Segmentado
                  label="Mostrar unidad"
                  value={unidadLista ? String(unidadKey(unidadLista)) : 'todas'}
                  onChange={(value) => setParam('en-unidad', value)}
                  options={[
                    { value: 'todas', label: 'Todas' },
                    ...unidadesReporte.map((unidad) => ({
                      value: String(unidadKey(unidad)),
                      // En teléfono basta el número; el lector de pantalla oye el nombre.
                      label: unidad.orden ? (
                        <>
                          <span aria-hidden="true" className="sm:hidden">U{unidad.orden}</span>
                          <span className="max-sm:sr-only">{unidad.nombre}</span>
                        </>
                      ) : unidad.nombre,
                    })),
                  ]}
                  className="self-start"
                />
                {unidadPorDefecto && (
                  <p className="text-xs text-muted-foreground">
                    {unidadLista.status === 'ACTIVA'
                      ? `Se muestra la unidad abierta (${unidadLista.nombre}).`
                      : `No hay unidad abierta; se muestra ${unidadLista.nombre}.`}{' '}
                    Elige otra o Todas para ver el resto.
                  </p>
                )}
              </div>
            )}
            {estadoFiltro && (
              <Button variant="outline" type="button" onClick={() => setEstadoFiltro(null)} className="self-start sm:self-auto">
                Mostrando: {DESEMPENO[estadoFiltro]?.plural ?? estadoFiltro}
                <X aria-hidden="true" />
                <span className="sr-only">(quitar filtro)</span>
              </Button>
            )}
          </div>
        )}

        <div ref={listaRef}>
        {loading ? (
          <EmptyState>Cargando calificaciones...</EmptyState>
        ) : !filters.materiaId ? (
          <EmptyState>Selecciona una materia para generar la lista.</EmptyState>
        ) : !rows.length ? (
          <EmptyState>Sin calificaciones disponibles.</EmptyState>
        ) : !(vista === 'matriz' ? visibleAlumnos : visibleRows).length ? (
          <EmptyState>Ningún alumno coincide con la búsqueda o el filtro.</EmptyState>
        ) : vista === 'matriz' ? (
          <>
            <p className="mb-3 text-sm text-muted-foreground">
              Las observaciones se escriben en la vista de lista. El promedio se actualiza mientras capturas.
            </p>
            {isMobile ? <MatrizCards {...matrizProps} /> : <MatrizTable {...matrizProps} />}
          </>
        ) : isMobile ? (
          <CapturaCards {...listaProps} />
        ) : (
          <CapturaTable {...listaProps} />
        )}
        </div>

        {dirtyCount > 0 && (
          <div className="sticky bottom-[calc(var(--barra-inferior,0px)+env(safe-area-inset-bottom,0px)+1rem)] z-10 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3">
            <p className="text-sm font-medium text-foreground">
              {plural(dirtyCount, 'cambio', 'cambios')} sin guardar
              {invalidCount > 0 && (
                <span className="text-destructive-foreground"> · corrige {plural(invalidCount, 'calificación', 'calificaciones')} fuera de rango</span>
              )}
            </p>
            <div className="flex gap-2">
              <Button variant="outline" type="button" disabled={saving} onClick={handleDiscard}>Descartar</Button>
              <Button type="button" disabled={saving || invalidCount > 0} onClick={handleSaveAll}>
                <Save aria-hidden="true" />
                {saving ? 'Guardando...' : 'Guardar todo'}
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}

/** Lo que entregó el docente al cerrar el curso; antes del cierre no se muestra. */
function ResultadoCurso({ resultado }) {
  if (!resultado) return null
  return (
    <p className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Final del curso</span>
      {typeof resultado.calificacion === 'number' && <span className="text-lg font-semibold tabular-nums text-foreground">{resultado.calificacion}</span>}
      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${TONO[resultado.tono]}`}>
        {resultado.etiqueta}{resultado.nivel ? ` · ${resultado.nivel}` : ''}
      </span>
    </p>
  )
}

function AlumnoCalificaciones() {
  const { reporteAlumno, loading, error, obtenerAlumno } = useCalificacionStore()
  const [materias, setMaterias] = useState([])
  const [materiaId, setMateriaId] = useState('')

  useEffect(() => {
    api.get('/materias/para-alumno')
      .then((response) => setMaterias(response.data || []))
      .catch(() => setMaterias([]))
  }, [])

  useEffect(() => {
    obtenerAlumno({ materiaId: materiaId || undefined }).catch(() => {})
  }, [materiaId, obtenerAlumno])

  const rows = useMemo(() => reporteAlumno?.rows ?? [], [reporteAlumno?.rows])
  const resumen = useMemo(() => resumenDesempeno(rows), [rows])
  const metrics = reporteAlumno?.metrics ?? {}
  const finales = useMemo(() => new Map((reporteAlumno?.finales ?? []).map((f) => [f.materiaId, resultadoCurso(f)])), [reporteAlumno?.finales])
  // Agrupadas por materia y en el orden de las unidades: así lee el alumno su avance.
  const porMateria = useMemo(() => {
    const grupos = new Map()
    for (const row of [...rows].sort((a, b) => (a.unidad?.orden ?? 0) - (b.unidad?.orden ?? 0))) {
      const clave = row.materia?.id ?? 'sin-materia'
      if (!grupos.has(clave)) grupos.set(clave, { materia: row.materia, rows: [] })
      grupos.get(clave).rows.push(row)
    }
    return [...grupos.values()].sort((a, b) => (a.materia?.nombre ?? '').localeCompare(b.materia?.nombre ?? '', 'es'))
  }, [rows])

  return (
    <div className="mx-auto max-w-[76rem] space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-foreground">Mis calificaciones</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {rows.length
              ? `${plural(rows.length, 'unidad', 'unidades')} · ${plural(resumen.aprobados, 'aprobada', 'aprobadas')} · ${plural(resumen.reprobados, 'reprobada', 'reprobadas')}${metrics.promedioGeneral != null ? ` · promedio ${formatGrade(metrics.promedioGeneral)}` : ''}`
              : 'Tu calificación de cada unidad, con tus tareas y tu asistencia.'}
          </p>
        </div>
        <div className="sm:w-64 [&_label]:min-w-0">
          <SelectField label="Materia" value={materiaId} onChange={(event) => setMateriaId(event.target.value)}>
            <option value="">Todas las materias</option>
            {materias.map((materia) => <option key={materia.id} value={materia.id}>{materia.nombre}</option>)}
          </SelectField>
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-[var(--radius-item)] border border-destructive/45 bg-destructive/18 px-4 py-3 text-sm text-destructive-foreground">
          {Array.isArray(error) ? error.join(', ') : error}
        </div>
      )}

      {loading ? (
        <EmptyState>Cargando calificaciones…</EmptyState>
      ) : !porMateria.length ? (
        <EmptyState>Todavía no tienes calificaciones.</EmptyState>
      ) : porMateria.map(({ materia, rows: unidades }) => (
        <section key={materia?.id ?? 'sin-materia'} aria-labelledby={`materia-${materia?.id}`} className="rounded-[var(--radius-card)] border border-border bg-card p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
            <h2 id={`materia-${materia?.id}`} className="text-lg font-semibold text-foreground">
              {materia?.nombre ?? 'Materia'}
              {materia?.clave && <span className="font-normal text-muted-foreground"> · {materia.clave}</span>}
            </h2>
            <ResultadoCurso resultado={finales.get(materia?.id)} />
          </div>
          <ul className="mt-3 divide-y divide-border border-y border-border">
            {unidades.map((row) => (
              <li key={getRowKey(row)} className="grid gap-x-5 gap-y-1 py-3 sm:grid-cols-[9rem_10rem_minmax(0,1fr)] sm:items-center">
                <span className="text-sm font-medium text-foreground">{row.unidad?.nombre}</span>
                <span className="flex items-center gap-2">
                  <span className="text-lg font-semibold tabular-nums text-foreground">{formatGrade(getCalificacionFinal(row))}</span>
                  <StatusBadge row={row} />
                </span>
                <span className="text-sm text-muted-foreground">
                  {row.puntosExtra > 0 && <span className="font-medium text-foreground">Incluye +{row.puntosExtra} extra · </span>}
                  {row.tareas?.calificadas ?? 0} de {row.tareas?.total ?? 0} tareas calificadas
                  {' · '}{row.asistencia?.registradas ? `${row.asistencia.porcentaje} % de asistencia` : 'sin asistencia registrada'}
                  {(row.observacionManual || row.observaciones?.[0]) && (
                    <span className="block text-foreground">Tu docente: {row.observacionManual || row.observaciones[0]}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

export default function Calificaciones() {
  const user = useAuthStore((state) => state.user)
  return user?.rol === 'ALUMNO' ? <AlumnoCalificaciones /> : <DocenteCalificaciones />
}
