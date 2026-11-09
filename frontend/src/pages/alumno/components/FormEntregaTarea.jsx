import { Button } from '@/components/ui/button'
import { useMemo, useState } from 'react'
import { FileBadge2, Upload } from 'lucide-react'
import api from '../../../api/axios'
import { useTareaStore } from '../../../store/tareaStore'

import TaskNotice from '../../../components/TaskNotice'
import { mergeTaskFiles, taskError, taskFileUrl } from '../../../lib/tareas'

function getAcceptByTaskType(tipoEntrega) {
  if (tipoEntrega === 'FIRMA') return '.png,.jpg,.jpeg,.webp'
  return '.pdf,.doc,.docx,.png,.jpg,.jpeg,.webp'
}

export default function FormEntregaTarea({ tarea, miEntrega, puedeEditar, onSuccess }) {
  const { entregar, editarMiEntrega } = useTareaStore()
  const [comentario, setComentario] = useState(miEntrega?.comentarioAlumno || '')
  const [archivos, setArchivos] = useState([])
  const [removeIds, setRemoveIds] = useState([])
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [saving, setSaving] = useState(false)

  const existingFiles = miEntrega?.archivos || []
  const isEditable = Boolean(puedeEditar)
  const buttonLabel = miEntrega ? 'Actualizar entrega' : 'Enviar entrega'

  const summaryText = useMemo(() => {
    if (tarea.tipoEntrega === 'PRESENCIAL') return 'Esta tarea se registra presencialmente por el docente.'
    if (tarea.tipoEntrega === 'FIRMA') return 'Fotos de la firma o evidencia'
    if (tarea.tipoEntrega === 'REVISION_EN_LINEA') return 'Comentario, archivos o ambos'
    return 'PDF, Word o imagen'
  }, [tarea.tipoEntrega])

  const toggleRemove = (id) => {
    setRemoveIds((prev) => prev.includes(id)
      ? prev.filter((value) => value !== id)
      : [...prev, id])
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!isEditable || saving) return
    setError('')
    setSuccess('')
    const remaining = existingFiles.filter((file) => !removeIds.includes(file.id)).length + archivos.length
    if (!remaining && (tarea.tipoEntrega !== 'REVISION_EN_LINEA' || !comentario.trim())) {
      setError(tarea.tipoEntrega === 'REVISION_EN_LINEA' ? 'Escribe un comentario o adjunta un archivo antes de enviar.' : 'Adjunta al menos un archivo antes de enviar.')
      return
    }
    setSaving(true)
    try {
      const payload = {
        comentario,
        removerArchivoIds: removeIds,
      }
      if (miEntrega) await editarMiEntrega(tarea.id, payload, archivos)
      else await entregar(tarea.id, payload, archivos)
      setSuccess('Tu entrega se guardó correctamente.')
      await onSuccess?.()
      setArchivos([])
      setRemoveIds([])
    } catch (error) {
      setError(taskError(error, 'No fue posible enviar la tarea. Tus archivos siguen seleccionados.'))
    } finally {
      setSaving(false)
    }
  }

  if (tarea.tipoEntrega === 'PRESENCIAL') {
    return (
      <p className="rounded-[var(--radius-item)] bg-muted/60 px-4 py-3 text-sm text-muted-foreground">{summaryText}</p>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <TaskNotice error={error} success={success} />

      {existingFiles.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">Archivos actuales</p>
          {existingFiles.map((file) => (
            <div key={file.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-item)] border border-border px-4 py-3 text-sm text-muted-foreground">
              <a href={taskFileUrl(file.url, api.defaults.baseURL)} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-2 font-medium text-foreground hover:text-primary-ink">
                <FileBadge2 className="h-4 w-4" aria-hidden="true" />
                {file.nombre}
              </a>
              {isEditable && (
                <label className="flex min-h-9 cursor-pointer items-center gap-2">Quitar al enviar<input
                  type="checkbox"
                  disabled={saving}
                  checked={removeIds.includes(file.id)}
                  onChange={() => toggleRemove(file.id)}
                  className="size-4"
                /></label>
              )}
            </div>
          ))}
        </div>
      )}

      {/* El selector nativo queda oculto: toda la zona abre el diálogo de archivos. */}
      <label className="flex cursor-pointer items-center gap-3 rounded-[var(--radius-item)] border border-dashed border-border px-4 py-4 transition-colors hover:bg-muted/40 focus-within:ring-3 focus-within:ring-ring/40">
        <Upload className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-foreground">Agregar archivos</span>
          <span className="block text-sm text-muted-foreground">{summaryText} · hasta 15 MB cada uno</span>
        </span>
        <input
          type="file"
          multiple
          accept={getAcceptByTaskType(tarea.tipoEntrega)}
          onChange={(event) => {
            try {
              setArchivos(mergeTaskFiles(archivos, Array.from(event.target.files || []), tarea.tipoEntrega === 'FIRMA'))
              setError('')
            } catch (error) { setError(error.message) }
            event.target.value = ''
          }}
          disabled={!isEditable || saving}
          className="sr-only"
        />
      </label>

      {archivos.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">Nuevos archivos</p>
          {archivos.map((file, index) => (
            <div key={`${file.name}-${file.size}`} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-item)] border border-border px-4 py-2 text-sm text-muted-foreground">
              <span className="min-w-0 break-words"><span className="text-foreground">{file.name}</span> · {(file.size / 1024 / 1024).toFixed(2)} MB</span>
              <Button variant="ghost" type="button" disabled={saving} onClick={() => setArchivos((files) => files.filter((_, i) => i !== index))}
                className="h-8 px-2 text-destructive-foreground hover:bg-destructive/18 hover:text-destructive-foreground" aria-label={`Quitar ${file.name}`}>Quitar</Button>
            </div>
          ))}
        </div>
      )}

      <div>
        <label className="mb-1 block text-sm font-medium text-foreground" htmlFor="delivery-comment">Comentario al docente</label>
        <textarea
          id="delivery-comment"
          maxLength={5000}
          value={comentario}
          onChange={(event) => setComentario(event.target.value)}
          rows={4}
          disabled={!isEditable || saving}
          className="w-full rounded-[10px] border border-input bg-background px-3 py-2 text-base text-foreground outline-none transition-[border-color,box-shadow] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-60 sm:text-sm"
          placeholder="Explica tu entrega o agrega contexto adicional"
        />
      </div>

      <Button variant="default"
        type="submit"
        disabled={!isEditable || saving}
        className="w-full px-4 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
      >
        {saving ? 'Guardando...' : buttonLabel}
      </Button>
    </form>
  )
}
