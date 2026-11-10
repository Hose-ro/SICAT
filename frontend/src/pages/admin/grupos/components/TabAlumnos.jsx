import { Button } from '@/components/ui/button'
import { useState } from 'react'
import SexoBadge from '../../../../components/SexoBadge'
import ModalCodigoAcceso from '../../../../components/auth/ModalCodigoAcceso'
import { useGrupoStore } from '../../../../store/grupoStore'

const fechaActivacion = (fecha) =>
  new Date(fecha).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })

export default function TabAlumnos({ grupo, onAgregarClick, onImportarClick, onCodigosClick }) {
  const { quitarAlumno, seleccionarGrupo } = useGrupoStore()
  const [confirmId, setConfirmId] = useState(null)
  const [loading, setLoading] = useState(false)
  const [alumnoCodigo, setAlumnoCodigo] = useState(null)
  const [soloSinActivar, setSoloSinActivar] = useState(false)

  const handleQuitar = async (alumnoId) => {
    setLoading(true)
    try {
      await quitarAlumno(grupo.id, alumnoId)
    } finally {
      setLoading(false)
      setConfirmId(null)
    }
  }

  const alumnos = grupo?.alumnos ?? []
  const sinActivar = alumnos.filter((a) => !a.activadoAt).length
  // Si ya no queda nadie sin activar, el filtro se suelta solo.
  const filtrando = soloSinActivar && sinActivar > 0
  const visibles = filtrando ? alumnos.filter((a) => !a.activadoAt) : alumnos

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {alumnos.length} alumno(s)
          {alumnos.length > 0 && (
            sinActivar > 0 ? (
              <span className="font-medium text-warning-foreground">
                {' '}· {alumnos.length - sinActivar} de {alumnos.length} activaron su cuenta
              </span>
            ) : (
              <span> · todos activaron su cuenta</span>
            )
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={onImportarClick} className="px-4 py-2 text-sm">
            Importar lista (Excel)
          </Button>
          <Button variant="outline" onClick={onCodigosClick} disabled={alumnos.length === 0} className="px-4 py-2 text-sm">
            Códigos de activación
          </Button>
          <Button variant="default"
            onClick={onAgregarClick}
            className="px-4 py-2 text-sm"
          >
            + Agregar alumnos
          </Button>
        </div>
      </div>

      {sinActivar > 0 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar alumnos por cuenta">
          {[
            { valor: false, texto: `Todos (${alumnos.length})` },
            { valor: true, texto: `Sin activar (${sinActivar})` },
          ].map((opcion) => (
            <Button variant="ghost"
              key={opcion.texto}
              aria-pressed={filtrando === opcion.valor}
              onClick={() => setSoloSinActivar(opcion.valor)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium transition ${filtrando === opcion.valor ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground border border-border hover:border-border"}`}
            >
              {opcion.texto}
            </Button>
          ))}
        </div>
      )}

      {alumnos.length === 0 ? (
        <p className="text-sm text-muted-foreground py-8 text-center">No hay alumnos asignados</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border" tabIndex={0} role="region" aria-label="Alumnos del grupo">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-background text-xs text-muted-foreground uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3 text-left">Número de control</th>
                <th className="px-4 py-3 text-left">Nombre</th>
                <th className="px-4 py-3 text-left">Sexo</th>
                <th className="px-4 py-3 text-left">Email</th>
                <th className="px-4 py-3 text-left">Cuenta</th>
                <th className="px-4 py-3 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visibles.map((a) => (
                <tr key={a.id} className="hover:bg-background">
                  <td className="px-4 py-3 font-mono text-muted-foreground">{a.numeroControl ?? '—'}</td>
                  <td className="px-4 py-3 font-medium text-foreground">{a.nombre}</td>
                  <td className="px-4 py-3">
                    {a.sexo ? <SexoBadge sexo={a.sexo} /> : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{a.email ?? '—'}</td>
                  <td className="px-4 py-3">
                    {a.activadoAt ? (
                      <span className="text-xs text-muted-foreground">Activa desde {fechaActivacion(a.activadoAt)}</span>
                    ) : (
                      <span className="rounded-full bg-warning/22 px-2 py-0.5 text-xs font-medium text-warning-foreground">Sin activar</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {confirmId === a.id ? (
                      <span className="flex flex-wrap justify-end gap-2">
                        <Button variant="destructive"
                          onClick={() => handleQuitar(a.id)}
                          disabled={loading}
                          className="text-xs px-3 py-1 disabled:opacity-50"
                        >
                          Confirmar
                        </Button>
                        <Button variant="ghost"
                          onClick={() => setConfirmId(null)}
                          className="text-xs text-muted-foreground hover:text-foreground px-2"
                        >
                          Cancelar
                        </Button>
                      </span>
                    ) : (
                      <span className="flex flex-wrap justify-end gap-2">
                        <Button variant="outline"
                          onClick={() => setAlumnoCodigo(a)}
                          aria-label={`Código de acceso de ${a.nombre}`}
                          className="text-xs"
                        >
                          Código de acceso
                        </Button>
                        <Button variant="destructive"
                          onClick={() => setConfirmId(a.id)}
                          className="text-xs"
                        >
                          Quitar
                        </Button>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {alumnoCodigo && (
        <ModalCodigoAcceso
          alumno={alumnoCodigo}
          grupo={grupo}
          onClose={() => setAlumnoCodigo(null)}
          onGenerado={() => seleccionarGrupo(grupo.id)}
        />
      )}
    </div>
  )
}
