# Auditoría UX de Administración — 4 de diciembre de 2026

Revisión de las pantallas del rol ADMIN:

- Inicio
- Usuarios y accesos
- Grupos y alumnos
- Horarios
- Calendario escolar
- Cierre de periodo
- Carreras
- Materias
- Academias
- Aulas

El método fue la lectura del código de las 37 vistas y componentes (`frontend/src/pages/admin/**`, `Usuarios.jsx`, `Carreras.jsx`, `Materias.jsx`, `Dashboard.jsx`) con criterios de Nielsen y WCAG 2.1 AA.

**No incluye capturas ni pruebas en navegador.** Los hallazgos se deducen del código y conviene confirmarlos en pantalla al corregirlos.

Prioridades:

- **P0**: bloquea una tarea o pone datos en riesgo.
- **P1**: tarea frecuente imposible para algún grupo de usuarios, o error que induce a decisiones equivocadas.
- **P2**: fricción moderada o problema de accesibilidad con rodeo.
- **P3**: pulido.

## Resumen

| Prioridad | Hallazgos |
| --- | --- |
| P0 | 0 |
| P1 | 2 (A1, A2) |
| P2 | 5 (A3–A7) |
| P3 | 5 (A8–A12) |

**Lo que ya funciona bien:**

- El Inicio lista pendientes accionables, con enlace directo a cada uno.
- El cierre de periodo muestra una vista previa de lo que cambiará y pide escribir la clave del periodo antes de cerrar.
- Todas las eliminaciones piden confirmación.
- Usuarios, Grupos, Aulas y Materias permiten operar en lote.
- No hay descargas CSV. Ninguna pantalla usa «sabatino» ni «kárdex».

## P1

### A1. Usuarios: cuatro acciones sólo aparecen al pasar el mouse

`Usuarios.jsx:837`: Desactivar, Código de acceso, Contraseña y Eliminar están en `hidden group-hover:flex`.

- **Teclado:** Tab nunca llega a ellas, porque con `display:none` no reciben foco (WCAG 2.1.1).
- **Tableta táctil de 640 px o más:** se muestra la tabla y no existe el hover, así que las acciones no aparecen.
- **Sin alternativa:** el modal «Información del usuario» no ofrece esas acciones. Sólo trae el Historial académico y «Restablecer dos pasos».

**Corrección propuesta:** mostrarlas siempre; la fila ya hace `flex-wrap`. La alternativa es agruparlas en un menú «Más acciones». El cambio mínimo es quitar `hidden group-hover:flex`.

### A2. Usuarios y Materias: «No hay usuarios» mientras carga o si falla la consulta

`Usuarios.jsx:362-370` y `Materias.jsx:68-78` piden la lista sin manejar ni la carga ni el error.

- Mientras llega la respuesta, la tabla vacía dice «No hay usuarios».
- Si la API falla, el mensaje queda fijo y la promesa rechazada no se atiende.
- **Riesgo:** Administración puede concluir que una cuenta no existe y crearla de nuevo (duplicado) o dar de alta materias repetidas.

**Corrección propuesta:** el mismo patrón del Inicio: «Cargando…», y un aviso de error con «Reintentar».

## P2

### A3. Usuarios: la búsqueda sólo compara el nombre

`Usuarios.jsx:358`: no encuentra por número de control, usuario ni correo.

- Es la forma habitual de localizar a un alumno, y el Inicio manda aquí a «Localizar a los alumnos que aún no activaron su cuenta».

**Corrección propuesta:** comparar también `numeroControl`, `username` y `email`, y cambiar el placeholder a «Buscar por nombre, número de control o correo».

### A4. Horarios: en pantallas de menos de 1280 px el editor se abre fuera de la vista

`HorariosPage.jsx:163`: hasta `xl`, el panel del formulario va debajo de la cuadrícula, que mide 720 px o más.

- En tableta o en una laptop de 1024 px, al tocar un bloque o «Nueva clase» parece que no pasa nada.

**Corrección propuesta:** desplazar el formulario a la vista al abrirlo, o mostrarlo en modal por debajo de `xl`.

### A5. Avisos de error sin anuncio y botón «✕» sin nombre

Afecta a:

- `HorariosPage.jsx:97-104`
- `GruposPage.jsx:73-77`
- `AulasPage.jsx:144-158`
- `AcademiaDetalle.jsx:47-51`
- `GrupoDetalle.jsx:100-104`

Tres problemas:

1. El contenedor no tiene `role="alert"`, así que el lector de pantalla no anuncia el error (por ejemplo, un choque de horario).
2. El botón de cierre dice «✕» sin `aria-label`.
3. Ese botón usa la variante `destructive`, como si cerrar el aviso borrara algo.

**Corrección propuesta:** `role="alert"`, `aria-label="Cerrar aviso"` y variante `ghost`, como en Usuarios y Materias.

### A6. Roles en mayúsculas de sistema

`Usuarios.jsx:629, 714, 729, 792, 943` muestran `ADMIN`, `DOCENTE`, `ALUMNO` y, en las insignias, `JEFE_CARRERA`.

- `BaseLayout.jsx:91` ya tiene las etiquetas legibles: Administración, Jefe de carrera, Docente, Alumno.

**Corrección propuesta:** reutilizar ese mapa.

### A7. Usuarios en el teléfono: el deslizamiento es la única vía para actuar

En móvil, tocar una fila abre el detalle, que no trae acciones. Desactivar, cambiar contraseña o eliminar sólo se puede deslizando la fila a la izquierda.

- El aviso de deslizar ayuda, pero no es accesible con lector de pantalla o con control por interruptor.

**Corrección propuesta:** la misma de A1. Poner las acciones también en el modal de detalle resuelve los dos casos.

## P3

- **A8. Encabezados de página inconsistentes.**
  - Inicio, Usuarios, Carreras, Materias y Academias usan `PageHeader`.
  - Horarios, Calendario, Grupos, Aulas y el detalle de grupo usan un `h1` propio, con otro tamaño y a veces en `text-primary-ink`.
  - «Gestión de Horarios» lleva mayúscula de título.
  - `CalendarioEscolar.jsx:18` tiene un subtítulo vacío.
- **A9. Indicadores que sólo aparecen con hover.** El «+» de las celdas vacías (`GridHorario.jsx:161`) y el lápiz de los bloques (`TarjetaMateria.jsx:23`) sólo aparecen con hover. En tableta, el modo edición se ve como una cuadrícula vacía sin pistas.
- **A10. Botones de filtro sin `aria-pressed`.** Afecta a los filtros de rol de Usuarios y a «Vista por docente/grupo» de Horarios, que indican el estado sólo con color.
- **A11. Errores silenciados al cargar carreras.** En `FiltrosGrupo.jsx:12`, `FormCrearGrupo.jsx:37`, `ModalAsignarAlumnos.jsx:32` y `ModalAgregarMaterias.jsx:38`, el error se descarta y el selector queda vacío sin explicación.
- **A12. Datos de otro grupo mientras carga.** `GrupoDetalle.jsx:45` y `AcademiaDetalle.jsx:21` sólo muestran «Cargando…» si no hay nada en memoria. Al pasar de un grupo a otro se ven por un momento los datos del anterior.

## Fuera de alcance

- **Rendimiento:** `GET /usuarios` trae a todos los usuarios sin paginar y el filtro corre en cada tecla. No es un problema de UX hoy, pero lo será con varios miles de alumnos.
- **Componentes compartidos:** `Modal`, `PeriodoEscolarCard` y `CalendarioClases` se usan también en otros roles. No se auditaron aquí.

## Correcciones aprobadas

Los doce puntos (A1 a A12) se aprobaron y se corrigieron:

- **A1.** Las cuatro acciones de la tabla de Usuarios quedan siempre visibles (`Usuarios.jsx`).
- **A2.** Usuarios y Materias muestran «Cargando…» y, si la consulta falla, un aviso con «Reintentar» en lugar de la lista vacía (`Usuarios.jsx`, `Materias.jsx`). Lo cubre la prueba `tests/materias-pausa.test.jsx`.

- **A3.** La búsqueda de Usuarios compara nombre, número de control, usuario y correo, sin distinguir acentos ni mayúsculas. Lo cubre `tests/usuarios-busqueda.test.jsx`.
- **A6.** Usuarios muestra los roles con su nombre (Administración, Jefe de carrera, Docente, Alumno) en la tabla, la lista móvil, el detalle, los filtros y el formulario. El mapa vive en `lib/roles.js` y lo comparten `BaseLayout.jsx` y `MiPerfil.jsx`.

- **A4.** Por debajo de 1280 px, al abrir el editor de Horarios la página se desplaza hasta él y le pasa el foco (`HorariosPage.jsx`).
- **A5.** Los avisos de error de Horarios, Grupos, detalle de grupo, Academias y Aulas tienen `role="alert"`, y su ✕ es un botón `ghost` con `aria-label="Cerrar aviso"`.
- **A7.** El detalle del usuario trae las mismas acciones que el deslizamiento (Editar, Carreras, Aprobar, Desactivar, Código de acceso o Contraseña, Eliminar). Lo cubre `tests/usuarios-busqueda.test.jsx`.

- **A8.** Horarios, Calendario escolar, Grupos y Aulas usan `PageHeader`; el detalle de grupo y el de academia usan su mismo estilo de título. «Gestión de Horarios» pasa a «Horarios» y el Calendario tiene subtítulo.
- **A9.** En modo edición, el «+» de las celdas vacías y el lápiz de los bloques se ven tenues siempre y completos con hover o foco.
- **A10.** Los filtros de rol de Usuarios y «Vista por docente/grupo» de Horarios llevan `aria-pressed`.
- **A11.** Si fallan las carreras, alumnos o materias en Grupos (filtros, crear grupo, asignar alumnos, agregar materias), se dice en pantalla en lugar de dejar el selector vacío.
- **A12.** El detalle de grupo y el de academia muestran «Cargando…» hasta tener el que pide la dirección, y «no encontrado» si falla. Lo cubre `tests/grupo-detalle-carga.test.jsx`.
