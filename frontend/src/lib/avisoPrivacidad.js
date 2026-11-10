/**
 * Texto del aviso de privacidad de SICAT. Es un BORRADOR redactado a partir de
 * lo que el sistema guarda de verdad: el Instituto (Unidad de Transparencia /
 * área jurídica) debe revisarlo. Al aprobarlo, cambiar `revisado` a true y
 * subir `version`: el alumno guarda la versión que aceptó (al activar su
 * cuenta o al entrar) y, si no coincide con ésta, se le vuelve a pedir.
 */
export const AVISO_PRIVACIDAD = {
  version: '2026-11-05',
  actualizado: '5 de noviembre de 2026',
  revisado: false,
  resumen:
    'El Instituto Tecnológico Superior de Cosamaloapan usa tus datos en SICAT sólo para llevar el control académico de tus clases: asistencias, tareas, calificaciones, horarios y avisos.',
  secciones: [
    {
      titulo: 'Quién es responsable de tus datos',
      parrafos: [
        'El Instituto Tecnológico Superior de Cosamaloapan (ITSCO) es el responsable del tratamiento de los datos personales que se registran en SICAT, su sistema de control de asistencias y tareas, conforme a la legislación aplicable en materia de protección de datos personales en posesión de sujetos obligados.',
      ],
    },
    {
      titulo: 'Qué datos se tratan',
      lista: [
        'Identificación: nombre, número de control, sexo y, si decides subirla, tu foto de perfil.',
        'Contacto: correo electrónico y teléfono, sólo si los proporcionas.',
        'Académicos: carrera, semestre, grupo, materias, asistencias, tareas y entregas, calificaciones y las observaciones que registren tus docentes.',
        'Acceso y seguridad: tu contraseña (guardada cifrada, nadie puede leerla), la fecha, la dirección IP y el navegador de tus inicios de sesión.',
      ],
      parrafos: ['SICAT no te pide datos personales sensibles.'],
    },
    {
      titulo: 'Para qué se usan',
      lista: [
        'Registrar tu asistencia a clases.',
        'Publicar, recibir y calificar tareas.',
        'Capturar y consultar tus calificaciones.',
        'Mostrarte tu horario y enviarte avisos de tus clases.',
        'Elaborar los reportes académicos del Instituto y dar seguimiento a quienes van en riesgo de reprobar.',
        'Proteger tu cuenta y detectar accesos indebidos.',
      ],
      parrafos: ['Tus datos no se usan con fines comerciales ni publicitarios.'],
    },
    {
      titulo: 'Con quién se comparten',
      parrafos: [
        'Dentro del Instituto, sólo los ven tus docentes, tu jefe de carrera y el personal administrativo que los necesita para su función. Fuera del Instituto no se transfieren, salvo las transferencias que la ley permite sin tu consentimiento, como atender el requerimiento fundado de una autoridad competente.',
      ],
    },
    {
      titulo: 'Tus derechos',
      parrafos: [
        'Puedes pedir acceder a tus datos, corregirlos, cancelarlos u oponerte a su uso (derechos ARCO) ante la Unidad de Transparencia del Instituto; sus datos de contacto están en el sitio oficial del ITSCO. Para corregir tu nombre o número de control acude también a servicios escolares.',
      ],
    },
    {
      titulo: 'Cookies y almacenamiento en tu dispositivo',
      parrafos: [
        'SICAT usa una cookie para mantener tu sesión abierta y guarda en tu navegador algunas preferencias y, en el caso de los docentes, las listas de asistencia capturadas sin conexión hasta que se envían. No usa cookies de publicidad ni herramientas de rastreo.',
      ],
    },
    {
      titulo: 'Cambios a este aviso',
      parrafos: [
        'Cualquier cambio se publicará en esta misma página, con su fecha de actualización.',
      ],
    },
  ],
}
