import { useEffect, useState } from 'react'
import { FileSpreadsheet, FileText, History } from 'lucide-react'
import api from '@/api/axios'
import Modal from '@/components/Modal'
import { Button } from '@/components/ui/button'
import { descargarArchivo, mensajeDeBlob } from '@/lib/descargas'
import { notify } from '@/lib/feedback'

const fechaHora = (valor) => new Date(valor).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })
const parametros = (materiaId, grupoId) => ({ materiaId: materiaId || undefined, grupoId: grupoId || undefined })

/** Bitácora de un alumno: quién cambió calificaciones, asistencias y justificantes, y cuándo. Con descarga en PDF o Excel. */
export function ListaCambios({ alumnoId, materiaId, grupoId }) {
  const [estado, setEstado] = useState({ datos: null, error: '' })
  const [descargando, setDescargando] = useState(null)

  useEffect(() => {
    let vigente = true
    api.get(`/bitacora/alumnos/${alumnoId}`, { params: parametros(materiaId, grupoId) })
      .then((res) => { if (vigente) setEstado({ datos: res.data, error: '' }) })
      .catch((err) => { if (vigente) setEstado({ datos: null, error: err.response?.data?.message || 'No se pudo cargar el historial de cambios.' }) })
    return () => { vigente = false }
  }, [alumnoId, materiaId, grupoId])

  const descargar = async (formato) => {
    setDescargando(formato)
    try {
      const { data } = await api.get(`/bitacora/alumnos/${alumnoId}/${formato}`, { params: parametros(materiaId, grupoId), responseType: 'blob' })
      descargarArchivo(data, `historial-cambios.${formato}`)
    } catch (error) {
      notify((await mensajeDeBlob(error.response?.data)) || 'No se pudo descargar el historial de cambios.', 'error')
    } finally {
      setDescargando(null)
    }
  }

  if (estado.error) return <p role="alert" className="text-sm text-destructive-foreground">{estado.error}</p>
  if (!estado.datos) return <div className="h-24 animate-pulse rounded-[var(--radius-item)] bg-muted" aria-busy="true" />
  const { cambios } = estado.datos
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{cambios.length ? `${cambios.length} ${cambios.length === 1 ? 'cambio' : 'cambios'}, del más reciente al más antiguo.` : 'Sin cambios registrados.'}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" type="button" disabled={descargando !== null} onClick={() => descargar('pdf')}>
            <FileText aria-hidden="true" />{descargando === 'pdf' ? 'Preparando PDF…' : 'PDF'}
          </Button>
          <Button variant="outline" size="sm" type="button" disabled={descargando !== null} onClick={() => descargar('xlsx')}>
            <FileSpreadsheet aria-hidden="true" />{descargando === 'xlsx' ? 'Preparando Excel…' : 'Excel'}
          </Button>
        </div>
      </div>
      {cambios.length > 0 && (
        <ul className="max-h-[60vh] divide-y divide-border overflow-y-auto rounded-[var(--radius-item)] border border-border">
          {cambios.map((c) => (
            <li key={c.id} className="space-y-0.5 p-3 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className="font-medium text-foreground">
                  {c.campo}: <span className="text-muted-foreground">{c.antes}</span> → {c.despues}
                </p>
                <time dateTime={c.fecha} className="text-xs tabular-nums text-muted-foreground">{fechaHora(c.fecha)}</time>
              </div>
              <p className="text-xs text-muted-foreground">
                {[materiaId ? null : c.materia, c.tipo, c.contexto, c.usuario].filter(Boolean).join(' · ')}
              </p>
              {c.motivo && <p className="text-xs text-foreground">Motivo: {c.motivo}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Botón «Historial de cambios» del docente: elige un alumno de la materia (y grupo) y ve su bitácora. */
export function BotonHistorialCambios({ materiaId, grupoId, className }) {
  const [abierto, setAbierto] = useState(false)
  const [alumnos, setAlumnos] = useState(null)
  const [alumnoId, setAlumnoId] = useState('')

  useEffect(() => {
    if (!abierto || !materiaId) return undefined
    let vigente = true
    api.get(`/inscripciones/alumnos/${materiaId}`)
      .then(({ data }) => {
        if (!vigente) return
        const delGrupo = grupoId ? data.filter((i) => String(i.grupo?.id) === String(grupoId)) : data
        const lista = (delGrupo.length ? delGrupo : data).map((i) => i.alumno)
        setAlumnos([...new Map(lista.map((a) => [a.id, a])).values()])
      })
      .catch(() => { if (vigente) setAlumnos([]) })
    return () => { vigente = false }
  }, [abierto, materiaId, grupoId])

  const cerrar = () => { setAbierto(false); setAlumnos(null); setAlumnoId('') }

  return (
    <>
      <Button variant="outline" type="button" className={className} disabled={!materiaId}
        title={materiaId ? undefined : 'Elige una materia'} onClick={() => setAbierto(true)}>
        <History aria-hidden="true" />Historial de cambios
      </Button>
      <Modal open={abierto} onClose={cerrar} wide title="Historial de cambios"
        description="Cada alta, cambio o borrado de calificaciones y asistencias del alumno, con quién lo hizo.">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">
          Alumno
          <select value={alumnoId} onChange={(e) => setAlumnoId(e.target.value)} disabled={!alumnos}
            className="h-10 rounded-[10px] border border-input bg-background px-3 text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 sm:text-sm">
            <option value="">{alumnos ? 'Selecciona un alumno' : 'Cargando alumnos…'}</option>
            {alumnos?.map((a) => <option key={a.id} value={a.id}>{a.nombre}{a.numeroControl ? ` · ${a.numeroControl}` : ''}</option>)}
          </select>
        </label>
        {alumnoId
          ? <ListaCambios key={alumnoId} alumnoId={alumnoId} materiaId={materiaId} grupoId={grupoId} />
          : <p className="text-sm text-muted-foreground">Elige un alumno para ver su historial de cambios.</p>}
      </Modal>
    </>
  )
}
