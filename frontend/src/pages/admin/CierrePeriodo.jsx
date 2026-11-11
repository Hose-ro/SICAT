import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import api from '@/api/axios'
import Modal from '@/components/Modal'
import { Button } from '@/components/ui/button'
import { notify } from '@/lib/feedback'
import { usePeriodoStore } from '@/store/periodoStore'
import { ETIQUETA_MODALIDAD } from '@/lib/periodo'

const plural = (n, uno, varios = `${uno}s`) => `${n.toLocaleString('es-MX')} ${n === 1 ? uno : varios}`

const fechaLarga = (valor) => {
  if (!valor) return ''
  const [anio, mes, dia] = String(valor).slice(0, 10).split('-').map(Number)
  return new Date(anio, mes - 1, dia).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })
}

const MOTIVO_SIN_COPIA = {
  ULTIMO_SEMESTRE: '12° semestre: no se copia',
}

function Aviso({ children }) {
  return (
    <div role="note" className="flex items-start gap-3 rounded-[var(--radius-item)] border border-warning/45 bg-warning/15 px-4 py-3 text-sm text-foreground">
      <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning-foreground" />
      <div className="min-w-0 space-y-1">{children}</div>
    </div>
  )
}

function Cambio({ titulo, children }) {
  return (
    <div className="grid gap-1 border-t border-border py-3 first:border-t-0 sm:grid-cols-[11rem_1fr] sm:gap-4">
      <dt className="text-sm font-semibold text-foreground">{titulo}</dt>
      <dd className="text-sm text-muted-foreground">{children}</dd>
    </div>
  )
}

/** Lo que dejó el cierre y por dónde seguir con el periodo nuevo. */
function Resultado({ resultado }) {
  const { alumnos } = resultado
  return (
    <section aria-labelledby="cierre-hecho" className="space-y-4 rounded-[var(--radius-card)] border border-border bg-card p-5">
      <div className="flex items-start gap-3">
        <CheckCircle2 aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success-foreground" />
        <div>
          <h2 id="cierre-hecho" className="text-lg font-semibold text-foreground">
            {resultado.cerrado} cerrado. Ya está en curso {resultado.etiquetaAbierto}.
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Se archivaron {plural(resultado.gruposArchivados, 'grupo')} y {plural(resultado.horariosArchivados, 'bloque')} de horario
            {resultado.gruposCopiados ? `; se crearon ${plural(resultado.gruposCopiados, 'grupo')} para el periodo nuevo` : ''}.
            {' '}{plural(alumnos.promovidos, 'alumno subió', 'alumnos subieron')} de semestre
            {alumnos.quedanSinGrupo ? ` y ${plural(alumnos.quedanSinGrupo, 'quedó', 'quedaron')} sin grupo` : ''}.
          </p>
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium text-foreground">Para arrancar {resultado.abierto}:</p>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
          <li><Link className="font-medium text-primary-ink underline-offset-4 hover:underline" to="/admin/calendario">Captura las fechas del periodo</Link> (escolarizado y mixto).</li>
          <li><Link className="font-medium text-primary-ink underline-offset-4 hover:underline" to="/admin/grupos">Revisa los grupos</Link> y acomoda a quienes quedaron sin grupo.</li>
          <li><Link className="font-medium text-primary-ink underline-offset-4 hover:underline" to="/admin/horarios">Captura los horarios</Link>: al hacerlo se inscribe a los alumnos de cada grupo.</li>
        </ol>
      </div>
    </section>
  )
}

/**
 * Cierre del periodo escolar: archiva grupos y horarios, sube de semestre a
 * los alumnos y abre el periodo siguiente. Muestra antes qué va a cambiar.
 */
export default function CierrePeriodo() {
  const [vista, setVista] = useState(null)
  const [error, setError] = useState('')
  const [copiar, setCopiar] = useState(true)
  const [sinCopiar, setSinCopiar] = useState(() => new Set())
  const [confirmando, setConfirmando] = useState(false)
  const [claveEscrita, setClaveEscrita] = useState('')
  const [cerrando, setCerrando] = useState(false)
  const [resultado, setResultado] = useState(null)
  const campoClave = useRef(null)
  const cargarPeriodos = usePeriodoStore((s) => s.cargarPeriodos)

  useEffect(() => {
    let vigente = true
    api.get('/periodos/ciclo')
      .then((res) => { if (vigente) setVista(res.data) })
      .catch((err) => { if (vigente) setError(err.response?.data?.message || 'No se pudo preparar la vista previa.') })
    return () => { vigente = false }
  }, [resultado])

  const copiables = useMemo(() => (vista?.grupos ?? []).filter((g) => g.copia), [vista])
  const cuentas = useMemo(() => {
    if (!vista) return null
    let pasan = 0
    let sinGrupo = 0
    let copiados = 0
    for (const grupo of vista.grupos) {
      if (copiar && grupo.copia && !sinCopiar.has(grupo.id)) {
        pasan += grupo.alumnos
        copiados += 1
      } else sinGrupo += grupo.alumnos
    }
    return { pasan, sinGrupo, copiados }
  }, [vista, copiar, sinCopiar])

  const alternarGrupo = (id) => setSinCopiar((actual) => {
    const siguiente = new Set(actual)
    if (siguiente.has(id)) siguiente.delete(id)
    else siguiente.add(id)
    return siguiente
  })

  const cerrar = async () => {
    setCerrando(true)
    try {
      const res = await api.post('/periodos/ciclo/cerrar', {
        clave: vista.clave,
        copiarGrupos: copiar,
        gruposSinCopiar: copiar ? [...sinCopiar] : [],
      })
      setConfirmando(false)
      setClaveEscrita('')
      setSinCopiar(new Set())
      setResultado(res.data)
      cargarPeriodos().catch(() => {})
      notify(`Periodo ${res.data.cerrado} cerrado`, 'success')
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo cerrar el periodo. No se cambió nada.')
    } finally {
      setCerrando(false)
    }
  }

  if (error) {
    return <p role="alert" className="mx-auto max-w-[60rem] text-sm text-destructive-foreground">{error}</p>
  }

  return (
    <div className="mx-auto max-w-[60rem] space-y-5">
      <header>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-foreground">Cierre de periodo</h1>
        {vista && (
          <p className="mt-1 text-sm text-muted-foreground">
            En curso: <span className="font-medium text-foreground">{vista.etiqueta}</span> ({vista.clave}).
            Al cerrarlo se abre {vista.etiquetaSiguiente} ({vista.siguiente}).
          </p>
        )}
      </header>

      {resultado && <Resultado resultado={resultado} />}

      {!vista ? (
        <p className="text-sm text-muted-foreground">Preparando la vista previa…</p>
      ) : (
        <>
          {(vista.terminado === false || vista.cursos.sinActa > 0) && (
            <div className="space-y-3">
              {vista.terminado === false && (
                <Aviso>
                  <p>El periodo termina el {fechaLarga(vista.fechaFin)}: todavía hay clases. Ciérralo cuando concluya.</p>
                </Aviso>
              )}
              {vista.cursos.sinActa > 0 && (
                <Aviso>
                  <p>
                    {plural(vista.cursos.sinActa, 'curso')} de {vista.cursos.total} no
                    {vista.cursos.sinActa === 1 ? ' tiene' : ' tienen'} acta de cierre. Sus calificaciones se conservan,
                    pero el docente ya no podrá cerrarlo después.
                  </p>
                  <details>
                    <summary className="cursor-pointer font-medium text-foreground">Ver cuáles</summary>
                    <ul className="mt-2 space-y-0.5 text-muted-foreground">
                      {vista.cursos.pendientes.map((curso) => (
                        <li key={`${curso.materia}-${curso.grupo}`}>{curso.materia} · {curso.grupo} ({plural(curso.alumnos, 'alumno')})</li>
                      ))}
                      {vista.cursos.sinActa > vista.cursos.pendientes.length && (
                        <li>y {vista.cursos.sinActa - vista.cursos.pendientes.length} más</li>
                      )}
                    </ul>
                  </details>
                </Aviso>
              )}
            </div>
          )}

          <section aria-labelledby="que-cambia" className="rounded-[var(--radius-card)] border border-border bg-card px-5 py-2">
            <h2 id="que-cambia" className="sr-only">Qué cambia al cerrar</h2>
            <dl>
              <Cambio titulo="Grupos">
                {plural(vista.grupos.length, 'grupo')} de {vista.clave} se archivan: dejan de aparecer en el trabajo diario y se
                consultan en Periodos anteriores.
                {vista.gruposDelSiguiente > 0 && ` ${plural(vista.gruposDelSiguiente, 'grupo ya creado', 'grupos ya creados')} para ${vista.siguiente} no se tocan.`}
              </Cambio>
              <Cambio titulo="Horarios">
                {plural(vista.horarios.archivar, 'bloque')} de horario se desactivan y las materias quedan sin docente asignado
                hasta capturar los horarios de {vista.siguiente}.
              </Cambio>
              <Cambio titulo="Alumnos">
                {plural(vista.alumnos.promovidos, 'alumno sube', 'alumnos suben')} un semestre
                {vista.alumnos.conNoAcreditadas > 0 && `, también ${plural(vista.alumnos.conNoAcreditadas, 'que no acreditó', 'que no acreditaron')} alguna materia (la recursan aparte)`}.
                {vista.alumnos.enUltimoSemestre > 0 && ` ${plural(vista.alumnos.enUltimoSemestre, 'está', 'están')} en 12° y no sube${vista.alumnos.enUltimoSemestre === 1 ? '' : 'n'}.`}
                {vista.alumnos.sinSemestre > 0 && ` ${plural(vista.alumnos.sinSemestre, 'no tiene', 'no tienen')} semestre registrado y se queda${vista.alumnos.sinSemestre === 1 ? '' : 'n'} igual.`}
                {' '}{cuentas.pasan > 0 && `${plural(cuentas.pasan, 'pasa', 'pasan')} con su grupo al semestre siguiente; `}
                {plural(cuentas.sinGrupo, 'queda', 'quedan')} sin grupo.
              </Cambio>
              <Cambio titulo="Historial">
                Calificaciones, asistencias, tareas y actas de cierre no se borran: siguen consultables por periodo.
              </Cambio>
            </dl>
          </section>

          <section aria-labelledby="grupos-nuevos" className="space-y-3">
            <div>
              <h2 id="grupos-nuevos" className="text-lg font-semibold text-foreground">Grupos de {vista.siguiente}</h2>
              <label className="mt-2 flex items-start gap-3 text-sm text-foreground">
                <input type="checkbox" checked={copiar} onChange={(e) => setCopiar(e.target.checked)}
                  className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]" />
                <span>
                  Copiar cada grupo un semestre arriba, con sus alumnos.
                  <span className="block text-muted-foreground">Sin horarios ni materias: al capturar los horarios nuevos se inscribe a los alumnos.</span>
                </span>
              </label>
            </div>

            {copiar && vista.grupos.length > 0 && (
              <div className="overflow-hidden rounded-[var(--radius-card)] border border-border bg-card">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2 text-sm text-muted-foreground">
                  <span>{cuentas.copiados} de {copiables.length} grupos se copian</span>
                  {sinCopiar.size > 0 && (
                    <Button variant="link" size="sm" className="px-0" onClick={() => setSinCopiar(new Set())}>Copiar todos</Button>
                  )}
                </div>
                <ul className="max-h-[28rem] divide-y divide-border overflow-y-auto">
                  {vista.grupos.map((grupo) => {
                    const marcado = grupo.copia && !sinCopiar.has(grupo.id)
                    return (
                      <li key={grupo.id}>
                        <label className={`flex items-center gap-3 px-4 py-2.5 text-sm ${grupo.copia ? 'cursor-pointer hover:bg-muted/50' : ''}`}>
                          <input type="checkbox" disabled={!grupo.copia} checked={Boolean(marcado)}
                            onChange={() => alternarGrupo(grupo.id)} aria-label={`Copiar ${grupo.nombre}`}
                            className="size-4 shrink-0 accent-[var(--primary)]" />
                          <span className="min-w-0 flex-1">
                            <span className="font-medium text-foreground">{grupo.nombre}</span>
                            <span className="text-muted-foreground"> · {grupo.carrera?.codigo || grupo.carrera?.nombre} · {grupo.semestre}°
                              {grupo.modalidad === 'MIXTO' && ` · ${ETIQUETA_MODALIDAD.MIXTO}`} · {plural(grupo.alumnos, 'alumno')}</span>
                          </span>
                          <span className="shrink-0 text-right text-muted-foreground">
                            {grupo.copia
                              ? (marcado
                                  ? <>→ <span className="font-medium text-foreground">{grupo.copia.nombre}</span> ({grupo.copia.semestre}°){grupo.copia.existente && ' ya existe'}</>
                                  : 'No se copia')
                              : MOTIVO_SIN_COPIA[grupo.motivoSinCopia] ?? 'No se copia'}
                          </span>
                        </label>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </section>

          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
            <Button variant="destructive" onClick={() => setConfirmando(true)}>
              Cerrar {vista.clave} y abrir {vista.siguiente}
            </Button>
            <span className="text-sm text-muted-foreground">No se puede deshacer.</span>
          </div>

          {vista.historial.length > 0 && (
            <section aria-labelledby="cerrados" className="space-y-2">
              <h2 id="cerrados" className="text-sm font-semibold text-foreground">Periodos cerrados</h2>
              <ul className="text-sm text-muted-foreground">
                {vista.historial.map((periodo) => (
                  <li key={periodo.clave}>
                    {periodo.etiqueta} ({periodo.clave}){periodo.cerradoEn && ` · cerrado el ${fechaLarga(periodo.cerradoEn)}`}
                  </li>
                ))}
              </ul>
              <Link to="/periodos-anteriores" className="text-sm font-medium text-primary-ink underline-offset-4 hover:underline">Consultar periodos anteriores</Link>
            </section>
          )}

          <Modal open={confirmando} busy={cerrando} initialFocus={campoClave}
            onClose={() => { setConfirmando(false); setClaveEscrita('') }}
            title={`¿Cerrar ${vista.clave}?`}
            description={`Se archivan ${plural(vista.grupos.length, 'grupo')}, ${plural(vista.alumnos.promovidos, 'alumno sube', 'alumnos suben')} de semestre y ${vista.siguiente} queda como periodo en curso para todos. No se puede deshacer.`}>
            <form onSubmit={(e) => { e.preventDefault(); if (claveEscrita.trim().toUpperCase() === vista.clave) cerrar() }} className="space-y-4">
              <label className="block text-sm text-foreground">
                Escribe <span className="font-semibold">{vista.clave}</span> para confirmar
                <input ref={campoClave} value={claveEscrita} onChange={(e) => setClaveEscrita(e.target.value)}
                  autoComplete="off" spellCheck={false}
                  className="mt-1.5 block w-full rounded-xl border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm" />
              </label>
              <div className="flex flex-wrap justify-end gap-3">
                <Button type="button" variant="outline" disabled={cerrando} onClick={() => { setConfirmando(false); setClaveEscrita('') }}>Cancelar</Button>
                <Button type="submit" variant="destructive" disabled={cerrando || claveEscrita.trim().toUpperCase() !== vista.clave}>
                  {cerrando ? 'Cerrando…' : `Cerrar ${vista.clave}`}
                </Button>
              </div>
            </form>
          </Modal>
        </>
      )}
    </div>
  )
}
