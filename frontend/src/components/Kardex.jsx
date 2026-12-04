import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import api from '@/api/axios'
import { Button } from '@/components/ui/button'
import { descargarArchivo, mensajeDeBlob } from '@/lib/descargas'
import { notify } from '@/lib/feedback'

const plural = (n, uno, varios = `${uno}s`) => `${n} ${n === 1 ? uno : varios}`

const NIVEL = {
  EXCELENTE: 'Excelente',
  NOTABLE: 'Notable',
  BUENO: 'Bueno',
  SUFICIENTE: 'Suficiente',
  INSUFICIENTE: 'Insuficiente',
}

/** Acreditada / No acreditada / Pendiente, en el mismo binario que el resto de SICAT. */
export function Resultado({ resultado }) {
  if (!resultado) return <span className="text-sm text-muted-foreground">Sin acta de cierre</span>
  if (resultado.estado === 'ACREDITADO') {
    return (
      <span className="text-sm">
        <span className="font-semibold text-success-foreground">Acreditada · {resultado.final}</span>
        {resultado.nivel && <span className="text-muted-foreground"> · {NIVEL[resultado.nivel]}</span>}
      </span>
    )
  }
  if (resultado.estado === 'NO_ACREDITADO')
    return <span className="text-sm font-semibold text-destructive-foreground">No acreditada</span>
  return <span className="text-sm text-muted-foreground">Pendiente de segunda oportunidad</span>
}

/** Materias de un periodo cerrado con su resultado y asistencia. */
export function MateriasAlumno({ materias, vacio = 'No tuviste materias inscritas en este periodo.' }) {
  if (!materias.length) return <p className="text-sm text-muted-foreground">{vacio}</p>
  return (
    <ul className="space-y-3">
      {materias.map((item) => (
        <li key={`${item.materia.id}-${item.grupo?.id ?? 'sin-grupo'}`}
          className="rounded-[var(--radius-item)] border border-border bg-card p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="font-semibold text-foreground">{item.materia.nombre}</p>
            <Resultado resultado={item.resultado} />
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {[item.grupo?.nombre, item.docente].filter(Boolean).join(' · ') || item.materia.clave}
          </p>
          {item.asistencia.clases > 0 && (
            <p className="mt-2 text-sm text-muted-foreground">
              {plural(item.asistencia.clases, 'clase')}, {plural(item.asistencia.faltas, 'falta')}
            </p>
          )}
        </li>
      ))}
    </ul>
  )
}

/** Historial académico: resumen y todas las materias de los periodos cerrados, del más reciente al más antiguo. */
export default function Kardex({ datos, propio = true }) {
  const { resumen, periodos } = datos
  if (!periodos.length)
    return (
      <p className="text-sm text-muted-foreground">
        {propio ? 'Todavía no tienes materias en periodos cerrados.' : 'El alumno todavía no tiene materias en periodos cerrados.'}
      </p>
    )
  const cifras = [
    ['Promedio', resumen.promedio ?? '—'],
    ['Acreditadas', resumen.acreditadas],
    ['No acreditadas', resumen.noAcreditadas],
    ['Cursadas', resumen.cursadas],
  ]
  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cifras.map(([etiqueta, valor]) => (
          <div key={etiqueta} className="rounded-[var(--radius-item)] border border-border bg-card px-4 py-3">
            <dt className="text-xs text-muted-foreground">{etiqueta}</dt>
            <dd className="mt-0.5 text-xl font-semibold tabular-nums text-foreground">{valor}</dd>
          </div>
        ))}
      </dl>
      <p className="-mt-3 text-xs text-muted-foreground">El promedio sólo cuenta materias acreditadas.</p>
      {periodos.map((periodo) => (
        <section key={periodo.clave} aria-labelledby={`kardex-${periodo.clave}`}>
          <h2 id={`kardex-${periodo.clave}`} className="mb-3 flex flex-wrap items-baseline gap-x-2 text-sm">
            {periodo.semestre && <span className="font-semibold text-foreground">{periodo.semestre}.º semestre</span>}
            <span className={periodo.semestre ? 'text-muted-foreground' : 'font-semibold text-foreground'}>{periodo.etiqueta}</span>
          </h2>
          <MateriasAlumno materias={periodo.materias} />
        </section>
      ))}
    </div>
  )
}

/** Descarga el historial académico en PDF con el formato institucional (lo arma el backend). */
export function DescargarKardex({ alumnoId, size = 'sm' }) {
  const [descargando, setDescargando] = useState(false)
  const descargar = async () => {
    setDescargando(true)
    try {
      const { data } = await api.get(alumnoId ? `/periodos/kardex/${alumnoId}/pdf` : '/periodos/kardex/pdf', { responseType: 'blob' })
      descargarArchivo(data, 'historial-academico.pdf')
    } catch (error) {
      notify((await mensajeDeBlob(error.response?.data)) || 'No se pudo descargar el historial académico.', 'error')
    } finally {
      setDescargando(false)
    }
  }
  return (
    <Button variant="outline" size={size} type="button" onClick={descargar} disabled={descargando}>
      <Download aria-hidden="true" />
      {descargando ? 'Preparando PDF…' : 'Descargar PDF'}
    </Button>
  )
}

/** Historial académico de un alumno (jefatura y Admin); se carga sólo si se pide. */
export function KardexAlumno({ alumnoId }) {
  const [abierto, setAbierto] = useState(false)
  const [estado, setEstado] = useState({ datos: null, error: '' })
  useEffect(() => {
    if (!abierto) return undefined
    let vigente = true
    api.get(`/periodos/kardex/${alumnoId}`)
      .then((res) => { if (vigente) setEstado({ datos: res.data, error: '' }) })
      .catch((err) => { if (vigente) setEstado({ datos: null, error: err.response?.data?.message || 'No se pudo cargar el historial académico.' }) })
    return () => { vigente = false }
  }, [abierto, alumnoId])

  return (
    <section aria-labelledby="kardex-alumno" className="border-t border-border pt-4">
      <div className="flex items-center justify-between gap-3">
        <h3 id="kardex-alumno" className="text-sm font-semibold text-foreground">Historial académico</h3>
        <div className="flex flex-wrap gap-2">
          {!abierto && <Button variant="outline" size="sm" onClick={() => setAbierto(true)}>Ver historial</Button>}
          <DescargarKardex alumnoId={alumnoId} />
        </div>
      </div>
      {abierto && (
        <div className="mt-3">
          {estado.error ? <p role="alert" className="text-sm text-destructive-foreground">{estado.error}</p>
            : !estado.datos ? <div className="h-24 animate-pulse rounded-[var(--radius-item)] bg-muted" aria-busy="true" />
            : <Kardex datos={estado.datos} propio={false} />}
        </div>
      )}
    </section>
  )
}
