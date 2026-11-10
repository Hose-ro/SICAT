import { Button } from '@/components/ui/button'
import { createElement, useCallback, useEffect, useRef, useState } from 'react'
import Modal from '@/components/Modal'

// Lo que dura la salida de la diapositiva anterior (igual que en index.css).
const SALIDA_MS = 260

// Confeti de la última diapositiva: cada punto sale del icono hacia su lado.
const CONFETI = [
  { x: -46, y: -30, color: 'bg-primary' },
  { x: -30, y: 26, color: 'bg-warning' },
  { x: 0, y: -44, color: 'bg-success' },
  { x: 34, y: -34, color: 'bg-warning' },
  { x: 50, y: 6, color: 'bg-primary' },
  { x: 30, y: 34, color: 'bg-success' },
  { x: -52, y: 2, color: 'bg-success' },
  { x: 8, y: 42, color: 'bg-primary' },
]

/**
 * "Cómo funciona SICAT": unas diapositivas que explican el panel de cada
 * perfil, qué se prepara primero y qué se hace después. Cada perfil trae las
 * suyas ({ icono, titulo, texto, pasos?, secciones? }), en recorridos.js.
 *
 * Todas las diapositivas ocupan la misma celda de la rejilla, así la ventana
 * toma la altura de la más alta y los botones no brincan al avanzar. Como en
 * una presentación, la anterior sale hacia un lado y lo de la nueva entra por
 * partes: icono, título, texto y luego cada renglón.
 */
export default function VentanaBienvenida({ pantallas, open, onClose }) {
  const [indice, setIndice] = useState(0)
  const [direccion, setDireccion] = useState(1)
  const [saliente, setSaliente] = useState(null)
  const salida = useRef(null)
  const ultima = indice === pantallas.length - 1

  const ir = useCallback((destino) => {
    if (destino < 0 || destino >= pantallas.length || destino === indice) return
    setDireccion(destino > indice ? 1 : -1)
    setSaliente(indice)
    setIndice(destino)
    clearTimeout(salida.current)
    salida.current = setTimeout(() => setSaliente(null), SALIDA_MS)
  }, [indice, pantallas.length])
  useEffect(() => () => clearTimeout(salida.current), [])

  const cerrar = () => {
    onClose()
    setIndice(0)
    setSaliente(null)
  }

  // Con las flechas del teclado también se avanza, como en una presentación.
  useEffect(() => {
    if (!open) return undefined
    const teclas = (event) => {
      if (event.key === 'ArrowRight') ir(indice + 1)
      else if (event.key === 'ArrowLeft') ir(indice - 1)
    }
    // En captura: el diálogo atiende sus propias teclas antes que la ventana.
    window.addEventListener('keydown', teclas, true)
    return () => window.removeEventListener('keydown', teclas, true)
  }, [open, indice, ir])

  // Cada pieza entra en su turno y del lado hacia el que se avanza.
  const desde = `${direccion * 28}px`
  const turno = (orden) => ({ '--orden': orden, '--desde': desde })

  return (
    <Modal open={open} onClose={cerrar} title="Cómo funciona SICAT" description={`${indice + 1} de ${pantallas.length}`}>
      <div className="grid">
        {pantallas.map((pantalla, i) => {
          const actual = i === indice
          const sale = i === saliente
          const final = i === pantallas.length - 1
          return (
            <section
              key={pantalla.titulo}
              aria-hidden={!actual}
              inert={!actual}
              aria-live={actual ? 'polite' : undefined}
              className={`[grid-area:1/1] ${actual ? 'diapositiva' : sale ? 'diapositiva-sale' : 'invisible'}`}
              style={sale ? { '--hacia': `${direccion * -28}px` } : undefined}
            >
              <span className="relative inline-grid">
                <span className="diapositiva-icono grid size-11 place-items-center rounded-full bg-accent text-primary-ink" style={turno(0)}>
                  {createElement(pantalla.icono, { className: 'size-5', 'aria-hidden': true })}
                </span>
                {actual && final && CONFETI.map((punto) => (
                  <span
                    key={`${punto.x},${punto.y}`}
                    aria-hidden="true"
                    className={`diapositiva-confeti pointer-events-none absolute left-1/2 top-1/2 size-1.5 rounded-full ${punto.color}`}
                    style={{ '--x': `${punto.x}px`, '--y': `${punto.y}px` }}
                  />
                ))}
              </span>
              <h3 className="diapositiva-pieza mt-4 text-xl font-semibold tracking-tight text-foreground" style={turno(1)}>{pantalla.titulo}</h3>
              <p className="diapositiva-pieza mt-2 text-sm leading-relaxed text-muted-foreground" style={turno(2)}>{pantalla.texto}</p>
              {pantalla.pasos && (
                <ol className="mt-3 space-y-2 text-sm text-foreground">
                  {pantalla.pasos.map((paso, n) => (
                    <li key={paso} className="diapositiva-renglon flex gap-3" style={turno(3 + n)}>
                      <span className="w-5 shrink-0 font-semibold tabular-nums text-primary-ink">{n + 1}.</span>
                      {paso}
                    </li>
                  ))}
                </ol>
              )}
              {pantalla.secciones && (
                <ul className="diapositiva-renglon mt-3 divide-y divide-border rounded-xl border border-border" style={turno(2)}>
                  {pantalla.secciones.map((seccion, n) => (
                    <li key={seccion.nombre} className="diapositiva-renglon flex items-start gap-3 px-3 py-2.5" style={turno(3 + n)}>
                      {createElement(seccion.icono, { className: 'mt-0.5 size-4 shrink-0 text-primary-ink', 'aria-hidden': true })}
                      <p className="min-w-0 text-sm leading-snug">
                        <span className="font-medium text-foreground">{seccion.nombre}</span>
                        <span className="text-muted-foreground"> · {seccion.texto}</span>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
        <div className="flex gap-1.5" aria-hidden="true">
          {pantallas.map((p, i) => (
            <span key={p.titulo} className={`diapositiva-punto h-1.5 rounded-full ${i === indice ? 'w-5 bg-primary' : 'w-1.5 bg-border'}`} />
          ))}
        </div>
        <div className="flex gap-2">
          {indice === 0 ? (
            <Button variant="ghost" type="button" onClick={cerrar}>Saltar</Button>
          ) : (
            <Button variant="ghost" type="button" onClick={() => ir(indice - 1)}>Anterior</Button>
          )}
          <Button type="button" onClick={() => (ultima ? cerrar() : ir(indice + 1))}>
            {ultima ? 'Empezar' : 'Siguiente'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
