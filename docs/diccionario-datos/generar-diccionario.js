// Genera docs/diccionario-datos/Diccionario-de-datos-SICAT.docx a partir del
// esquema de Prisma (backend/prisma/schema.prisma) y de descripciones.js.
// Antes: generar-diagramas.js. Uso (desde la raíz):
//   NODE_PATH=frontend/node_modules node docs/diccionario-datos/generar-diccionario.js
const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Header, Footer, AlignmentType, HeadingLevel,
  LevelFormat, PageNumber, Table, TableRow, TableCell, WidthType, BorderStyle, ShadingType,
  TableOfContents, TabStopType,
} = require('docx')

const RAIZ = path.resolve(__dirname, '../..')
const { Prisma } = require(path.join(RAIZ, 'backend/node_modules/@prisma/client'))
const { AREAS, TABLAS, CAMPOS, ENUMS } = require('./descripciones')
const LOGO = path.join(RAIZ, 'frontend/src/logoTec')
const DIAGRAMAS = path.join(__dirname, 'diagramas')
const SALIDA = path.join(__dirname, 'Diccionario-de-datos-SICAT.docx')
const ESQUEMA = fs.readFileSync(path.join(RAIZ, 'backend/prisma/schema.prisma'), 'utf8')

const AZUL = '1F3F7A', GRIS = '5A6573', FUENTE = 'Arial', MONO = 'Consolas', ANCHO = 9360

// ---------- datos del esquema ----------
const DM = Prisma.dmmf.datamodel
const MODELOS = Object.fromEntries(DM.models.map((m) => [m.name, m]))
const enumerados = new Set(DM.enums.map((e) => e.name))
const migraciones = fs.readdirSync(path.join(RAIZ, 'backend/prisma/migrations')).filter((d) => /^\d/.test(d))
// Relaciones muchos a muchos implícitas: Prisma crea la tabla `_<relación>` con
// columnas A y B (A apunta al modelo que va primero en orden alfabético).
const UNIONES = []
for (const m of DM.models) for (const f of m.fields) {
  if (f.kind !== 'object' || !f.isList) continue
  const otro = MODELOS[f.type].fields.find((g) => g.relationName === f.relationName && g !== f)
  if (!otro || !otro.isList || UNIONES.some((u) => u.nombre === `_${f.relationName}`)) continue
  const [a, b] = [m.name, f.type].sort()
  const campo = (mod) => (mod === m.name ? `${m.name}.${f.name}` : `${f.type}.${otro.name}`)
  UNIONES.push({ nombre: `_${f.relationName}`, a, b, campos: `${campo(a)}, ${campo(b)}` })
}
let commit = ''
try { commit = execSync('git log -1 --format=%h -- backend/prisma/schema.prisma', { cwd: RAIZ }).toString().trim() } catch { /* sin git */ }

// Prisma entrega los comentarios con saltos reales o con la secuencia literal \n.
const sinSaltos = (t) => (t || '').replace(/\s*(\n|\\n)\s*/g, ' ').trim()
const indicesDe = (modelo) => {
  const bloque = ESQUEMA.match(new RegExp(`\\nmodel ${modelo} \\{([\\s\\S]*?)\\n\\}`))[1]
  return [...bloque.matchAll(/@@index\(\[([^\]]+)\]/g)].map((m) => m[1].split(',').map((s) => s.trim()))
}

function tipoPg(f) {
  let t
  if (f.nativeType) {
    const [n, args] = f.nativeType
    t = { VarChar: 'varchar', Char: 'char', Date: 'date', Text: 'text' }[n] || n.toLowerCase()
    if (args && args.length) t += `(${args.join(',')})`
  } else if (f.kind === 'enum') t = f.type
  else t = { String: 'text', Int: 'integer', Float: 'double precision', Boolean: 'boolean', DateTime: 'timestamp(3)', Json: 'jsonb', Bytes: 'bytea', BigInt: 'bigint', Decimal: 'numeric' }[f.type] || f.type
  return f.isList ? `${t}[]` : t
}

function predeterminado(f) {
  if (f.isUpdatedAt) return 'se actualiza solo'
  if (!f.hasDefaultValue) return ''
  const d = f.default
  if (d && typeof d === 'object' && !Array.isArray(d)) return { autoincrement: 'autoincremental', now: 'now()', uuid: 'uuid', cuid: 'cuid' }[d.name] || `${d.name}()`
  if (Array.isArray(d)) return d.length ? `{${d.join(', ')}}` : '{} (vacío)'
  if (typeof d === 'boolean') return d ? 'true' : 'false'
  return String(d)
}

const ALBORRAR = { Cascade: 'se borran en cascada', SetNull: 'el campo queda vacío', Restrict: 'no se permite borrar', NoAction: 'no se permite borrar', SetDefault: 'toma el valor predeterminado' }
const accionBorrar = (rel, opcional) => ALBORRAR[rel.relationOnDelete || (opcional ? 'SetNull' : 'Restrict')]

/** Llaves foráneas del modelo: campo → { destino, relacion }. */
function foraneas(m) {
  const mapa = new Map()
  for (const r of m.fields.filter((f) => f.kind === 'object' && f.relationFromFields && f.relationFromFields.length))
    r.relationFromFields.forEach((c, i) => mapa.set(c, { destino: r.type, campoDestino: r.relationToFields[i], relacion: r }))
  return mapa
}

const referenciasA = (modelo) => DM.models.flatMap((m) => m.fields
  .filter((f) => f.kind === 'object' && f.type === modelo && f.relationFromFields && f.relationFromFields.length)
  .map((f) => `\`${m.name}.${f.relationFromFields.join(', ')}\``))

function descripcionCampo(m, f, fk) {
  if (f.documentation) return sinSaltos(f.documentation)
  const propia = CAMPOS[m.name] && CAMPOS[m.name][f.name]
  if (propia) return propia
  if (fk.has(f.name)) {
    const { destino, relacion } = fk.get(f.name)
    const [rel, dst] = [relacion.name.toLowerCase(), destino.toLowerCase()]
    // Sólo se nombra el papel cuando dice algo más que la tabla (docente, creadoPor...).
    const papel = dst.startsWith(rel) || rel.startsWith(dst) ? '' : `${relacion.name[0].toUpperCase()}${relacion.name.slice(1)}: `
    return papel ? `${papel}referencia a \`${destino}\`.` : `Referencia a \`${destino}\`.`
  }
  if (f.name === 'id') return 'Identificador.'
  if (f.name === 'createdAt') return 'Fecha y hora de creación.'
  if (f.name === 'updatedAt') return 'Fecha y hora de la última modificación.'
  return ''
}

// ---------- piezas ----------
let lista = 0
function runs(texto, base = {}) {
  return texto.split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean).map((t) => {
    if (t.startsWith('**')) return new TextRun({ ...base, text: t.slice(2, -2), bold: true })
    if (t.startsWith('`')) return new TextRun({ ...base, text: t.slice(1, -1), font: MONO, size: base.size || 21, color: '1C2430' })
    return new TextRun({ ...base, text: t })
  })
}
const h1 = (t, salto = true) => new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: salto, children: [new TextRun(t)] })
const h2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] })
const p = (t, o = {}) => new Paragraph({ spacing: { after: 120 }, ...o, children: runs(t) })
const vinetas = (items, size) => items.map((t, i) => new Paragraph({ numbering: { reference: 'vinetas', level: 0 }, spacing: { after: i === items.length - 1 ? 160 : 40 }, children: runs(t, size ? { size } : {}) }))
const borde = { style: BorderStyle.SINGLE, size: 4, color: 'C9D6EA' }
const bordes = { top: borde, bottom: borde, left: borde, right: borde }
function nota(texto) {
  return [new Table({
    width: { size: ANCHO, type: WidthType.DXA }, columnWidths: [ANCHO],
    rows: [new TableRow({ children: [new TableCell({
      width: { size: ANCHO, type: WidthType.DXA }, borders: bordes, shading: { fill: 'EEF3FA', type: ShadingType.CLEAR, color: 'auto' },
      margins: { top: 100, bottom: 100, left: 160, right: 160 },
      children: [new Paragraph({ children: [new TextRun({ text: 'Nota: ', bold: true, color: AZUL }), ...runs(texto)] })],
    })] })],
  }), new Paragraph({ spacing: { after: 80 }, children: [] })]
}
function tabla(encabezados, filas, anchos, size = 19) {
  const celda = (t, cab, w) => new TableCell({
    width: { size: w, type: WidthType.DXA }, borders: bordes,
    shading: cab ? { fill: 'DCE6F4', type: ShadingType.CLEAR, color: 'auto' } : undefined,
    margins: { top: 50, bottom: 50, left: 90, right: 90 },
    children: [new Paragraph({ children: runs(t, cab ? { bold: true, size } : { size }) })],
  })
  return [new Table({
    width: { size: ANCHO, type: WidthType.DXA }, columnWidths: anchos,
    rows: [
      new TableRow({ tableHeader: true, children: encabezados.map((t, i) => celda(t, true, anchos[i])) }),
      ...filas.map((f) => new TableRow({ cantSplit: true, children: f.map((t, i) => celda(t, false, anchos[i])) })),
    ],
  }), new Paragraph({ spacing: { after: 120 }, children: [] })]
}
const img = (f, w, h) => new ImageRun({ type: 'png', data: fs.readFileSync(path.join(LOGO, f)), transformation: { width: w, height: h }, altText: { title: f, description: f, name: f } })
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
let figuras = 0
function figura(archivo, pie) {
  const datos = fs.readFileSync(path.join(DIAGRAMAS, `${archivo}.png`))
  const ancho = datos.readUInt32BE(16) / 2, alto = datos.readUInt32BE(20) / 2
  const k = Math.min(600 / ancho, 780 / alto, 1)
  figuras += 1
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 60 }, children: [new ImageRun({ type: 'png', data: datos, transformation: { width: Math.round(ancho * k), height: Math.round(alto * k) }, altText: { title: pie, description: pie, name: archivo } })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [new TextRun({ text: `Figura ${figuras}. ${pie}`, italics: true, size: 18, color: GRIS })] }),
  ]
}

// ---------- portada ----------
const centro = (text, o = {}, after = 120) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after }, children: [new TextRun({ text, ...o })] })
const portada = [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 400, after: 600 }, children: [img('itsco-logo.png', 110, 110), new TextRun('          '), img('sev-logo.png', 200, 95)] }),
  centro('INSTITUTO TECNOLÓGICO SUPERIOR DE COSAMALOAPAN', { bold: true, size: 26 }),
  centro('Ingeniería en Sistemas Computacionales', { size: 22, color: GRIS }, 1400),
  centro('DICCIONARIO DE DATOS', { bold: true, size: 52, color: AZUL }, 200),
  centro('SICAT', { bold: true, size: 36 }),
  centro('Sistema de Control de Asistencias y Tareas', { size: 28 }, 1800),
  centro('Tablas, campos, llaves, relaciones y diagramas entidad-relación', { size: 22, color: GRIS }, 80),
  centro('Versión 1.0 · Diciembre de 2026', { size: 22, color: GRIS }, 80),
]

// ---------- contenido ----------
const C = []
const add = (...xs) => xs.flat().forEach((x) => C.push(x))
const nCampos = DM.models.reduce((s, m) => s + m.fields.filter((f) => f.kind !== 'object').length, 0)
const nRelaciones = DM.models.reduce((s, m) => s + m.fields.filter((f) => f.kind === 'object' && f.relationFromFields && f.relationFromFields.length).length, 0)

add(new Paragraph({ spacing: { before: 120, after: 240 }, children: [new TextRun({ text: 'Contenido', bold: true, size: 34, color: AZUL })] }),
  new TableOfContents('Contenido', { hyperlink: true, headingStyleRange: '1-2' }))

add(h1('1. Introducción'),
  h2('1.1 Propósito'),
  p('Este documento describe la base de datos de SICAT (Sistema de Control de Asistencias y Tareas): cada tabla, sus campos con su tipo, si aceptan valores vacíos, sus llaves y valores predeterminados, y cómo se relacionan las tablas entre sí. Sirve para dar mantenimiento al sistema, escribir consultas o reportes y evaluar el diseño de la base.'),
  h2('1.2 Alcance y fuente'),
  ...tabla(['Dato', 'Valor'], [
    ['Gestor de base de datos', 'PostgreSQL 14 o posterior (en producción, Neon).'],
    ['Fuente', `\`backend/prisma/schema.prisma\`${commit ? `, commit \`${commit}\`` : ''}. El documento se genera desde el esquema, así que coincide con él.`],
    ['Tablas', `${DM.models.length}, más ${UNIONES.length} tablas de unión que crea Prisma (Anexo B)`],
    ['Campos', `${nCampos}`],
    ['Llaves foráneas', `${nRelaciones}`],
    ['Enumeraciones', `${DM.enums.length} (Anexo A)`],
    ['Migraciones aplicadas', `${migraciones.length}, en \`backend/prisma/migrations\``],
  ], [3000, 6360]),
  ...nota('para regenerar el documento después de cambiar el esquema, ejecuta desde la raíz del repositorio `generar-diagramas.js` y luego `generar-diccionario.js`, ambos en `docs/diccionario-datos` (con `NODE_PATH=frontend/node_modules`). Las descripciones que no están como comentario `///` en el esquema se editan en `descripciones.js`.'),
  h2('1.3 Organización'),
  p('El capítulo 3 resume todas las tablas y muestra el diagrama general. Los capítulos 4 a 17 agrupan las tablas por área funcional: cada uno abre con su diagrama entidad-relación y luego describe cada tabla. El Anexo A lista los valores de cada enumeración y el Anexo B, las tablas internas.'),
)

add(h1('2. Convenciones'),
  h2('2.1 Nombres'),
  ...vinetas([
    'Las tablas se llaman igual que el modelo de Prisma, en singular y con mayúscula inicial (`Usuario`, `ClaseSesion`). En SQL se escriben entre comillas: `SELECT * FROM "Usuario"`.',
    'Los campos usan camelCase en español (`numeroControl`, `fechaLimite`); también requieren comillas en SQL cuando tienen mayúsculas.',
    'Una llave foránea termina en `Id` y apunta al campo `id` de otra tabla (`grupoId` → `Grupo.id`).',
    'No hay vistas ni procedimientos almacenados: las reglas de negocio están en el backend (ver el Manual técnico).',
  ]),
  h2('2.2 Columnas de las tablas de campos'),
  ...tabla(['Columna', 'Significado'], [
    ['Campo', 'Nombre de la columna.'],
    ['Tipo', 'Tipo en PostgreSQL. `[]` indica un arreglo.'],
    ['Nulo', '**Sí** si puede quedar vacío (NULL); **No** si es obligatorio.'],
    ['Llave', '**PK**: llave primaria. **FK**: llave foránea, con la tabla a la que apunta. **UQ**: valor único.'],
    ['Predet.', 'Valor que toma si no se indica uno al insertar.'],
    ['Descripción', 'Qué guarda el campo.'],
  ], [2000, 7360]),
  h2('2.3 Tipos de datos'),
  ...tabla(['Tipo PostgreSQL', 'Tipo en Prisma', 'Uso'], [
    ['`integer`', '`Int`', 'Identificadores, contadores, porcentajes.'],
    ['`double precision`', '`Float`', 'Calificaciones con decimales y niveles de confianza.'],
    ['`text`, `varchar(n)`, `char(n)`', '`String`', 'Texto; `varchar(n)` limita el largo a n caracteres.'],
    ['`boolean`', '`Boolean`', 'Verdadero o falso.'],
    ['`timestamp(3)`', '`DateTime`', 'Fecha y hora en UTC, con milisegundos.'],
    ['`date`', '`DateTime @db.Date`', 'Sólo fecha.'],
    ['`jsonb`', '`Json`', 'Datos estructurados (resúmenes, rúbricas, metadatos).'],
    ['`bytea`', '`Bytes`', 'Contenido de archivos: entregas, justificantes, fotos y actas.'],
    ['Nombre de enumeración', '`enum`', 'Lista cerrada de valores (Anexo A).'],
  ], [2700, 2400, 4260]),
  ...nota('algunas fechas se guardan como texto `AAAA-MM-DD` y algunas horas como `HH:MM` (por ejemplo en suspensiones, reuniones y horarios) para que no cambien con la zona horaria. Se interpretan en la zona del plantel (America/Mexico_City).'),
  h2('2.4 Qué pasa al borrar un registro referenciado'),
  ...tabla(['Regla', 'Efecto en la tabla que apunta'], [
    ['se borran en cascada', 'Sus registros se borran junto con el registro referenciado.'],
    ['el campo queda vacío', 'La llave foránea se pone en NULL y el registro se conserva.'],
    ['no se permite borrar', 'La base rechaza el borrado mientras existan registros que apunten a él.'],
  ], [3000, 6360]),
)

// 3. Resumen
const capitulo0 = 4
add(h1('3. Resumen de tablas'),
  ...tabla(['Cap.', 'Tabla', 'Descripción', 'Campos'],
    AREAS.flatMap((a, i) => a.tablas.map((t) => [`${capitulo0 + i}`, `\`${t}\``, TABLAS[t], `${MODELOS[t].fields.filter((f) => f.kind !== 'object').length}`])),
    [700, 2700, 5100, 860], 18),
  h2('3.1 Diagrama general'),
  p('Relaciones principales entre las tablas centrales. Para que se lea, omite las referencias a `Usuario` (casi todas las tablas tienen alguna) y las que repiten un camino, como `ClaseSesion.materiaId`, que ya llega por `HorarioMateria`. Cada área tiene su diagrama completo.'),
  ...figura('general', 'Diagrama entidad-relación general.'),
  ...tabla(['Notación', 'Significado'], [
    ['Raya doble ( ‖ ) del lado de la tabla referenciada', 'Uno, obligatorio: cada registro hijo apunta siempre a uno.'],
    ['Círculo y raya ( o| )', 'Cero o uno: la llave foránea puede quedar vacía.'],
    ['Pata de gallo del lado del hijo', 'Muchos: un registro referenciado puede tener varios hijos.'],
    ['`PK` / `FK` / `PK·FK` en la caja', 'Llave primaria, foránea, o campo que es ambas. Junto a cada FK aparece la tabla a la que apunta, aunque esté en otra área.'],
  ], [4200, 5160]),
)

// 4..: áreas
AREAS.forEach((area, i) => {
  const n = capitulo0 + i
  add(h1(`${n}. ${area.nombre}`), p(area.intro),
    ...figura(slug(area.nombre), `Diagrama entidad-relación: ${area.nombre.toLowerCase()}.`))
  area.tablas.forEach((t, j) => {
    const m = MODELOS[t]
    const fk = foraneas(m)
    const pk = m.primaryKey ? m.primaryKey.fields : m.fields.filter((f) => f.isId).map((f) => f.name)
    add(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(`${n}.${j + 1} ${t}`)] }),
      p(`**${TABLAS[t]}**${m.documentation ? ' ' + sinSaltos(m.documentation) : ''}`))
    const filas = m.fields.filter((f) => f.kind !== 'object').map((f) => {
      const llaves = []
      if (pk.includes(f.name)) llaves.push('PK')
      if (fk.has(f.name)) llaves.push(`FK → ${fk.get(f.name).destino}`)
      if (f.isUnique) llaves.push('UQ')
      return [`\`${f.name}\``, tipoPg(f), f.isRequired ? 'No' : 'Sí', llaves.join(', '), predeterminado(f), descripcionCampo(m, f, fk)]
    })
    add(...tabla(['Campo', 'Tipo', 'Nulo', 'Llave', 'Predet.', 'Descripción'], filas, [1750, 1350, 560, 1400, 1150, 3150], 16))
    const llaves = [`**Llave primaria:** ${pk.map((c) => `\`${c}\``).join(', ')}${pk.length > 1 ? ' (compuesta)' : ''}.`]
    const unicos = m.uniqueIndexes.map((u) => `(${u.fields.map((c) => `\`${c}\``).join(', ')})`)
    if (unicos.length) llaves.push(`**Valores únicos en conjunto:** ${unicos.join('; ')}.`)
    const indices = indicesDe(t).map((ix) => `(${ix.map((c) => `\`${c}\``).join(', ')})`)
    if (indices.length) llaves.push(`**Índices:** ${indices.join('; ')}.`)
    for (const r of m.fields.filter((f) => f.kind === 'object' && f.relationFromFields && f.relationFromFields.length)) {
      const opcional = r.relationFromFields.every((c) => !m.fields.find((f) => f.name === c).isRequired)
      llaves.push(`**Llave foránea:** \`${r.relationFromFields.join(', ')}\` → \`${r.type}.${r.relationToFields.join(', ')}\`; al borrar el registro de \`${r.type}\`, ${accionBorrar(r, opcional)}.`)
    }
    const refs = referenciasA(t)
    if (refs.length) llaves.push(`**Referenciada por:** ${refs.join(', ')}.`)
    add(...vinetas(llaves, 19))
  })
})

// Anexos
add(h1('Anexo A. Enumeraciones'),
  p('Valores permitidos de cada tipo enumerado. En PostgreSQL cada uno es un tipo `enum` con el mismo nombre.'),
  ...tabla(['Enumeración', 'Uso', 'Valores', 'Usada en'], DM.enums.map((e) => [
    `\`${e.name}\``,
    ENUMS[e.name] || sinSaltos(e.documentation),
    e.values.map((v) => v.name).join(', '),
    DM.models.flatMap((m) => m.fields.filter((f) => f.type === e.name).map((f) => `${m.name}.${f.name}`)).join(', '),
  ]), [2100, 2300, 2960, 2000], 16),
)
add(h1('Anexo B. Tablas internas'),
  ...tabla(['Tabla', 'Descripción'], [
    ['`_prisma_migrations`', 'La crea Prisma. Registra cada migración aplicada (nombre, fecha, suma de verificación). No se edita a mano: `prisma migrate deploy` la consulta para saber qué falta aplicar. Viaja en los respaldos, así que una base restaurada queda al día con sus migraciones.'],
  ], [2600, 6760]),
  h2('B.1 Tablas de unión (muchos a muchos)'),
  p('Prisma crea una tabla por cada relación muchos a muchos sin modelo propio. Todas tienen dos columnas `integer` obligatorias: `A`, que apunta a la tabla que va primero en orden alfabético, y `B`, que apunta a la otra. La pareja (`A`, `B`) no se repite (llave primaria o índice único, según la versión de Prisma con que se creó) y `B` tiene un índice. Ambas llaves foráneas borran en cascada: al borrar cualquiera de los dos registros desaparece el vínculo, no el otro registro.'),
  ...tabla(['Tabla', '`A` →', '`B` →', 'Campos en el esquema', 'Qué une'], UNIONES.map((u) => [
    `\`${u.nombre}\``, `\`${u.a}.id\``, `\`${u.b}.id\``, u.campos,
    { _DocenteAcademia: 'Docentes que pertenecen a cada academia.', _MateriaAcademia: 'Materias de cada academia.', _DocenteGrupo: 'Docentes asignados a cada grupo.', _GrupoMateria: 'Materias de cada grupo.' }[u.nombre] || '',
  ]), [1900, 1500, 1500, 2460, 2000], 17),
  p('No hay otras tablas fuera de las descritas en este documento.'),
)

// ---------- documento ----------
const encabezado = new Header({ children: [new Paragraph({
  tabStops: [{ type: TabStopType.RIGHT, position: ANCHO }],
  border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: AZUL, space: 4 } },
  children: [img('itsco-logo.png', 30, 30), new TextRun(' '), img('sev-logo.png', 62, 29), new TextRun({ text: '\tSICAT · Diccionario de datos', size: 18, color: GRIS })],
})] })
const gris = (o) => new TextRun({ size: 18, color: GRIS, ...o })
const pie = new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [
  gris({ text: 'Página ' }), gris({ children: [PageNumber.CURRENT] }), gris({ text: ' de ' }), gris({ children: [PageNumber.TOTAL_PAGES] }),
] })] })
const vacio = () => new Header({ children: [new Paragraph({ children: [] })] })
const pagina = { size: { width: 12240, height: 15840 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } }

const doc = new Document({
  creator: 'SICAT', title: 'Diccionario de datos de SICAT', description: 'Tablas, campos, llaves y relaciones de la base de datos de SICAT',
  features: { updateFields: !process.env.SIN_ACTUALIZAR },
  styles: {
    default: { document: { run: { font: FUENTE, size: 22 } } },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: FUENTE, size: 34, bold: true, color: AZUL }, paragraph: { spacing: { before: 120, after: 240 }, keepNext: true, outlineLevel: 0 } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: FUENTE, size: 27, bold: true, color: AZUL }, paragraph: { spacing: { before: 300, after: 120 }, keepNext: true, outlineLevel: 1 } },
    ],
  },
  numbering: { config: [
    { reference: 'vinetas', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] },
  ] },
  sections: [
    { properties: { page: pagina }, headers: { default: vacio() }, children: portada },
    { properties: { page: { ...pagina, pageNumbers: { start: 1 } } }, headers: { default: encabezado }, footers: { default: pie }, children: C },
  ],
})

void lista
Packer.toBuffer(doc).then((b) => { fs.writeFileSync(SALIDA, b); console.log('ok', SALIDA, `${DM.models.length} tablas, ${nCampos} campos`) })
