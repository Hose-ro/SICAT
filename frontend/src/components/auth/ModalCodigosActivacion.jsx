import { Button } from '@/components/ui/button'
import { useEffect, useState } from 'react'
import { FileSpreadsheet, FileText, KeyRound, Mail, Printer } from 'lucide-react'
import Modal from '@/components/Modal'
import { generarCodigosActivacionPdf } from '@/lib/codigosActivacionPdf'
import api from '@/api/axios'

function mensajeError(error, fallback) {
  const message = error?.response?.data?.message
  return Array.isArray(message) ? message.join('. ') : message || fallback
}

const escaparHtml = (texto) =>
  String(texto ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

const nombreArchivo = (grupo) => `codigos-activacion-${grupo.nombre.replace(/\s+/g, '-').toLowerCase()}`

async function descargarExcel(grupo, alumnos) {
  const XLSX = await import('xlsx')
  const hoja = XLSX.utils.aoa_to_sheet([
    ['Número de control', 'Nombre', 'Código de activación'],
    ...alumnos.map((a) => [a.numeroControl ?? '', a.nombre, a.codigo]),
  ])
  hoja['!cols'] = [{ wch: 18 }, { wch: 40 }, { wch: 22 }]
  const libro = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(libro, hoja, 'Códigos')
  XLSX.writeFile(libro, `${nombreArchivo(grupo)}.xlsx`)
}

/** Una hoja con un recorte por alumno, para repartir en papel. */
function imprimir(grupo, alumnos, vigenciaDias) {
  const ventana = window.open('', '_blank', 'width=900,height=700')
  if (!ventana) return false
  const tarjetas = alumnos.map((a) => `
    <div class="tarjeta">
      <p class="nombre">${escaparHtml(a.nombre)}</p>
      <p>Número de control: <strong>${escaparHtml(a.numeroControl ?? '—')}</strong></p>
      <p>Código: <strong class="codigo">${escaparHtml(a.codigo)}</strong></p>
      <p class="ayuda">Entra a SICAT → "Activa tu cuenta con tu código". Vigente ${vigenciaDias} días, un solo uso.</p>
    </div>`).join('')
  ventana.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8">
    <title>Códigos de activación · ${escaparHtml(grupo.nombre)}</title>
    <style>
      body { font-family: system-ui, sans-serif; margin: 24px; color: #111; }
      h1 { font-size: 18px; margin: 0 0 16px; }
      .rejilla { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
      .tarjeta { border: 1px dashed #888; border-radius: 8px; padding: 12px; break-inside: avoid; }
      .tarjeta p { margin: 4px 0; font-size: 13px; }
      .nombre { font-weight: 600; font-size: 14px; }
      .codigo { font-family: ui-monospace, monospace; font-size: 16px; letter-spacing: 2px; }
      .ayuda { color: #555; font-size: 11px; }
    </style></head><body>
    <h1>Códigos de activación · Grupo ${escaparHtml(grupo.nombre)}</h1>
    <div class="rejilla">${tarjetas}</div>
    </body></html>`)
  ventana.document.close()
  ventana.focus()
  ventana.print()
  return true
}

const MOTIVOS = {
  SIN_CORREO: 'Sin correo institucional',
  ENVIO_FALLIDO: 'No se pudo enviar',
}

function tieneCorreoValido(alumno, dominio) {
  const email = alumno.email?.trim().toLowerCase()
  if (!email) return false
  return dominio ? email.endsWith(`@${dominio}`) : true
}

function Opcion({ name, checked, disabled, onChange, titulo, children }) {
  return (
    <label
      className={`flex items-start gap-3 rounded-xl border p-3 ${
        checked ? 'border-primary bg-primary/10' : 'border-border'
      } ${disabled ? 'opacity-60' : 'cursor-pointer'}`}
    >
      <input type="radio" name={name} className="mt-1" checked={checked} disabled={disabled} onChange={onChange} />
      <span className="text-sm">
        <span className="block font-medium text-foreground">{titulo}</span>
        <span className="text-muted-foreground">{children}</span>
      </span>
    </label>
  )
}

/**
 * Genera los códigos con los que los alumnos del grupo activan su cuenta y
 * decide cómo llegan: en persona (PDF/Excel para repartir) o, si SICAT tiene
 * correo configurado, a su correo institucional. Sólo se guardan cifrados,
 * así que ésta es la única vez que se ven.
 *
 * El docente sólo los genera para quienes no han activado; reemplazar el
 * código de una cuenta en uso (olvido de contraseña) lo hace la administración.
 */
export default function ModalCodigosActivacion({ grupo, onClose, docente = false, onGenerado }) {
  // Los externos (de otro grupo, sólo en la materia del docente) reciben su
  // código desde su propio grupo.
  const delGrupo = (grupo.alumnos ?? []).filter((a) => !a.externo)
  const pendientesLista = delGrupo.filter((a) => !a.activadoAt)
  const pendientes = pendientesLista.length
  const [todos, setTodos] = useState(!docente && pendientes === 0)
  const [entrega, setEntrega] = useState('PERSONA')
  const [opciones, setOpciones] = useState({ correo: false, dominio: null })
  const [resultado, setResultado] = useState(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let activo = true
    api
      .get('/grupos/codigos-activacion/opciones')
      .then(({ data }) => {
        if (activo) setOpciones({ correo: Boolean(data?.correo), dominio: data?.dominio ?? null })
      })
      .catch(() => {})
    return () => {
      activo = false
    }
  }, [])

  const destinatarios = todos ? delGrupo : pendientesLista
  const conCorreo = destinatarios.filter((a) => tieneCorreoValido(a, opciones.dominio)).length
  const sinNadie = destinatarios.length === 0

  const generar = async () => {
    setCargando(true)
    setError('')
    try {
      const { data } = docente
        ? await api.post(`/grupos/mis-grupos/${grupo.id}/codigos-activacion`, { entrega })
        : await api.post(`/grupos/${grupo.id}/codigos-activacion`, { todos, entrega })
      setResultado(data)
      onGenerado?.(data)
    } catch (err) {
      setError(mensajeError(err, 'No se pudieron generar los códigos'))
    } finally {
      setCargando(false)
    }
  }

  const alumnos = resultado?.alumnos ?? []
  const porCorreo = resultado?.entrega === 'CORREO'
  const correoTexto = opciones.dominio ? `@${opciones.dominio}` : 'institucional'

  return (
    <Modal
      open
      onClose={onClose}
      busy={cargando}
      wide={alumnos.length > 0}
      title={`Códigos de activación · ${grupo.nombre}`}
    >
      {!resultado ? (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Cada alumno activa su cuenta con su número de control y un código de un solo uso.
          </p>

          {docente ? (
            <p className="rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm text-foreground">
              {pendientes === 0
                ? 'Todo tu grupo ya activó su cuenta.'
                : `Para ${pendientes === 1 ? 'el alumno que no ha' : `los ${pendientes} alumnos que no han`} activado su cuenta.`}{' '}
              <span className="text-muted-foreground">
                Si alguien ya activó y olvidó su contraseña, la administración le genera un código nuevo.
              </span>
            </p>
          ) : (
            <fieldset className="space-y-2">
              <legend className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">¿Para quién?</legend>
              <Opcion name="destino" checked={!todos} disabled={pendientes === 0} onChange={() => setTodos(false)} titulo={`Sólo quienes no han activado (${pendientes})`}>
                Lo normal al cargar un grupo nuevo.
              </Opcion>
              <Opcion name="destino" checked={todos} onChange={() => setTodos(true)} titulo={`Todo el grupo (${delGrupo.length})`}>
                También sirve para quien olvidó su contraseña: el código nuevo reemplaza al anterior.
              </Opcion>
            </fieldset>
          )}

          {!sinNadie && (
            <fieldset className="space-y-2">
              <legend className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">¿Cómo se entregan?</legend>
              <Opcion name="entrega" checked={entrega === 'PERSONA'} onChange={() => setEntrega('PERSONA')} titulo="En persona">
                Descargas los códigos en PDF o Excel, o los imprimes para repartirlos. Se ven una sola vez.
              </Opcion>
              <Opcion
                name="entrega"
                checked={entrega === 'CORREO'}
                disabled={!opciones.correo}
                onChange={() => setEntrega('CORREO')}
                titulo={`Por correo ${correoTexto}`}
              >
                {opciones.correo
                  ? `Cada alumno lo recibe en su correo (${conCorreo} de ${destinatarios.length} lo tienen registrado). A los demás se los entregas en persona.`
                  : 'No está disponible: el envío por correo no está configurado en SICAT.'}
              </Opcion>
            </fieldset>
          )}

          {error && <p role="alert" className="text-sm text-destructive-foreground">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" type="button" onClick={onClose}>Cancelar</Button>
            <Button type="button" onClick={generar} disabled={cargando || sinNadie}>
              {entrega === 'CORREO' ? <Mail aria-hidden="true" /> : <KeyRound aria-hidden="true" />}
              {cargando
                ? entrega === 'CORREO' ? 'Enviando...' : 'Generando...'
                : entrega === 'CORREO' ? 'Generar y enviar' : 'Generar códigos'}
            </Button>
          </div>
        </div>
      ) : alumnos.length === 0 ? (
        <div className="space-y-4">
          <p role="status" className="text-sm text-foreground">
            {porCorreo
              ? `Se ${resultado.enviados === 1 ? 'envió 1 código' : `enviaron ${resultado.enviados} códigos`} por correo, vigentes ${resultado.vigenciaDias} días. Si alguien no lo recibe, genera uno nuevo para entregárselo en persona.`
              : 'No había alumnos a quienes generarles código.'}
          </p>
          <div className="flex justify-end"><Button type="button" onClick={onClose}>Cerrar</Button></div>
        </div>
      ) : (
        <div className="space-y-4">
          {porCorreo && resultado.enviados > 0 && (
            <p className="rounded-xl border border-success/45 bg-success/18 px-3 py-2 text-sm text-foreground">
              Se {resultado.enviados === 1 ? 'envió 1 código' : `enviaron ${resultado.enviados} códigos`} por correo.
            </p>
          )}
          <p role="status" className="rounded-xl border border-warning/40 bg-warning/18 px-3 py-2 text-sm text-foreground">
            {porCorreo
              ? `${alumnos.length === 1 ? 'A 1 alumno' : `A ${alumnos.length} alumnos`} no se le${alumnos.length === 1 ? '' : 's'} pudo enviar: entrégale${alumnos.length === 1 ? '' : 's'} su código en persona.`
              : `Se generaron ${alumnos.length} código${alumnos.length === 1 ? '' : 's'}, vigentes ${resultado.vigenciaDias} días.`}{' '}
            Descárgalos en Excel o PDF, o imprímelos ahora: al cerrar esta ventana ya no se pueden volver a ver.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() =>
                descargarExcel(grupo, alumnos).catch(() => setError('No se pudo generar el archivo de Excel. Intenta de nuevo.'))
              }
            >
              <FileSpreadsheet aria-hidden="true" />
              Descargar Excel
            </Button>
            <Button
              type="button"
              onClick={() =>
                generarCodigosActivacionPdf({
                  grupo,
                  alumnos,
                  vigenciaDias: resultado.vigenciaDias,
                  nombreArchivo: nombreArchivo(grupo),
                }).catch(() => setError('No se pudo generar el PDF. Intenta de nuevo.'))
              }
            >
              <FileText aria-hidden="true" />
              Descargar PDF
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (!imprimir(grupo, alumnos, resultado.vigenciaDias)) {
                  setError('El navegador bloqueó la ventana de impresión. Permite las ventanas emergentes e intenta de nuevo.')
                }
              }}
            >
              <Printer aria-hidden="true" />
              Imprimir para repartir
            </Button>
          </div>
          {error && <p role="alert" className="text-sm text-destructive-foreground">{error}</p>}
          <div className="max-h-80 overflow-auto rounded-xl border border-border" tabIndex={0} role="region" aria-label="Códigos generados">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-background text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 sm:px-4">No. control</th>
                  <th className="px-3 py-2 sm:px-4">Nombre</th>
                  <th className="px-3 py-2 sm:px-4">Código</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {alumnos.map((a) => (
                  <tr key={a.id}>
                    <td className="px-3 py-2 sm:px-4 font-mono text-muted-foreground">{a.numeroControl ?? '—'}</td>
                    <td className="px-3 py-2 sm:px-4 text-foreground">
                      {a.nombre}
                      {porCorreo && MOTIVOS[a.motivo] && (
                        <span className="block text-xs text-muted-foreground">{MOTIVOS[a.motivo]}</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 sm:px-4 font-mono font-semibold tracking-widest text-foreground">{a.codigo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end"><Button variant="outline" type="button" onClick={onClose}>Cerrar</Button></div>
        </div>
      )}
    </Modal>
  )
}
