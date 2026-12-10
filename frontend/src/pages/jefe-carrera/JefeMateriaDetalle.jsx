import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Check, Clock3, FileChartColumn, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/buttonVariants'
import { cn } from '@/lib/utils'
import IncorporarAlumno from './supervision/IncorporarAlumno'
import UnidadesOferta from './supervision/UnidadesOferta'
import { ESTADO_UNIDAD, MOTIVOS_RIESGO, estadoClase, senalUnidad, textoCierre } from './supervision/estados'
import { esDeLaParidad, fechaCorta, modalidadTexto, plural, semestreTexto, diasTexto } from './supervision/formato'
import { Promedio } from './supervision/notas'
import { reintentarReportes, resumenAlumno, useReportes } from './supervision/useReportes'
import { BotonSeguimiento } from './supervision/Seguimiento'
import { Aviso, JefaturaPage, Pestanas, Vacio, linkClass, selectClass } from './supervision/ui'

import './materias.css'
import './supervision/tonos.css'

const TABS = [
  { value: 'resumen', label: 'Resumen' },
  { value: 'alumnos', label: 'Alumnos' },
  { value: 'unidades', label: 'Calificaciones' },
]

export default function JefeMateriaDetalle() {
  const { id } = useParams()
  return (
    <JefaturaPage titulo={(r) => r.reticula.find((m) => m.id === Number(id))?.nombre} volver={{ to: '/jefe-carrera/materias', label: 'Materias' }}>
      {({ j, resumen }) => <Contenido j={j} resumen={resumen} materiaId={Number(id)} />}
    </JefaturaPage>
  )
}

/**
 * Detalle canónico de una materia impartida: materia + grupo + periodo. Una
 * misma materia puede darse en varios grupos; el grupo elegido vive en la URL
 * (?oferta=<grupoId>) y cada sección se abre directamente (?tab=).
 */
function Contenido({ j, resumen, materiaId }) {
  const [params, setParams] = useSearchParams()
  const [incorporando, setIncorporando] = useState(null)
  const materia = resumen.reticula.find((m) => m.id === materiaId)
  const ofertas = useMemo(() => resumen.ofertas
    .filter((o) => o.materia.id === materiaId)
    .sort((a, b) => a.grupo.semestre - b.grupo.semestre || a.grupo.nombre.localeCompare(b.grupo.nombre, 'es')), [resumen.ofertas, materiaId])
  const elegida = ofertas.find((o) => String(o.grupo.id) === params.get('oferta')) ?? ofertas[0] ?? null
  // Solo el reporte del grupo elegido: cambiar de sección no vuelve a pedirlo.
  const pares = useMemo(() => (elegida ? [{ materiaId, grupoId: elegida.grupo.id }] : []), [elegida, materiaId])
  const reportes = useReportes(j, pares)
  const tab = TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'resumen'

  if (!materia) return <Aviso titulo="Materia fuera de la carrera">La materia no pertenece a la carrera seleccionada. <Link className={linkClass} to={j.to('/jefe-carrera/materias')}>Volver a Materias</Link></Aviso>

  const enlace = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => { if (v) next.set(k, String(v)); else next.delete(k) })
    return `?${next}`
  }
  const estado = elegida ? reportes[`${materiaId}:${elegida.grupo.id}`] : null

  return (
    <>
      <p className="mt-3 text-[0.8125rem] text-muted-foreground">
        {semestreTexto(materia.semestre)} · {plural(materia.numUnidades, 'unidad', 'unidades')}
        {!esDeLaParidad(materia.semestre, j.periodo) && ofertas.length > 0 && ' · Fuera de ciclo'}
      </p>

      {!elegida ? (
        <Vacio titulo="Sin grupo en el periodo" />
      ) : (
        <>
          <Encabezado j={j} o={elegida} onIncorporar={() => setIncorporando(elegida)}>
            {ofertas.length > 1 ? (
              <label className="materia-grupo-selector">
                <span className="sr-only">Grupo de la materia</span>
                <select className={selectClass} value={elegida.grupo.id} onChange={(e) => {
                  const next = new URLSearchParams(params)
                  next.set('oferta', e.target.value)
                  setParams(next)
                }}>
                  {ofertas.map((o) => <option key={o.id} value={o.grupo.id}>{o.grupo.nombre} · {modalidadTexto(o.grupo.modalidad)}</option>)}
                </select>
              </label>
            ) : <Link className={cn(linkClass, 'text-foreground text-sm')} to={j.toDesde(`/jefe-carrera/grupos/${elegida.grupo.id}`)}>Grupo {elegida.grupo.nombre}</Link>}
          </Encabezado>

          <Pestanas
            label="Secciones de la materia en el grupo"
            activa={tab}
            items={TABS.map((t) => ({ ...t, to: enlace({ tab: t.value === 'resumen' ? null : t.value }), count: t.value === 'alumnos' ? elegida.resumen.alumnos : undefined }))}
          />

          {tab === 'resumen' && <Resumen j={j} o={elegida} resumen={resumen} enlace={enlace} />}
          {tab === 'alumnos' && <Alumnos j={j} o={elegida} estado={estado} />}
          {tab === 'unidades' && <UnidadesOferta compacto oferta={elegida} estado={estado} />}
        </>
      )}

      {incorporando && <IncorporarAlumno j={j} oferta={incorporando} onClose={() => setIncorporando(null)} />}
    </>
  )
}

function Encabezado({ j, o, onIncorporar, children }) {
  const caso = { tipo: 'CALIFICACIONES_PENDIENTES', materiaId: o.materia.id, grupoId: o.grupo.id }
  return (
    <section aria-label="Grupo y docente de la materia" className="materia-encabezado">
      <div className="materia-encabezado-fila">
        <div className="materia-identidad">
          {children}
          <p className="text-[0.8125rem] text-muted-foreground">
            {o.docentes.length ? o.docentes.map((d, i) => <span key={d.id}>{i > 0 && ', '}<Link className={cn(linkClass, 'text-foreground')} to={j.toDesde(`/jefe-carrera/docentes/${d.id}`)}>{d.nombre}</Link></span>) : <span className="text-warning-foreground">Sin docente</span>}
          </p>
        </div>
        <div className="materia-acciones">
          <Link className={buttonVariants({ variant: 'outline' })} to={j.toDesde('/jefe-carrera/reportes', { vista: 'academico', grupoId: o.grupo.id, materiaId: o.materia.id })} aria-label="Reporte de calificaciones y asistencia"><FileChartColumn aria-hidden="true" />Reporte</Link>
          {!j.historico && <Button variant="outline" onClick={onIncorporar} aria-label="Incorporar alumno"><UserPlus aria-hidden="true" />Incorporar</Button>}
          {o.resumen.calificacionesPendientes > 0 && <BotonSeguimiento j={j} caso={caso} titulo={`${o.materia.nombre} · Grupo ${o.grupo.nombre}`} contexto={plural(o.resumen.calificacionesPendientes, 'calificación pendiente', 'calificaciones pendientes')} etiquetaNueva="Observación" size="default" />}
        </div>
      </div>
      <p className="materia-horario"><Clock3 aria-hidden="true" /><span>
        {o.horarios.length ? o.horarios.map((h) => `${diasTexto(h.dias)} · ${h.horaInicio}–${h.horaFin}${h.aula ? ` · ${h.aula.nombre}` : ''}`).join(' | ') : <span className="text-warning-foreground">Sin horario</span>}
      </span></p>
      {o.cierre && <p className="mt-2 text-xs font-medium text-foreground">{textoCierre(o.cierre)}</p>}
    </section>
  )
}

function Resumen({ j, o, resumen, enlace }) {
  const listas = resumen.pendientes
    .filter((c) => c.materia.id === o.materia.id && c.grupo.id === o.grupo.id)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.horaInicio.localeCompare(b.horaInicio))
  return (
    <>
      <ul className="materia-senales" aria-label="Pendientes de la materia">
        {o.resumen.alumnosRiesgo > 0 && <li data-tono="ALUMNO_RIESGO"><strong>{o.resumen.alumnosRiesgo}</strong> en riesgo</li>}
        {o.resumen.calificacionesPendientes > 0 && <li data-tono="CALIFICACIONES_PENDIENTES"><strong>{o.resumen.calificacionesPendientes}</strong> {o.resumen.calificacionesPendientes === 1 ? 'calificación pendiente' : 'calificaciones pendientes'}</li>}
        {o.resumen.entregasPendientes > 0 && <li data-tono="ENTREGAS"><strong>{o.resumen.entregasPendientes}</strong> {o.resumen.entregasPendientes === 1 ? 'entrega sin revisar' : 'entregas sin revisar'}</li>}
      </ul>

      <section aria-labelledby="materia-unidades" className="mt-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h3 id="materia-unidades" className="text-sm font-semibold text-foreground">Unidades</h3>
          <Link className={cn(linkClass, 'inline-flex min-h-11 items-center text-[0.8125rem] md:min-h-0')} to={enlace({ tab: 'unidades' })}>Ver calificaciones</Link>
        </div>
        <ul className="mt-2" aria-label="Estado de las unidades">
          {o.unidades.map((u) => {
            const info = ESTADO_UNIDAD[u.status] ?? ESTADO_UNIDAD.PENDIENTE
            const senal = senalUnidad(u)
            return <li key={u.id} className="materia-unidad">
              <span>{u.nombre}</span>
              <span title={senal || undefined} aria-label={senal ? `${info.label}. ${senal}` : undefined} className={cn('materia-unidad-estado', senal ? 'text-warning-foreground' : u.status === 'FINALIZADA' ? 'text-success-foreground' : u.status === 'ACTIVA' ? 'text-primary-ink' : 'text-muted-foreground')}>
                {u.status === 'FINALIZADA' && <Check aria-hidden="true" />}{info.label}
                {senal && ' · Revisar'}
              </span>
              <span className="text-right text-xs text-muted-foreground">{u.fechaFin ? `${u.status === 'ACTIVA' ? 'Cierre ' : ''}${fechaCorta(u.fechaFin.slice(0, 10))}` : 'Sin fecha'}</span>
            </li>
          })}
        </ul>
      </section>

      <section aria-labelledby="materia-listas" className="mt-8">
        <h3 id="materia-listas" className="text-sm font-semibold text-foreground">Asistencias pendientes <span className="ml-1 text-xs font-normal text-muted-foreground">{listas.length}</span></h3>
        {listas.length ? (
          <ul className="mt-2 divide-y divide-border border-y border-border text-[0.8125rem]">
            {listas.map((c) => (
              <li key={c.id} className="materia-unidad">
                <span>{fechaCorta(c.fecha)} · {c.horaInicio}</span>
                <span className={cn('text-xs', estadoClase(c.estado).texto)}>{c.estado === 'CAPTURA_PARCIAL' ? `Parcial · ${c.registros}/${c.alumnos}` : estadoClase(c.estado).label}</span>
                <Link className={cn(linkClass, 'text-right text-xs')} to={j.toDesde('/jefe-carrera/horarios', { fecha: c.fecha, clase: c.id, modalidad: c.grupo.modalidad === 'MIXTO' ? 'MIXTO' : undefined })}>Ver clase</Link>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 border-y border-border py-3 text-[0.8125rem] text-muted-foreground">Sin pendientes</p>}
      </section>
    </>
  )
}

function Alumnos({ j, o, estado }) {
  const reporte = estado?.data
  if (estado?.error) {
    return (
      <p role="alert" className="mt-6 flex flex-wrap items-center gap-2 text-sm text-warning-foreground">
        No disponible: {estado.error}.
        <Button variant="outline" size="sm" onClick={reintentarReportes}>Reintentar</Button>
      </p>
    )
  }
  if (!reporte) return <div className="mt-6 h-24 animate-pulse rounded-[var(--radius-item)] bg-muted motion-reduce:animate-none" aria-busy="true" />
  const alumnos = new Map()
  ;(reporte.rows ?? []).forEach((row) => alumnos.set(row.alumno.id, [...(alumnos.get(row.alumno.id) ?? []), row]))
  if (!alumnos.size) return <Vacio titulo="Sin alumnos inscritos" />

  return (
    <div role="region" tabIndex={0} aria-label={`Alumnos de ${o.materia.nombre}, grupo ${o.grupo.nombre}`} className="mt-6 overflow-x-auto rounded-[var(--radius-item)] border border-border bg-card focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
      <table className="w-full min-w-[680px] border-collapse text-[0.8125rem]">
        <thead>
          <tr className="border-b border-border bg-background text-left text-xs text-muted-foreground">
            <th scope="col" className="px-4 py-2.5 font-medium">Alumno</th>
            <th scope="col" className="px-4 py-2.5 font-medium">Control</th>
            <th scope="col" className="px-4 py-2.5 text-right font-medium">Promedio</th>
            <th scope="col" className="px-4 py-2.5 font-medium">Asistencia</th>
            <th scope="col" className="px-4 py-2.5 font-medium">Riesgo</th>
          </tr>
        </thead>
        <tbody>
          {[...alumnos.entries()].map(([id, filas]) => {
            const r = resumenAlumno(filas)
            const alumno = filas[0].alumno
            return (
              <tr key={id} className="border-b border-border align-top last:border-b-0">
                <th scope="row" className="px-4 py-2.5 text-left font-medium">
                  <Link className={cn(linkClass, 'text-foreground')} to={j.toDesde(`/jefe-carrera/grupos/${o.grupo.id}`, { tab: 'alumnos', alumno: id })}>{alumno.nombre}</Link>
                </th>
                <td className="px-4 py-2.5 text-muted-foreground">{alumno.numeroControl ?? '—'}</td>
                <td className="px-4 py-2.5 text-right"><Promedio r={r} compacto /></td>
                <td className="px-4 py-2.5 text-muted-foreground">{r.asistencia.porcentaje == null ? 'Sin registros' : `${r.asistencia.porcentaje} %`}</td>
                <td className="px-4 py-2.5 text-xs">{r.motivos.length ? <span className="text-destructive-foreground" title={r.motivos.map((m) => MOTIVOS_RIESGO[m] ?? m).join(' · ')}>{r.motivos.map((m) => ({ CALIFICACION_BAJA: 'Reprobado', ASISTENCIA: 'Faltas', ENTREGAS: 'Entregas' })[m] ?? m).join(' · ')}</span> : <span className="text-muted-foreground">—</span>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
