import { useAuthStore } from '../store/authStore'
import TareasDocente from './docente/TareasDocente'
import MisTareasAlumno from './alumno/MisTareasAlumno'

export default function Tareas() {
  const role = useAuthStore((state) => state.user?.rol)
  return role === 'ALUMNO' ? <MisTareasAlumno /> : <TareasDocente />
}
