/** El estado de una unidad se dice igual en Materia, Tareas y Calificaciones. */
export const ETIQUETA_UNIDAD = { PENDIENTE: 'Sin iniciar', ACTIVA: 'En curso', FINALIZADA: 'Finalizada' }

export const etiquetaUnidad = (status) => ETIQUETA_UNIDAD[status] ?? ETIQUETA_UNIDAD.PENDIENTE
