import { Button } from '@/components/ui/button'
import { useEffect, useRef, useState } from 'react'
import Modal from '../../../components/Modal'
import SexoBadge from '../../../components/SexoBadge'
import api from '../../../api/axios'
import { ChevronDown, FileText } from 'lucide-react'
import { generarCodigosActivacionPdf } from '@/lib/codigosActivacionPdf'
import {
  FILA_ALUMNO_VACIA,
  esNumeroControlValido,
  leerListaDeArchivo,
} from '../../../lib/listaAlumnosArchivo'

const FORM_NUEVO = {
  nombre: '',
  numeroControl: '',
  email: '',
  telefono: '',
}

const PESTANAS = [
  { clave: 'existente', etiqueta: 'Alumno de otro grupo' },
  { clave: 'nuevo', etiqueta: 'Crear uno nuevo' },
  { clave: 'importar', etiqueta: 'Importar lista (Excel)' },
]

function mensajeError(error, fallback) {
  const message = error?.response?.data?.message
  if (Array.isArray(message)) return message.join('. ')
  return message || fallback
}

/**
 * Las mismas tres formas de dar de alta alumnos que ya existen en el padrón de
 * una materia, pero apuntando al grupo. Crear e importar arman el padrón del
 * grupo; el alumno que viene de fuera (sin grupo o de otro) entra sólo a la
 * materia del docente, para que no aparezca en las clases de los demás.
 */
export default function AgregarAlumnosGrupoModal({ grupo, onClose, onListo, onGenerarCodigos, admin = false, pestanaInicial = 'existente' }) {
  // El admin sólo carga el padrón por lista; dar de alta uno a uno o buscar
  // existentes ya lo hace desde "Agregar alumnos" y Usuarios.
  const pestanas = admin ? PESTANAS.filter((opcion) => opcion.clave === 'importar') : PESTANAS
  const [pestana, setPestana] = useState(() =>
    admin ? 'importar' : PESTANAS.some((opcion) => opcion.clave === pestanaInicial) ? pestanaInicial : 'existente',
  )
  const [busqueda, setBusqueda] = useState('')
  const [disponibles, setDisponibles] = useState([])
  const [seleccion, setSeleccion] = useState([])
  const misMaterias = grupo.materias ?? []
  const [materiaId, setMateriaId] = useState(misMaterias[0]?.id ?? null)
  const materiaElegida = misMaterias.find((materia) => materia.id === materiaId)
  const [form, setForm] = useState(FORM_NUEVO)
  const [entregaNuevo, setEntregaNuevo] = useState('PERSONA')
  const [correoDisponible, setCorreoDisponible] = useState(null)
  const [creado, setCreado] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  const fileInputRef = useRef(null)
  const [archivoNombre, setArchivoNombre] = useState('')
  const [filasImportar, setFilasImportar] = useState([])
  const [resumenImportacion, setResumenImportacion] = useState(null)
  // Al volver a importar la lista de un grupo con alumnos: qué cambia antes
  // de aplicarlo, y qué decidió el docente sobre ausentes y nombres.
  const [comparacion, setComparacion] = useState(null)
  const [quitarAusentes, setQuitarAusentes] = useState(false)
  const [actualizarNombres, setActualizarNombres] = useState(false)
  const rutaImportar = admin ? `/grupos/${grupo.id}/alumnos/importar` : `/grupos/mis-grupos/${grupo.id}/alumnos/importar`

  useEffect(() => {
    if (pestana !== 'existente') return undefined
    let activo = true
    const temporizador = setTimeout(() => {
      api
        .get(`/grupos/mis-grupos/${grupo.id}/alumnos-disponibles`, {
          params: busqueda.trim() ? { q: busqueda.trim() } : undefined,
        })
        .then((res) => {
          if (activo) setDisponibles(res.data)
        })
        .catch(() => {
          if (activo) setDisponibles([])
        })
    }, 250)
    return () => {
      activo = false
      clearTimeout(temporizador)
    }
  }, [pestana, busqueda, grupo.id])

  // Sólo se pregunta por el correo si SICAT puede enviarlo.
  useEffect(() => {
    if (pestana !== 'nuevo' || correoDisponible !== null) return undefined
    let activo = true
    api
      .get('/grupos/codigos-activacion/opciones')
      .then(({ data }) => {
        if (activo) setCorreoDisponible(data?.correo ? { dominio: data.dominio ?? null } : false)
      })
      .catch(() => {
        if (activo) setCorreoDisponible(false)
      })
    return () => {
      activo = false
    }
  }, [pestana, correoDisponible])

  const cerrar = () => {
    if (guardando) return
    // Con el código a la vista, cerrar equivale a "Listo": la lista se recarga.
    if (creado) {
      onListo(`${creado.alumno.nombre} quedó dado de alta en ${grupo.nombre}.`)
      return
    }
    onClose()
  }

  const alternar = (id) => {
    setSeleccion((actual) =>
      actual.includes(id) ? actual.filter((item) => item !== id) : [...actual, id],
    )
  }

  const agregarExistentes = async () => {
    if (!seleccion.length) return
    setGuardando(true)
    setError('')
    try {
      await api.post(`/grupos/mis-grupos/${grupo.id}/alumnos`, {
        alumnoIds: seleccion,
        materiaIds: [materiaId],
      })
      await onListo(
        `${seleccion.length} alumno${seleccion.length === 1 ? '' : 's'} agregado${seleccion.length === 1 ? '' : 's'} sólo a ${materiaElegida?.nombre ?? 'tu materia'}.`,
      )
    } catch (err) {
      setError(mensajeError(err, 'No se pudo agregar a los alumnos'))
    } finally {
      setGuardando(false)
    }
  }

  const crearAlumno = async (event) => {
    event.preventDefault()
    setGuardando(true)
    setError('')
    try {
      const { data } = await api.post(`/grupos/mis-grupos/${grupo.id}/alumnos/nuevo`, {
        nombre: form.nombre.trim(),
        numeroControl: form.numeroControl.trim().toUpperCase(),
        entrega: entregaNuevo,
        ...(form.email.trim() ? { email: form.email.trim() } : {}),
        ...(form.telefono.trim() ? { telefono: form.telefono.trim() } : {}),
      })
      setCreado(data)
    } catch (err) {
      setError(mensajeError(err, 'No se pudo crear al alumno'))
    } finally {
      setGuardando(false)
    }
  }

  const manejarArchivo = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    setError('')
    setResumenImportacion(null)
    try {
      const filas = await leerListaDeArchivo(file)
      if (filas.length === 0) {
        setError('No se encontraron filas con datos en ese archivo.')
        setFilasImportar([])
      } else {
        setArchivoNombre(file.name)
        setFilasImportar(filas.slice(0, 300))
      }
    } catch {
      setError('No se pudo leer el archivo. Verifica que sea un Excel (.xlsx/.xls) o CSV válido.')
      setFilasImportar([])
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const actualizarFilaImportar = (indice, campo, valor) => {
    setFilasImportar((actual) =>
      actual.map((fila, i) => (i === indice ? { ...fila, [campo]: valor } : fila)),
    )
  }

  const quitarFilaImportar = (indice) => {
    setFilasImportar((actual) => actual.filter((_, i) => i !== indice))
  }

  const agregarFilaImportar = () => {
    setFilasImportar((actual) => [...actual, { ...FILA_ALUMNO_VACIA }])
  }

  const importar = async (alumnosPayload, opciones = {}) => {
    const { data } = await api.post(rutaImportar, { alumnos: alumnosPayload, ...opciones })
    setResumenImportacion(data)
    setComparacion(null)
    setFilasImportar([])
    setArchivoNombre('')
  }

  const confirmarImportacion = async () => {
    const validas = filasImportar
      .map((fila) => ({
        nombre: fila.nombre.trim(),
        numeroControl: fila.numeroControl.trim(),
        email: fila.email.trim(),
        telefono: fila.telefono.trim(),
      }))
      .filter((fila) => fila.nombre)

    if (validas.length === 0) {
      setError('Agrega al menos un alumno con nombre antes de importar.')
      return
    }

    const conControlInvalido = validas.filter(
      (fila) => fila.numeroControl && !esNumeroControlValido(fila.numeroControl),
    )
    if (conControlInvalido.length > 0) {
      setError(
        `Revisa el número de control de ${conControlInvalido.length} alumno${conControlInvalido.length === 1 ? '' : 's'}: sólo puede tener letras y números, sin espacios. Puedes corregirlo o dejarlo en blanco.`,
      )
      return
    }

    const alumnosPayload = validas.map(({ nombre, numeroControl, email, telefono }) => ({
      nombre,
      ...(numeroControl ? { numeroControl: numeroControl.toUpperCase() } : {}),
      ...(email ? { email } : {}),
      ...(telefono ? { telefono } : {}),
    }))

    setGuardando(true)
    setError('')
    try {
      const { data } = await api.post(`${rutaImportar}/comparar`, { alumnos: alumnosPayload })
      // La primera carga no tiene nada que decidir: se importa directo.
      if (data.cambios.length > 0 || data.ausentes.length > 0) {
        setQuitarAusentes(false)
        setActualizarNombres(false)
        setComparacion({ ...data, alumnos: alumnosPayload })
        return
      }
      await importar(alumnosPayload)
    } catch (err) {
      setError(mensajeError(err, 'No se pudo importar la lista'))
    } finally {
      setGuardando(false)
    }
  }

  const aplicarComparacion = async () => {
    setGuardando(true)
    setError('')
    try {
      await importar(comparacion.alumnos, {
        ...(quitarAusentes ? { quitarAusentes: true } : {}),
        ...(actualizarNombres ? { actualizarNombres: true } : {}),
      })
    } catch (err) {
      setError(mensajeError(err, 'No se pudo importar la lista'))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      open
      onClose={cerrar}
      title={`Agregar alumnos a ${grupo.nombre}`}
      wide={pestana === 'importar'}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {pestanas.length > 1 && pestanas.map((opcion) => (
            <Button variant="ghost"
              key={opcion.clave}
              type="button"
              onClick={() => {
                setPestana(opcion.clave)
                setError('')
              }}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                pestana === opcion.clave
                  ? 'bg-primary text-primary-foreground'
                  : 'border border-border text-muted-foreground hover:border-primary/40'
              }`}
            >
              {opcion.etiqueta}
            </Button>
          ))}
        </div>

        <p className="text-xs text-muted-foreground">
          {grupo.carrera?.nombre ?? 'Sin carrera'} · Sem. {grupo.semestre} ·{' '}
          {grupo.periodo}
        </p>

        {pestana === 'existente' && misMaterias.length === 0 && (
          <p className="rounded-xl bg-muted px-3 py-4 text-sm text-muted-foreground">
            Todavía no impartes ninguna materia en este grupo. Un alumno de fuera
            del grupo se agrega a una materia: cuando tengas horario aquí podrás
            sumarlo.
          </p>
        )}

        {pestana === 'existente' && misMaterias.length > 0 && (
          <div className="space-y-3">
            <div className="rounded-xl border border-border bg-muted/40 px-3 py-2.5">
              {misMaterias.length === 1 ? (
                <p className="text-sm text-foreground">
                  Se agrega sólo a <strong>{misMaterias[0].nombre}</strong>.
                </p>
              ) : (
                <label className="flex flex-wrap items-center gap-2 text-sm text-foreground">
                  Agregar sólo a
                  <select
                    value={materiaId ?? ''}
                    onChange={(event) => setMateriaId(Number(event.target.value))}
                    className="min-w-0 flex-1 rounded-lg border border-border bg-background px-2 py-1.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                  >
                    {misMaterias.map((materia) => (
                      <option key={materia.id} value={materia.id}>
                        {materia.nombre}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <p className="mt-1 text-xs text-muted-foreground">
                No entra al grupo: las demás materias y docentes no lo verán, y
                conserva su grupo de origen.
              </p>
            </div>
            <input aria-label="Buscar por nombre o número de control"
              value={busqueda}
              onChange={(event) => setBusqueda(event.target.value)}
              placeholder="Buscar por nombre o número de control"
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            />
            <div className="max-h-64 space-y-1 overflow-y-auto rounded-xl border border-border p-2">
              {disponibles.map((alumno) => {
                const enOtroGrupo = Boolean(alumno.grupo)
                return (
                  <label
                    key={alumno.id}
                    className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted"
                  >
                    <input
                      type="checkbox"
                      checked={seleccion.includes(alumno.id)}
                      onChange={() => alternar(alumno.id)}
                    />
                    <span className="flex items-center gap-2 text-sm text-foreground">
                      <SexoBadge sexo={alumno.sexo} />
                      {alumno.nombre}
                      <span className="text-xs text-muted-foreground">
                        {alumno.numeroControl ?? 'sin control'} ·{' '}
                        {enOtroGrupo ? `de ${alumno.grupo.nombre}` : 'sin grupo'}
                      </span>
                    </span>
                  </label>
                )
              })}
              {disponibles.length === 0 && (
                <p className="px-2 py-6 text-center text-sm text-muted-foreground">
                  No hay alumnos de esta carrera con esa búsqueda.
                </p>
              )}
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive-foreground">
                {error}
              </p>
            )}
            <Button variant="default"
              type="button"
              onClick={agregarExistentes}
              disabled={guardando || seleccion.length === 0}
              className="w-full py-2.5 text-sm font-medium disabled:opacity-50"
            >
              {guardando ? 'Agregando...' : `Agregar ${seleccion.length || ''}`.trim()}
            </Button>
          </div>
        )}

        {pestana === 'nuevo' && creado && (
          <AlumnoCreado grupo={grupo} creado={creado} onListo={cerrar} />
        )}

        {pestana === 'nuevo' && !creado && (
          <form onSubmit={crearAlumno} className="space-y-3">
            {[
              { campo: 'nombre', etiqueta: 'Nombre completo *', tipo: 'text', requerido: true },
              { campo: 'numeroControl', etiqueta: 'Número de control *', tipo: 'text', requerido: true, placeholder: '225Q0103' },
                      { campo: 'email', etiqueta: 'Correo', tipo: 'email', requerido: false },
              { campo: 'telefono', etiqueta: 'Teléfono', tipo: 'text', requerido: false, placeholder: '9611234567' },
            ].map((campo) => (
              <div key={campo.campo}>
                <label
                  htmlFor={`grupo-alumno-${campo.campo}`}
                  className="mb-1 block text-xs font-medium text-foreground"
                >
                  {campo.etiqueta}
                </label>
                <input
                  id={`grupo-alumno-${campo.campo}`}
                  type={campo.tipo}
                  required={campo.requerido}
                  placeholder={campo.placeholder}
                  value={form[campo.campo]}
                  onChange={(event) =>
                    setForm({ ...form, [campo.campo]: event.target.value })
                  }
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                />
              </div>
            ))}
            {correoDisponible && (
              <fieldset className="space-y-1.5">
                <legend className="mb-1 text-xs font-medium text-foreground">Su código de activación</legend>
                {[
                  { valor: 'PERSONA', texto: 'Se lo entrego en persona' },
                  {
                    valor: 'CORREO',
                    texto: `Enviarlo a su correo ${correoDisponible.dominio ? `@${correoDisponible.dominio}` : 'institucional'}`,
                  },
                ].map((opcion) => (
                  <label key={opcion.valor} className="flex items-center gap-2 text-sm text-foreground">
                    <input
                      type="radio"
                      name="entrega-nuevo"
                      checked={entregaNuevo === opcion.valor}
                      onChange={() => setEntregaNuevo(opcion.valor)}
                    />
                    {opcion.texto}
                  </label>
                ))}
              </fieldset>
            )}
            <p className="text-xs text-muted-foreground">
              La carrera y el semestre son los del grupo. No le pones contraseña:
              el alumno activa su cuenta con un código de un solo uso y elige la suya.
            </p>
            {error && (
              <p role="alert" className="text-sm text-destructive-foreground">
                {error}
              </p>
            )}
            <Button variant="default"
              type="submit"
              disabled={guardando}
              className="w-full py-2.5 text-sm font-medium disabled:opacity-50"
            >
              {guardando ? 'Creando...' : 'Crear y agregar al grupo'}
            </Button>
          </form>
        )}

        {pestana === 'importar' && (
          <div className="space-y-3">
            {resumenImportacion ? (
              <div className="space-y-3 rounded-xl border border-success/45 bg-success/18 p-4 text-sm text-foreground">
                <p className="font-medium">Importación terminada</p>
                <ul className="list-inside list-disc space-y-1">
                  <li>Alumnos nuevos dados de alta: {resumenImportacion.creados}</li>
                  <li>
                    Cuentas que ya existían y entraron al grupo:{' '}
                    {resumenImportacion.vinculados}
                  </li>
                  <li>Ya estaban en el grupo: {resumenImportacion.yaEnGrupo}</li>
                  {resumenImportacion.nombresActualizados > 0 && (
                    <li>Nombres corregidos: {resumenImportacion.nombresActualizados}</li>
                  )}
                  {resumenImportacion.quitados > 0 && (
                    <li>Salieron del grupo por no venir en la lista: {resumenImportacion.quitados}</li>
                  )}
                </ul>
                {resumenImportacion.creados > 0 && (
                  <p>
                    Los alumnos nuevos todavía no pueden entrar: necesitan su{' '}
                    <strong>código de activación</strong>
                    {admin || !onGenerarCodigos
                      ? '. Genéralos con el botón "Códigos de activación" del grupo.'
                      : '. Genéralos ahora para entregarlos en persona o enviarlos a su correo institucional.'}
                  </p>
                )}
                {resumenImportacion.errores.length > 0 && (
                  <div>
                    <p className="font-medium text-destructive-foreground">
                      No se pudieron importar {resumenImportacion.errores.length}:
                    </p>
                    <ul className="list-inside list-disc text-destructive-foreground">
                      {resumenImportacion.errores.map((err, i) => (
                        <li key={i}>
                          {err.nombre}: {err.motivo}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {!admin && onGenerarCodigos && resumenImportacion.creados > 0 ? (
                  <div className="flex flex-col gap-2 sm:flex-row-reverse">
                    <Button variant="default"
                      type="button"
                      onClick={onGenerarCodigos}
                      className="flex-1 py-2.5 text-sm font-medium"
                    >
                      Generar códigos de activación
                    </Button>
                    <Button variant="outline"
                      type="button"
                      onClick={() => onListo('Lista importada.')}
                      className="flex-1 py-2.5 text-sm font-medium"
                    >
                      Después
                    </Button>
                  </div>
                ) : (
                  <Button variant="default"
                    type="button"
                    onClick={() => onListo('Lista importada.')}
                    className="w-full py-2.5 text-sm font-medium"
                  >
                    Listo
                  </Button>
                )}
              </div>
            ) : comparacion ? (
              <RevisionReimportacion
                comparacion={comparacion}
                quitarAusentes={quitarAusentes}
                onQuitarAusentes={setQuitarAusentes}
                actualizarNombres={actualizarNombres}
                onActualizarNombres={setActualizarNombres}
                guardando={guardando}
                error={error}
                onVolver={() => {
                  setComparacion(null)
                  setError('')
                }}
                onImportar={aplicarComparacion}
              />
            ) : (
              <>
                <div className="rounded-xl border border-dashed border-border bg-muted/40 p-4">
                  <p className="text-sm text-muted-foreground">
                    Sube la lista del grupo, por ejemplo la del SIE (Excel
                    .xlsx/.xls o CSV). No importa el orden de las columnas ni que
                    traiga encabezado: el número de control, el correo y el
                    teléfono se reconocen solos, y el nombre puede venir en una
                    columna o separado en apellido paterno, materno y nombre(s).
                    Sólo el nombre es obligatorio; si el archivo no trae lo
                    demás, el alumno queda dado de alta sin esos datos.
                  </p>
                  <input aria-label="Archivo de alumnos (Excel o CSV)"
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={manejarArchivo}
                    className="mt-3 block w-full text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-primary file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary-foreground"
                  />
                  {archivoNombre && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Archivo cargado: {archivoNombre}
                    </p>
                  )}
                </div>

                {filasImportar.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-foreground">
                        Revisa la lista antes de importar ({filasImportar.length}{' '}
                        alumno{filasImportar.length === 1 ? '' : 's'})
                      </p>
                      <Button variant="ghost"
                        type="button"
                        onClick={agregarFilaImportar}
                        className="text-xs font-medium text-primary-ink hover:underline"
                      >
                        + Agregar fila
                      </Button>
                    </div>
                    <div className="max-h-72 overflow-auto rounded-xl border border-border">
                      <table className="w-full min-w-[620px] text-sm">
                        <thead className="sticky top-0 bg-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
                          <tr>
                            <th className="px-2 py-2">Nombre *</th>
                            <th className="px-2 py-2">Núm. control</th>
                            <th className="px-2 py-2">Correo</th>
                            <th className="px-2 py-2">Teléfono</th>
                            <th className="px-2 py-2" />
                          </tr>
                        </thead>
                        <tbody>
                          {filasImportar.map((fila, indice) => (
                            <tr key={indice} className="border-t border-border">
                              {['nombre', 'numeroControl', 'email', 'telefono'].map(
                                (campo) => {
                                  const invalido =
                                    campo === 'numeroControl' &&
                                    Boolean(fila.numeroControl.trim()) &&
                                    !esNumeroControlValido(fila.numeroControl)
                                  return (
                                    <td key={campo} className="px-2 py-1.5">
                                      <input aria-label={`${campo} del alumno ${indice + 1}`}
                                        value={fila[campo]}
                                        onChange={(event) =>
                                          actualizarFilaImportar(
                                            indice,
                                            campo,
                                            event.target.value,
                                          )
                                        }
                                        title={
                                          invalido
                                            ? 'Sólo letras y números, sin espacios'
                                            : undefined
                                        }
                                        className={`w-full rounded-lg border bg-background px-2 py-1.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 ${
                                          invalido ? 'border-destructive' : 'border-border'
                                        }`}
                                      />
                                    </td>
                                  )
                                },
                              )}
                              <td className="px-2 py-1.5 text-right">
                                <Button variant="destructive"
                                  type="button"
                                  onClick={() => quitarFilaImportar(indice)}
                                  className="text-xs font-medium hover:underline"
                                >
                                  Quitar
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {error && (
                  <p role="alert" className="text-sm text-destructive-foreground">
                    {error}
                  </p>
                )}

                <Button variant="default"
                  type="button"
                  onClick={confirmarImportacion}
                  disabled={guardando || filasImportar.length === 0}
                  className="w-full py-2.5 text-sm font-medium disabled:opacity-50"
                >
                  {guardando
                    ? 'Importando...'
                    : `Importar ${filasImportar.length || ''}`.trim()}
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}

/**
 * El alumno recién creado todavía no puede entrar: aquí se ve su código (una
 * sola vez) o la confirmación de que se fue a su correo.
 */
function AlumnoCreado({ grupo, creado, onListo }) {
  const [error, setError] = useState('')
  const pendiente = creado.alumnos?.[0]
  const enviado = creado.entrega === 'CORREO' && creado.enviados > 0

  const descargarPdf = () =>
    generarCodigosActivacionPdf({
      grupo,
      alumnos: [pendiente],
      vigenciaDias: creado.vigenciaDias,
      nombreArchivo: `codigo-acceso-${(pendiente.numeroControl ?? pendiente.nombre).toLowerCase()}`,
    }).catch(() => setError('No se pudo generar el PDF. Intenta de nuevo.'))

  return (
    <div className="space-y-4">
      <p className="rounded-xl border border-success/45 bg-success/18 px-3 py-2 text-sm text-foreground">
        {creado.alumno.nombre} quedó dado de alta en {grupo.nombre}.
      </p>
      {enviado ? (
        <p role="status" className="text-sm text-foreground">
          Su código de activación se envió a su correo. Si no le llega, genérale uno nuevo desde
          «Códigos de activación» del grupo.
        </p>
      ) : pendiente ? (
        <>
          <p role="status" className="rounded-xl border border-warning/40 bg-warning/18 px-3 py-2 text-sm text-foreground">
            {creado.entrega === 'CORREO'
              ? 'No se pudo enviar a su correo: entrégale este código en persona. '
              : 'Entrégale este código en persona para que active su cuenta. '}
            Vale {creado.vigenciaDias} días y un solo uso; al cerrar ya no se puede volver a ver.
          </p>
          <div className="rounded-xl border border-border px-4 py-3 text-center">
            <p className="text-xs text-muted-foreground">
              Número de control <span className="font-mono text-foreground">{pendiente.numeroControl ?? '—'}</span>
            </p>
            <p className="mt-1 whitespace-nowrap font-mono text-3xl font-semibold tracking-widest text-foreground">
              {pendiente.codigo}
            </p>
          </div>
        </>
      ) : null}
      {error && <p role="alert" className="text-sm text-destructive-foreground">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {!enviado && pendiente && (
          <Button variant="outline" type="button" onClick={descargarPdf}>
            <FileText aria-hidden="true" />
            Descargar PDF
          </Button>
        )}
        <Button type="button" onClick={onListo}>Listo</Button>
      </div>
    </div>
  )
}

function plural(n, uno, varios) {
  return `${n} ${n === 1 ? uno : varios}`
}

/** Lista de nombres plegable: en un grupo de 40 no se impone la lista entera. */
function ListaPlegable({ titulo, children, abierta = false }) {
  return (
    <details open={abierta} className="group rounded-xl border border-border">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-sm font-medium text-foreground [&::-webkit-details-marker]:hidden">
        {titulo}
        <ChevronDown aria-hidden="true" className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <ul className="max-h-48 divide-y divide-border overflow-y-auto border-t border-border text-sm">{children}</ul>
    </details>
  )
}

/**
 * Antes de volver a importar la lista de un grupo que ya tiene alumnos: qué
 * entra, a quién le cambió el nombre y quién ya no viene. Nada se quita ni se
 * corrige si el docente no lo marca.
 */
function RevisionReimportacion({
  comparacion,
  quitarAusentes,
  onQuitarAusentes,
  actualizarNombres,
  onActualizarNombres,
  guardando,
  error,
  onVolver,
  onImportar,
}) {
  const { nuevos, vinculados, sinCambios, cambios, ausentes, errores } = comparacion
  const entran = nuevos.length + vinculados.length

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-foreground">Revisa los cambios antes de importar</p>
      <ul className="space-y-1 text-sm text-foreground">
        <li>{plural(entran, 'alumno entra', 'alumnos entran')} al grupo</li>
        <li className="text-muted-foreground">{plural(sinCambios, 'alumno sigue', 'alumnos siguen')} igual</li>
        {errores.length > 0 && (
          <li className="text-destructive-foreground">{plural(errores.length, 'fila no se puede', 'filas no se pueden')} importar</li>
        )}
      </ul>

      {entran > 0 && (
        <ListaPlegable titulo={`Entran al grupo (${entran})`}>
          {[...nuevos, ...vinculados].map((alumno, i) => (
            <li key={`${alumno.numeroControl ?? alumno.nombre}-${i}`} className="px-3 py-1.5">
              {alumno.nombre}
              <span className="ml-2 font-mono text-xs text-muted-foreground">{alumno.numeroControl ?? 'sin control'}</span>
            </li>
          ))}
        </ListaPlegable>
      )}

      {cambios.length > 0 && (
        <div className="space-y-2 rounded-xl border border-warning/45 bg-warning/10 p-3">
          <label className="flex items-start gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={actualizarNombres}
              onChange={(event) => onActualizarNombres(event.target.checked)}
            />
            <span>
              <span className="font-medium">
                Corregir {cambios.length === 1 ? 'el nombre' : `los ${cambios.length} nombres`} con {cambios.length === 1 ? 'el' : 'los'} de la lista
              </span>
              <span className="block text-xs text-muted-foreground">
                Mismo número de control, distinto nombre. Si no lo marcas, se queda el nombre actual.
              </span>
            </span>
          </label>
          <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
            {cambios.map((cambio) => (
              <li key={cambio.alumnoId} className="text-foreground">
                <span className="text-muted-foreground line-through">{cambio.nombreActual}</span>
                <span aria-hidden="true"> → </span>
                <span className="sr-only"> cambia a </span>
                {cambio.nombreLista}
              </li>
            ))}
          </ul>
        </div>
      )}

      {ausentes.length > 0 && (
        <div className="space-y-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3">
          <label className="flex items-start gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={quitarAusentes}
              onChange={(event) => onQuitarAusentes(event.target.checked)}
            />
            <span>
              <span className="font-medium">
                Quitar del grupo a {ausentes.length === 1 ? 'quien ya no viene' : `los ${ausentes.length} que ya no vienen`} en la lista
              </span>
              <span className="block text-xs text-muted-foreground">
                Sus cuentas y su historial se conservan; sólo dejan de pertenecer al grupo.
              </span>
            </span>
          </label>
          <ul className="max-h-40 space-y-1 overflow-y-auto text-sm text-foreground">
            {ausentes.map((alumno) => (
              <li key={alumno.id}>
                {alumno.nombre}
                <span className="ml-2 font-mono text-xs text-muted-foreground">{alumno.numeroControl ?? 'sin control'}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {errores.length > 0 && (
        <ListaPlegable titulo={`No se pueden importar (${errores.length})`}>
          {errores.map((err, i) => (
            <li key={`${err.nombre}-${i}`} className="px-3 py-1.5">
              {err.nombre}: <span className="text-muted-foreground">{err.motivo}</span>
            </li>
          ))}
        </ListaPlegable>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive-foreground">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Button variant="default" type="button" onClick={onImportar} disabled={guardando} className="flex-1 py-2.5 text-sm font-medium">
          {guardando ? 'Importando...' : 'Importar'}
        </Button>
        <Button variant="outline" type="button" onClick={onVolver} disabled={guardando} className="flex-1 py-2.5 text-sm font-medium">
          Volver a la lista
        </Button>
      </div>
    </div>
  )
}
