import { useState } from 'react'
import { guardar, leer } from './almacen'

/**
 * Abierto la primera vez que el usuario llega a su panel en este navegador;
 * al cerrarlo se recuerda y ya no vuelve a salir solo.
 */
export default function usePrimeraVez(clave) {
  const [abierto, setAbierto] = useState(() => leer(clave) !== 'vista')
  const cerrar = () => {
    setAbierto(false)
    guardar(clave, 'vista')
  }
  return [abierto, cerrar]
}
