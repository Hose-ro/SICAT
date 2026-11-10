import VentanaBienvenida from './VentanaBienvenida'
import { RECORRIDOS } from './recorridos'

/** «Cómo funciona SICAT» con las diapositivas del perfil (DOCENTE, JEFE_CARRERA, ALUMNO o ADMIN). */
export default function Recorrido({ rol, open, onClose }) {
  const pantallas = RECORRIDOS[rol]
  if (!pantallas) return null
  return <VentanaBienvenida pantallas={pantallas} open={open} onClose={onClose} />
}
