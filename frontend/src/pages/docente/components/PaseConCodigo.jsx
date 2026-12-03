import { Button } from '@/components/ui/button'

function reloj(ms) {
  const segundos = Math.ceil(Math.max(0, ms) / 1000)
  return `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, '0')}`
}

/**
 * El código que el docente dicta o proyecta: lo único grande es el código; el
 * tiempo y el conteo (dato del servidor) van en una línea discreta al lado.
 * Materia y grupo ya están en el encabezado de la lista.
 */
export default function PaseConCodigo({ pase, restanteMs, sinConexion, ocupado, onExtender, onCerrar }) {
  return (
    <section aria-label="Pase con código"
      className="mt-4 rounded-[var(--radius-item)] border border-border px-4 py-3 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] starting:translate-y-1 starting:opacity-0 motion-reduce:starting:translate-y-0">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
          <p className="leading-none">
            <span className="sr-only">Código: {pase.codigo.split('').join(' ')}</span>
            <span aria-hidden="true" className="text-5xl font-semibold tracking-[0.08em] tabular-nums text-foreground sm:text-6xl">{pase.codigo}</span>
          </p>
          <p className="text-sm tabular-nums text-muted-foreground">
            Cierra en <span role="timer" className="font-medium text-foreground">{reloj(restanteMs)}</span>
            {' · '}
            <span aria-live="polite"><span className="font-medium text-foreground">{pase.registrados}</span> de {pase.padron} registrados</span>
          </p>
        </div>
        <div className="-mx-2 flex gap-1">
          <Button type="button" variant="ghost" size="sm" onClick={onExtender} disabled={ocupado}>+1 minuto</Button>
          <Button type="button" variant="ghost" size="sm" onClick={onCerrar} disabled={ocupado}>Cerrar código</Button>
        </div>
      </div>
      {sinConexion && (
        <p role="status" className="mt-2 text-sm text-warning-foreground">Sin conexión: el contador puede no estar al día.</p>
      )}
    </section>
  )
}
