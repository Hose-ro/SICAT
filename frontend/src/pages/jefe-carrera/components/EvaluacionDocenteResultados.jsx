import { useEffect, useState } from 'react'
import { FileText } from 'lucide-react'
import api from '@/api/axios'
import { Button } from '@/components/ui/button'
import { descargarArchivo, mensajeDeBlob } from '@/lib/descargas'
import { Aviso, Esqueleto, SeccionTitulo, Vacio } from '../supervision/ui'
import { mensajeError } from '../supervision/useJefatura'

const valor = (n) => (n == null ? '—' : n.toFixed(2))

/** Promedios anónimos de la evaluación docente; con menos de `minimo` respuestas no se muestran. */
export default function EvaluacionDocenteResultados({ j }) {
  const [estado, setEstado] = useState({ datos: null, error: '' })
  const [descarga, setDescarga] = useState({ activa: false, error: '' })

  useEffect(() => {
    let vigente = true
    api.get('/evaluacion-docente/resultados', { params: { carreraId: j.carreraId, periodo: j.periodo } })
      .then(({ data }) => { if (vigente) setEstado({ datos: data, error: '' }) })
      .catch((e) => { if (vigente) setEstado({ datos: null, error: mensajeError(e, 'No se pudieron cargar los resultados de la evaluación docente.') }) })
    return () => { vigente = false }
  }, [j.carreraId, j.periodo])

  const pdf = async () => {
    setDescarga({ activa: true, error: '' })
    try {
      const archivo = await api.get('/evaluacion-docente/resultados/pdf', {
        params: { carreraId: j.carreraId, periodo: j.periodo }, responseType: 'blob',
      })
      descargarArchivo(archivo.data, `SICAT_evaluacion-docente_${j.periodo}.pdf`)
      setDescarga({ activa: false, error: '' })
    } catch (e) {
      setDescarga({ activa: false, error: (await mensajeDeBlob(e.response?.data)) ?? 'No se pudo descargar el PDF.' })
    }
  }

  if (estado.error) return <Aviso tono="error" titulo={estado.error} />
  if (!estado.datos) return <div className="mt-6"><Esqueleto /></div>
  const { docentes, minimo } = estado.datos

  return (
    <section className="mt-6 space-y-4" aria-labelledby="evaluacion-docente">
      <SeccionTitulo id="evaluacion-docente" titulo="Evaluación docente"
        descripcion={`Promedios de 1 a 5, anónimos. Con menos de ${minimo} respuestas no se muestran para proteger a quien respondió.`}
        accion={docentes.length > 0 && (
          <Button type="button" variant="outline" onClick={pdf} disabled={descarga.activa}>
            <FileText aria-hidden="true" />{descarga.activa ? 'Preparando…' : 'Descargar PDF'}
          </Button>
        )} />
      {descarga.error && <Aviso tono="error" titulo={descarga.error} />}
      {!docentes.length ? (
        <Vacio titulo="Sin respuestas en este periodo">Los alumnos evalúan a sus docentes en las últimas cuatro semanas del semestre.</Vacio>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-card)] border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="p-3 font-medium">Docente · materia y grupo</th>
                <th scope="col" className="p-3 text-right font-medium">Respuestas</th>
                <th scope="col" className="p-3 text-right font-medium">Promedio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {docentes.flatMap((d) => [
                <tr key={`d${d.docente.id}`}>
                  <th scope="row" className="p-3 text-left font-semibold text-foreground">{d.docente.nombre}</th>
                  <td className="p-3 text-right tabular-nums">{d.respuestas}</td>
                  <td className="p-3 text-right font-semibold tabular-nums">{valor(d.promedio)}</td>
                </tr>,
                ...d.grupos.map((g) => (
                  <tr key={`d${d.docente.id}-${g.materia}-${g.grupo}`} className="text-muted-foreground">
                    <td className="p-3 pl-6">{g.materia} · {g.grupo}</td>
                    <td className="p-3 text-right tabular-nums">{g.respuestas}</td>
                    <td className="p-3 text-right tabular-nums">{valor(g.promedio)}</td>
                  </tr>
                )),
              ])}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
