import { Button } from '@/components/ui/button'
import Modal from '@/components/Modal'
import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useGrupoStore } from '../../../store/grupoStore'
import TabAlumnos from './components/TabAlumnos'
import TabMaterias from './components/TabMaterias'
import TabHorario from './components/TabHorario'
import ModalAsignarAlumnos from './components/ModalAsignarAlumnos'
import ModalAgregarMaterias from './components/ModalAgregarMaterias'
import FormEditarGrupo from './components/FormEditarGrupo'
import ModalCodigosActivacion from '@/components/auth/ModalCodigosActivacion'
import AgregarAlumnosGrupoModal from '../../docente/components/AgregarAlumnosGrupoModal'

export default function GrupoDetalle() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { grupoActivo, loading, error, seleccionarGrupo, eliminarGrupo, clearError } = useGrupoStore()

  const [tab, setTab] = useState('alumnos')
  const [modalAlumnos, setModalAlumnos] = useState(false)
  const [modalImportar, setModalImportar] = useState(false)
  const [modalCodigos, setModalCodigos] = useState(false)
  const [modalMaterias, setModalMaterias] = useState(false)
  const [modalEditar, setModalEditar] = useState(false)
  const [confirmEliminar, setConfirmEliminar] = useState(false)

  useEffect(() => { seleccionarGrupo(Number(id)) }, [id, seleccionarGrupo])

  const [eliminando, setEliminando] = useState(false)

  const handleEliminar = async () => {
    setEliminando(true)
    try {
      await eliminarGrupo(Number(id))
      navigate('/admin/grupos')
    } catch {
      // El store deja el mensaje: el grupo sigue abierto para reintentar.
      setConfirmEliminar(false)
    } finally {
      setEliminando(false)
    }
  }

  // Al pasar de un grupo a otro, el store aún guarda el anterior: no se muestra.
  if (grupoActivo?.id !== Number(id)) {
    return <p role="status" className="text-sm text-muted-foreground p-6">{!loading && error ? 'Grupo no encontrado.' : 'Cargando...'}</p>
  }

  const tabs = [
    { key: 'alumnos', label: `Alumnos (${grupoActivo.alumnos?.length ?? 0})` },
    { key: 'materias', label: `Materias (${grupoActivo.materias?.length ?? 0})` },
    { key: 'horario', label: 'Horario' },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start gap-4">
        <Button variant="ghost"
          onClick={() => navigate('/admin/grupos')}
          className="text-muted-foreground hover:text-muted-foreground text-xl mt-1"
        >
          ←
        </Button>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-foreground">{grupoActivo.nombre}</h1>
            <span className="text-sm bg-accent text-primary-ink px-2.5 py-1 rounded-full font-medium">
              Sem. {grupoActivo.semestre}
            </span>
            <span className="text-xs text-muted-foreground">{grupoActivo.periodo}</span>
            {grupoActivo.modalidad === 'MIXTO' && (
              <span className="text-xs bg-primary/10 text-primary-ink px-2.5 py-1 rounded-full font-medium">
                Mixto
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">{grupoActivo.carrera?.nombre}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline"
            onClick={() => setModalEditar(true)}
            className="text-xs border px-3 py-1.5"
          >
            Editar
          </Button>
          <Button variant="destructive"
            onClick={() => setConfirmEliminar(true)}
            className="text-xs border px-3 py-1.5"
          >
            Eliminar
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="bg-destructive/18 border border-destructive/45 rounded-lg px-4 py-3 text-sm text-destructive-foreground flex items-center justify-between">
          <span>{error}</span>
          <Button variant="ghost" size="icon-sm" onClick={clearError} aria-label="Cerrar aviso" className="ml-4 shrink-0 text-destructive-foreground">✕</Button>
        </div>
      )}

      {/* Tabs */}
      <div className="overflow-x-auto pb-1">
        <div className="flex w-max gap-1 rounded-xl bg-muted p-1">
          {tabs.map((t) => (
            <Button variant="ghost"
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`shrink-0 rounded-lg px-4 py-2 text-sm font-medium transition ${
                tab === t.key
                  ? "bg-card text-primary-ink shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t.label}
            </Button>
          ))}
        </div>
      </div>

      {/* Contenido del tab */}
      <div>
        {tab === 'alumnos' && (
          <TabAlumnos
            grupo={grupoActivo}
            onAgregarClick={() => setModalAlumnos(true)}
            onImportarClick={() => setModalImportar(true)}
            onCodigosClick={() => setModalCodigos(true)}
          />
        )}
        {tab === 'materias' && (
          <TabMaterias grupo={grupoActivo} onAgregarClick={() => setModalMaterias(true)} />
        )}
        {tab === 'horario' && <TabHorario grupo={grupoActivo} />}
      </div>

      {/* Modales */}
      <ModalAsignarAlumnos
        open={modalAlumnos}
        onClose={() => setModalAlumnos(false)}
        grupo={grupoActivo}
      />
      {modalImportar && (
        <AgregarAlumnosGrupoModal
          admin
          grupo={grupoActivo}
          onClose={() => {
            setModalImportar(false)
            seleccionarGrupo(Number(id))
          }}
          onListo={async () => {
            setModalImportar(false)
            await seleccionarGrupo(Number(id))
          }}
        />
      )}
      {modalCodigos && (
        <ModalCodigosActivacion grupo={grupoActivo} onClose={() => setModalCodigos(false)} />
      )}
      <ModalAgregarMaterias
        open={modalMaterias}
        onClose={() => setModalMaterias(false)}
        grupo={grupoActivo}
      />
      <FormEditarGrupo
        open={modalEditar}
        onClose={() => setModalEditar(false)}
        grupo={grupoActivo}
      />

      {/* Confirm eliminar */}
      {confirmEliminar && (
        <Modal open onClose={() => setConfirmEliminar(false)} title="¿Eliminar grupo?" busy={eliminando}>
            
            <p className="text-sm text-muted-foreground">
              El grupo <strong>{grupoActivo.nombre}</strong> se borrará definitivamente junto con su horario. Esta acción no se puede deshacer.
            </p>
            <p className="text-sm text-muted-foreground">
              Sus alumnos quedan sin grupo y el historial académico se conserva: las clases, tareas y calificaciones siguen registradas en cada materia.
            </p>
            <div className="flex gap-2">
              <Button variant="outline"
                onClick={() => setConfirmEliminar(false)}
                className="flex-1 border py-2 text-sm"
              >
                Cancelar
              </Button>
              <Button variant="destructive"
                onClick={handleEliminar}
                disabled={eliminando}
                className="flex-1 py-2 text-sm disabled:opacity-50"
              >
                {eliminando ? 'Eliminando...' : 'Eliminar'}
              </Button>
            </div>
          </Modal>
      )}
    </div>
  )
}
