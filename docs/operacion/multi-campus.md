# Multi-campus: qué tendría que volverse configurable

> **Estado:** análisis. No hay nada implementado.

SICAT hoy supone **un solo instituto**, el Instituto Tecnológico Superior de Cosamaloapan, y una sola base de datos. Abajo está lo que habría que parametrizar para usarlo en otro campus o en varios a la vez.

## 1. Identidad institucional en documentos

| Qué | Dónde está fijo hoy |
| --- | --- |
| Nombre del instituto | `backend/src/reportes/formato-institucional.ts` (`INSTITUCION`), `backend/src/jefes-carrera/reporte-parcial.service.ts:349`, `frontend/src/lib/actaReunion.js` (`INSTITUTO`), `frontend/src/lib/avisoPrivacidad.js`, `frontend/src/pages/ReporteParcialSemestre.jsx` |
| Logotipos ITSCO y SEV | `backend` (`itsco-logo.png`, `sev-logo.png`; proporción `SEV_PROPORCION`), `frontend/src/logoTec/*` (`ActaDocumento.jsx`, `actaReunion.js`, `ReporteParcialSemestre.jsx`: escudo y símbolo TecNM) |
| Código y revisión del formato **F01PSA01.02** | `formato-institucional.ts`, `actaReunion.js`, `ActaDocumento.jsx` |
| Plantilla del reporte parcial (posiciones de los logotipos en EMU) | `reporte-parcial.service.ts:785-830` |
| Aviso de privacidad (responsable, domicilio) | `frontend/src/lib/avisoPrivacidad.js` |

**Cómo hacerlo configurable:** una tabla `Institucion` o un archivo de configuración con estos campos:

- nombre;
- siglas;
- dependencia (SEV u otra estatal);
- los logotipos en bytea, con su proporción;
- el código del formato y su revisión;
- los datos del aviso de privacidad.

Backend y frontend leerían esos datos de un `GET /institucion` en lugar de las constantes. Cada campus tiene su propio SGI, así que el código del formato (F01PSA01.02) **no** se puede dar por igual entre campus.

## 2. Calendario y reglas académicas

| Qué | Dónde está fijo hoy |
| --- | --- |
| Periodos enero–junio (`AAAA-A`) y agosto–diciembre (`AAAA-B`); julio cuenta con el B | `backend/src/common/periodo.util.ts` |
| Periodo vigente en una **variable global del proceso** (`periodoVigente`) | `periodo.util.ts`. Es incompatible con varios campus en el mismo backend |
| Tope de 12 semestres al promover | `backend/src/periodos/ciclo-periodo.util.ts`, `CierrePeriodo.jsx` |
| Reglas de cierre de curso TecNM (oportunidades, mínimo aprobatorio de 70) | `backend/src/common/cierre-curso.util.ts`, `frontend/src/pages/docente/CierreCurso.jsx` |
| Modalidades Escolarizado y Mixto (regla de 16 sábados) | `PeriodosService`, `lib/periodo.js` |
| Zona horaria `America/Mexico_City` | `backend/src/common/zona-horaria.util.ts` y repetida en `correo-codigos.service.ts`, `reporte-academico.service.ts`, `estados.js`, `TutoriaGrupo.jsx` |
| Ventana de la evaluación docente (28 días antes del cierre y 7 después) y mínimo de 3 respuestas | `evaluacion-docente.service.ts` |

Si todos los campus son del TecNM, las reglas académicas pueden quedarse comunes. Lo que sí cambia por campus son:

- el periodo abierto;
- los días festivos institucionales (`SuspensionInstitucional.fecha` es única **global**);
- posiblemente la zona horaria.

## 3. Datos: separar a cada campus

Hoy ningún modelo tiene campus. Estos campos son únicos en toda la base:

- `Carrera.nombre` y `Carrera.codigo`;
- `Academia.nombre`;
- `Aula.nombre`;
- `Usuario.email`, `Usuario.numeroControl` y `Usuario.username`;
- `SuspensionInstitucional.fecha`;
- la clave de `PeriodoEscolar`.

Hay dos caminos:

1. **Una instancia por campus.** Una base de datos y un despliegue en Render y Cloudflare por campus, con la identidad (punto 1) en variables de entorno o en la base.
   - Casi no toca el esquema: es lo más barato y lo más seguro, sin riesgo de que un campus vea datos de otro.
   - Cuesta un despliegue más por campus.
2. **Una sola base con `campusId`.**
   - Requiere agregar `campusId` a Carrera, Academia, Aula, PeriodoEscolar, SuspensionInstitucional y Usuario (o una tabla usuario–campus).
   - Las unicidades pasan a ser compuestas (`@@unique([campusId, codigo])`, etc.).
   - Hay que filtrar por campus en **todos** los servicios y guards.
   - Se necesita un rol nuevo de administración central.
   - `periodoVigente` tiene que dejar de ser global.
   - Es mucho más trabajo y más riesgo de fuga de datos entre campus.

**Recomendación:** el camino 1, salvo que haya un requisito real de ver varios campus juntos.

## 4. Correo, dominio y despliegue

Esto ya es configurable por variables de entorno, en cada instancia:

- `CORREO_INSTITUCIONAL_DOMINIO` (hoy `itsco.edu.mx`);
- el remitente y SMTP;
- la URL pública del frontend;
- las claves VAPID;
- `SENTRY_DSN`;
- los respaldos a R2.

**Falta** el nombre de la PWA, en `manifest`, `index.html` y el texto «SICAT» de los correos, si otro campus quiere otra marca.

## 5. Contenido que menciona al campus

- Los manuales de usuario (`docs/manual-usuario`) y los videos tutoriales (`frontend/public/tutoriales`) muestran el logotipo y los datos de Cosamaloapan, y habría que regenerarlos.
- El texto «Cómo funciona SICAT» (`onboarding/recorridos.js`) es genérico.
