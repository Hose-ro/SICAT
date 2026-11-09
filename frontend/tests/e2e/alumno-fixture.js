// Un alumno con datos realistas: tareas en todos los estados, una materia en
// riesgo, horario de la semana, calificaciones por unidad y avisos.
import { mockApi } from './fixtures.js'

const dia = (n) => new Date(Date.now() + n * 86400000).toISOString()
const carrera = { id: 1, nombre: 'Ingeniería en Sistemas Computacionales', codigo: 'ISC' }
export const grupo = { id: 1, nombre: '3A', semestre: 3, periodo: '2026-B', carrera }
const doc = (id, nombre) => ({ id, nombre })
export const materias = [
  { id: 1, nombre: 'Matemáticas Discretas', clave: 'AEF-1041', semestre: 3, numUnidades: 5, carrera, docente: doc(2, 'Laura Méndez Ruiz'), horaInicio: '07:00', horaFin: '08:00', _count: { inscripciones: 31 } },
  { id: 2, nombre: 'Programación Orientada a Objetos', clave: 'SCD-1020', semestre: 3, numUnidades: 6, carrera, docente: doc(3, 'Jorge Ramírez Soto'), horaInicio: '08:00', horaFin: '10:00', _count: { inscripciones: 29 } },
  { id: 3, nombre: 'Cálculo Integral', clave: 'ACF-0902', semestre: 3, numUnidades: 5, carrera, docente: doc(4, 'Patricia Luna Vega'), horaInicio: '10:00', horaFin: '11:00', _count: { inscripciones: 30 } },
  { id: 4, nombre: 'Taller de Ética', clave: 'ACA-0907', semestre: 3, numUnidades: 4, carrera, docente: null, horaInicio: null, horaFin: null, _count: { inscripciones: 28 } },
]
const M = Object.fromEntries(materias.map((m) => [m.id, m]))
const tarea = (id, materiaId, titulo, extra = {}) => ({
  id, titulo, materia: M[materiaId], materiaId, grupo, estado: 'PUBLICADA', tipoEntrega: 'EN_LINEA', tieneFechaLimite: true,
  unidad: 2, unidadRef: { id: 20 + materiaId, nombre: 'Unidad 2' }, instrucciones: 'Resuelve los ejercicios 1 a 10 del capítulo 4 y sube un PDF con tu procedimiento.', ...extra,
})
export const tareas = [
  { tarea: tarea(11, 2, 'Práctica 4: herencia y polimorfismo', { fechaLimite: dia(0.4) }), miEntrega: null, estadoAlumno: 'PENDIENTE', puedeEditarEntrega: true },
  { tarea: tarea(12, 1, 'Ejercicios de relaciones y funciones', { fechaLimite: dia(-2) }), miEntrega: null, estadoAlumno: 'PENDIENTE', puedeEditarEntrega: true },
  { tarea: tarea(13, 3, 'Integrales por partes', { fechaLimite: dia(3) }), miEntrega: { id: 5, estadoRevision: 'INCORRECTA', observacion: 'Falta el procedimiento del ejercicio 6.', fechaEntrega: dia(-3), archivos: [{ id: 1, nombre: 'integrales.pdf', url: '/x' }] }, estadoAlumno: 'INCORRECTA', puedeEditarEntrega: true },
  { tarea: tarea(14, 2, 'Diagrama de clases del proyecto', { fechaLimite: dia(6) }), miEntrega: null, estadoAlumno: 'PENDIENTE', puedeEditarEntrega: true },
  { tarea: tarea(15, 1, 'Examen rápido de lógica', { fechaLimite: dia(-6), tipoEntrega: 'PRESENCIAL' }), miEntrega: { id: 6, estadoRevision: 'CALIFICADA', calificacion: 92, observacion: 'Muy bien.', fechaRevision: dia(-1) }, estadoAlumno: 'CALIFICADA', puedeEditarEntrega: false },
  { tarea: tarea(16, 3, 'Sumas de Riemann', { fechaLimite: dia(-9) }), miEntrega: { id: 7, estadoRevision: 'CALIFICADA', calificacion: 64, fechaEntrega: dia(-10), fechaRevision: dia(-4), fueTardia: true }, estadoAlumno: 'CALIFICADA', puedeEditarEntrega: false },
  { tarea: tarea(17, 2, 'Práctica 3: clases y objetos', { fechaLimite: dia(-12) }), miEntrega: { id: 8, estadoRevision: 'ENTREGADA', fechaEntrega: dia(-12) }, estadoAlumno: 'ENTREGADA', puedeEditarEntrega: false },
]
const resumen = (materiaId, r) => ({ materia: M[materiaId], grupo, ultimaSesion: dia(-1), resumen: { totalSesiones: r.total, total: r.total, sinRegistro: 0, justificados: 0, ...r } })
export const misResumen = [
  resumen(1, { total: 22, asistencias: 19, faltas: 2, retardos: 1, porcentaje: 86, enRiesgo: false }),
  resumen(2, { total: 30, asistencias: 20, faltas: 7, retardos: 3, porcentaje: 67, enRiesgo: true }),
  resumen(3, { total: 20, asistencias: 18, faltas: 1, retardos: 0, justificados: 1, porcentaje: 90, enRiesgo: false, sinRegistro: 2 }),
  resumen(4, { total: 8, asistencias: 8, faltas: 0, retardos: 0, porcentaje: 100, enRiesgo: false }),
]
const hor = (id, materiaId, dias, horaInicio, horaFin, aula) => ({ id, materiaId, materia: M[materiaId], docente: M[materiaId].docente, grupo, aula: { id, nombre: aula }, dias, horaInicio, horaFin })
export const horarios = [
  hor(1, 1, 'Lunes,Miércoles,Viernes', '07:00', '08:00', 'Aula 12'),
  hor(2, 2, 'Lunes,Martes,Jueves,Viernes', '08:00', '10:00', 'Lab. Cómputo 2'),
  hor(3, 3, 'Martes,Jueves,Viernes', '10:00', '11:00', 'Aula 7'),
  hor(4, 4, 'Miércoles', '12:00', '14:00', 'Aula 3'),
]
export const alumno = { id: 1, nombre: 'Ana Martínez López', rol: 'ALUMNO', activo: true, numeroControl: '23Q0104', email: 'ana@example.test' }
const fila = (materiaId, orden, final, desempeno, extra = {}) => ({
  materia: M[materiaId], unidad: { id: materiaId * 10 + orden, orden, nombre: `Unidad ${orden}` }, alumno,
  calificacionFinal: final, desempeno, tareas: { calificadas: 3, total: 4 }, asistencia: { registradas: 8, porcentaje: 88 }, ...extra,
})
export const calificaciones = {
  rows: [
    fila(1, 1, 92, 'APROBADO'), fila(1, 2, 78, 'APROBADO'), fila(1, 3, null, 'SIN_CALIFICAR', { tareas: { calificadas: 0, total: 2 }, asistencia: { registradas: 3, porcentaje: 100 } }),
    fila(2, 1, 85, 'APROBADO'), fila(2, 2, 61, 'REPROBADO', { observacionManual: 'Entrega la práctica 3 corregida para recuperar.', asistencia: { registradas: 10, porcentaje: 70 } }),
    fila(3, 1, 74, 'APROBADO', { puntosExtra: 4 }), fila(3, 2, null, 'SIN_CALIFICAR'),
  ],
  metrics: { promedioGeneral: 78 },
  finales: [{ materiaId: 1, estado: 'ACREDITADO', final: 85, nivel: 'NOTABLE', cerradoEn: dia(-1) }],
}
// Materia 2: 10 registros, 3 faltas y 1 retardo (40 %): en riesgo, igual que en el resumen.
export const misAsistencias = Array.from({ length: 10 }, (_, i) => ({
  id: 100 + i, estado: ['ASISTENCIA', 'ASISTENCIA', 'FALTA', 'ASISTENCIA', 'RETARDO', 'FALTA', 'FALTA', 'ASISTENCIA', 'JUSTIFICADA', 'ASISTENCIA'][i],
  unidad: i < 5 ? 1 : 2, fecha: dia(-(i * 2 + 1)), grupo, claseSesion: { fecha: dia(-(i * 2 + 1)), horaInicio: '08:00' },
  justificante: i === 5 ? { id: 3, estado: 'PENDIENTE', motivo: 'Cita médica' } : null,
}))
export const claseActiva = { id: 50, materiaId: 2, materia: M[2], docente: M[2].docente, grupo, horarioMateria: { aula: { nombre: 'Lab. Cómputo 2' } }, unidad: 2, unidadRef: { nombre: 'Unidad 2' } }
export const avisos = [
  { id: 1, titulo: 'Cambio de aula el jueves', cuerpo: 'La clase del jueves será en el Lab. Cómputo 4.', fijado: true, docente: M[2].docente, materia: { id: 2, nombre: M[2].nombre }, createdAt: dia(-1) },
  { id: 2, titulo: 'Llevas 7 faltas', cuerpo: 'Con dos más pierdes el derecho a examen ordinario. Búscame si tienes justificante.', alumnoId: 1, docente: M[2].docente, materia: { id: 2, nombre: M[2].nombre }, createdAt: dia(-2) },
  { id: 3, titulo: 'Examen de la unidad 3', cuerpo: 'Será el viernes; entra todo lo visto en clase.', docente: M[3].docente, materia: { id: 3, nombre: M[3].nombre }, createdAt: dia(-20) },
]

export async function prepararAlumno(page, { activa = true, miAsistencia = null } = {}) {
  const requests = await mockApi(page, 'ALUMNO')
  const json = (data) => (route) => route.fulfill({ json: data })
  const detalle = (i) => ({ ...tareas[i].tarea, estadoAlumno: tareas[i].estadoAlumno, miEntrega: tareas[i].miEntrega, puedeEditarEntrega: tareas[i].puedeEditarEntrega, archivos: [], criterios: [] })
  await page.route('**/api/auth/me', json(alumno))
  await page.route('**/api/tareas/mis-tareas**', json(tareas))
  await page.route('**/api/tareas/11', json({ ...detalle(0), archivos: [{ id: 3, nombre: 'rubrica-practica-4.pdf', url: '/x' }] }))
  await page.route('**/api/tareas/13', json(detalle(2)))
  await page.route('**/api/asistencias/mis-resumen', json(misResumen))
  await page.route('**/api/asistencias/mis-asistencias/**', json(misAsistencias))
  await page.route('**/api/horarios/mis-horarios-alumno', json({ alumno, grupo, horarios }))
  await page.route('**/api/periodos/actual/dias-sin-clases', json([
    { fecha: dia(4).slice(0, 10), motivo: 'Comisión del docente', institucional: false, materias: ['Cálculo Integral'] },
    { fecha: dia(11).slice(0, 10), motivo: 'Día de la Revolución', institucional: true, materias: [] },
  ]))
  await page.route('**/api/clases/mis-clases-activas', json(activa ? [{ ...claseActiva, miAsistencia }] : []))
  await page.route('**/api/materias/para-alumno', json(materias))
  await page.route('**/api/calificaciones/alumno**', json(calificaciones))
  await page.route('**/api/avisos/mios**', json(avisos))
  await page.route('**/api/calendario/suscripcion', json({ activo: false }))
  await page.route('**/api/usuarios/perfil', json({ ...alumno, grupo, carrera, telefono: '5512345678', sexo: 'MUJER' }))
  return requests
}
