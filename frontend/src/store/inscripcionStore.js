import { create } from 'zustand'
import api from '../api/axios'

/** Padrón de una materia (docente y admin). El padrón sale de las inscripciones aceptadas. */
export const useInscripcionStore = create((set) => ({
  alumnosMateria: [],
  loading: false,

  obtenerAlumnos: async (materiaId) => {
    set({ loading: true })
    try {
      const res = await api.get(`/inscripciones/alumnos/${materiaId}`)
      set({ alumnosMateria: res.data })
    } finally {
      set({ loading: false })
    }
  },
}))
