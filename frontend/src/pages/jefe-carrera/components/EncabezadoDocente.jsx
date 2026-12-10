import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Copy, FileChartColumn, Mail, MessagesSquare, Phone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/buttonVariants'
import UserAvatar from '@/components/shared/UserAvatar'
import { BotonSeguimiento } from '../supervision/Seguimiento'
import './perfil-docente.css'

export default function EncabezadoDocente({ docente, j }) {
  const [copiado, setCopiado] = useState(false)
  const [copiaManual, setCopiaManual] = useState(false)
  const manual = useRef(null)
  useEffect(() => {
    if (copiaManual) manual.current?.focus()
  }, [copiaManual])

  const alias = docente.alias?.trim()
  const telefono = docente.telefono?.replace(/[^\d+]/g, '')
  const contacto = [docente.nombre, docente.email, docente.telefono].filter(Boolean).join(' · ')
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(contacto)
      setCopiado(true)
      setCopiaManual(false)
    } catch {
      setCopiado(false)
      setCopiaManual(true)
      manual.current?.focus()
    }
  }

  return (
    <header className="docente-perfil" aria-labelledby="docente-perfil-nombre">
      <div className="docente-perfil-identidad">
        <UserAvatar usuario={docente} className="docente-perfil-avatar" />
        <div className="min-w-0">
          {alias && <p className="docente-perfil-alias">{alias}</p>}
          <h1 id="docente-perfil-nombre">{docente.nombre}</h1>
          <p className="docente-perfil-pertenencia">{docente.pertenencia}</p>
        </div>
      </div>
      <div className="docente-perfil-contacto" aria-label="Datos de contacto">
        {docente.email && <a href={`mailto:${docente.email}`} aria-label={`Preparar correo para ${docente.nombre}`}><Mail aria-hidden="true" />{docente.email}</a>}
        {telefono && <a href={`tel:${telefono}`} aria-label={`Llamar a ${docente.nombre}`}><Phone aria-hidden="true" />{docente.telefono}</a>}
        {!docente.email && !telefono && <p className="text-xs text-muted-foreground">Sin contacto registrado</p>}
        {(docente.email || telefono) && (
          <Button variant="ghost" size="sm" className="docente-perfil-copiar" onClick={copiar}>
            <Copy aria-hidden="true" />
            {copiado ? 'Contacto copiado' : 'Copiar contacto'}
          </Button>
        )}
        <span role="status" className="sr-only">{copiado ? 'Contacto copiado' : ''}</span>
      </div>
      {copiaManual && (
        <div className="docente-perfil-copia-manual">
          <p role="alert">El navegador no permitió copiar.</p>
          <label>
            Selecciona y copia el contacto
            <input ref={manual} readOnly value={contacto} onFocus={(event) => event.currentTarget.select()} />
          </label>
        </div>
      )}
      <div className="docente-perfil-acciones">
        <BotonSeguimiento j={j} caso={{ tipo: 'SEGUIMIENTO_DOCENTE', docenteId: docente.id }} titulo={`Observación con ${docente.nombre}`} etiquetaNueva="Anotar observación" contexto="Acuerdos y revisiones con el docente. Cada nota queda con tu nombre y la fecha." size="default" className="docente-perfil-observar" />
        <Link className={`${buttonVariants({ variant: 'outline' })} docente-perfil-reporte`} to={`/reportes/parcial-semestre?carreraId=${j.carreraId}&docenteId=${docente.id}`}><FileChartColumn aria-hidden="true" />Ver reporte parcial<ArrowUpRight aria-hidden="true" /></Link>
        <span className="docente-perfil-seguimiento"><MessagesSquare aria-hidden="true" />Seguimiento del docente</span>
      </div>
    </header>
  )
}
