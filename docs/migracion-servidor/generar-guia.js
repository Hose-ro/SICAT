// Genera docs/migracion-servidor/Guia-de-migracion-SICAT.docx
// Uso: NODE_PATH=frontend/node_modules node docs/migracion-servidor/generar-guia.js
const fs = require('fs')
const path = require('path')
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Header, Footer, AlignmentType, HeadingLevel,
  LevelFormat, PageNumber, Table, TableRow, TableCell, WidthType, BorderStyle, ShadingType,
  TableOfContents, TabStopType,
} = require('docx')

const RAIZ = path.resolve(__dirname, '../..')
const LOGO = path.join(RAIZ, 'frontend/src/logoTec')
const SALIDA = path.join(__dirname, 'Guia-de-migracion-SICAT.docx')

const AZUL = '1F3F7A'
const GRIS = '5A6573'
const FUENTE = 'Arial'
const MONO = 'Consolas'
const ANCHO = 9360

// ---------- piezas ----------
let lista = 0

/** Texto con **negritas** y `código`. */
function runs(texto, base = {}) {
  return texto.split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean).map((t) => {
    if (t.startsWith('**')) return new TextRun({ ...base, text: t.slice(2, -2), bold: true })
    if (t.startsWith('`')) return new TextRun({ ...base, text: t.slice(1, -1), font: MONO, size: (base.size || 22) - 2, color: '1C2430' })
    return new TextRun({ ...base, text: t })
  })
}
const h1 = (t, salto = true) => new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: salto, children: [new TextRun(t)] })
const h2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] })
const p = (t) => new Paragraph({ spacing: { after: 120 }, children: runs(t) })
const vinetas = (items) => items.map((t, i) => new Paragraph({ numbering: { reference: 'vinetas', level: 0 }, spacing: { after: i === items.length - 1 ? 160 : 60 }, children: runs(t) }))
function pasos(items) {
  lista += 1
  return items.map((t, i) => new Paragraph({ numbering: { reference: 'pasos', level: 0, instance: lista }, spacing: { after: i === items.length - 1 ? 160 : 60 }, children: runs(t) }))
}
const borde = { style: BorderStyle.SINGLE, size: 4, color: 'C9D6EA' }
const bordes = { top: borde, bottom: borde, left: borde, right: borde }
function caja(children, fill) {
  return [new Table({
    width: { size: ANCHO, type: WidthType.DXA }, columnWidths: [ANCHO],
    rows: [new TableRow({ children: [new TableCell({
      width: { size: ANCHO, type: WidthType.DXA }, borders: bordes,
      shading: { fill, type: ShadingType.CLEAR, color: 'auto' },
      margins: { top: 100, bottom: 100, left: 160, right: 160 }, children,
    })] })],
  }), new Paragraph({ spacing: { after: 80 }, children: [] })]
}
const nota = (texto, titulo = 'Nota') => caja([new Paragraph({ children: [new TextRun({ text: `${titulo}: `, bold: true, color: AZUL }), ...runs(texto)] })], 'EEF3FA')
const importante = (texto) => caja([new Paragraph({ children: [new TextRun({ text: 'Importante: ', bold: true, color: '9A3412' }), ...runs(texto)] })], 'FDF1E7')
/** Bloque de comandos o de archivo, una línea por párrafo. */
const codigo = (texto) => caja(texto.replace(/^\n|\n\s*$/g, '').split('\n').map((l) =>
  new Paragraph({ spacing: { after: 0 }, children: [new TextRun({ text: l || ' ', font: MONO, size: 17 })] })), 'F3F5F8')
function tabla(encabezados, filas, anchos) {
  const celda = (t, cab, w) => new TableCell({
    width: { size: w, type: WidthType.DXA }, borders: bordes,
    shading: cab ? { fill: 'DCE6F4', type: ShadingType.CLEAR, color: 'auto' } : undefined,
    margins: { top: 60, bottom: 60, left: 110, right: 110 },
    children: [new Paragraph({ children: runs(t, cab ? { bold: true, size: 19 } : { size: 19 }) })],
  })
  return [new Table({
    width: { size: ANCHO, type: WidthType.DXA }, columnWidths: anchos,
    rows: [
      new TableRow({ tableHeader: true, children: encabezados.map((t, i) => celda(t, true, anchos[i])) }),
      ...filas.map((f) => new TableRow({ cantSplit: true, children: f.map((t, i) => celda(t, false, anchos[i])) })),
    ],
  }), new Paragraph({ spacing: { after: 120 }, children: [] })]
}

// ---------- portada ----------
const img = (f, w, h) => new ImageRun({ type: 'png', data: fs.readFileSync(path.join(LOGO, f)), transformation: { width: w, height: h }, altText: { title: f, description: f, name: f } })
const centro = (text, o = {}, after = 120) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after }, children: [new TextRun({ text, ...o })] })
const portada = [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 400, after: 600 }, children: [img('itsco-logo.png', 110, 110), new TextRun('          '), img('sev-logo.png', 200, 95)] }),
  centro('INSTITUTO TECNOLÓGICO SUPERIOR DE COSAMALOAPAN', { bold: true, size: 26 }),
  centro('Ingeniería en Sistemas Computacionales', { size: 22, color: GRIS }, 1400),
  centro('GUÍA DE MIGRACIÓN', { bold: true, size: 52, color: AZUL }, 120),
  centro('a servidor propio o VPS', { bold: true, size: 34, color: AZUL }, 300),
  centro('SICAT', { bold: true, size: 36 }),
  centro('Sistema de Control de Asistencias y Tareas', { size: 28 }, 1800),
  centro('Documento técnico para el área de sistemas', { size: 22, color: GRIS }, 80),
  centro('Versión 1.1 · Diciembre de 2026', { size: 22, color: GRIS }, 80),
]

// ---------- contenido ----------
const C = []
const add = (...xs) => xs.flat().forEach((x) => C.push(x))

add(new Paragraph({ spacing: { before: 120, after: 240 }, children: [new TextRun({ text: 'Contenido', bold: true, size: 34, color: AZUL })] }), new TableOfContents('Contenido', { hyperlink: true, headingStyleRange: '1-2' }))

// 1
add(h1('1. Introducción'),
  p('Hoy SICAT funciona con tres servicios en la nube: **Cloudflare** publica la página, **Render** ejecuta el servidor de la aplicación (API) y **Neon** guarda la base de datos PostgreSQL. Esta guía explica cómo mover todo a **un solo servidor** administrado por la institución: un VPS rentado o un equipo propio del instituto.'),
  p('Al terminar, el mismo servidor tendrá la base de datos, la API y la página. Los usuarios seguirán entrando a **sicatapp.com** con sus mismas cuentas y contraseñas, y no perderán información.'),
  h2('1.1 A quién va dirigida'),
  p('Al personal de sistemas que se encargue del servidor. Se necesita saber usar una terminal de Linux por SSH y editar archivos de texto. No hace falta conocer el código de SICAT.'),
  h2('1.2 Convenciones'),
  ...vinetas([
    'Los comandos y nombres de archivo aparecen en `letra monoespaciada`, y los bloques sombreados se copian tal cual.',
    'Lo que va entre ángulos, como `<contraseña-bd>`, se reemplaza por el valor real. Los ángulos no se escriben.',
    'Los comandos se ejecutan en el servidor con el usuario `sicat` (sección 4.2), salvo que se indique otra cosa.',
    'Se usa **Ubuntu Server 24.04 LTS**. En otra distribución los pasos son los mismos, pero cambian los nombres de algunos paquetes.',
  ]),
  ...importante('nunca escribas en este documento ni en el repositorio las contraseñas o claves reales. Guárdalas en un gestor de contraseñas de la institución.'),
)

// 2
add(h1('2. Arquitectura actual y de destino'),
  h2('2.1 Qué cambia'),
  ...tabla(['Componente', 'Hoy', 'Después de migrar'], [
    ['Página (frontend)', 'Cloudflare Workers sirve los archivos de `frontend/dist` en **sicatapp.com**.', 'Nginx sirve los mismos archivos desde `/var/www/sicat`.'],
    ['API (backend)', 'Render ejecuta NestJS en **api.sicatapp.com**.', 'PM2 ejecuta NestJS en el puerto 3000 y Nginx lo publica en **api.sicatapp.com**.'],
    ['Base de datos', 'Neon (PostgreSQL administrado, con pooler).', 'PostgreSQL instalado en el servidor, sin pooler.'],
    ['HTTPS', 'Lo dan Cloudflare y Render.', 'Certificados gratuitos de Let\'s Encrypt (Certbot), con renovación automática.'],
    ['DNS', 'Cloudflare.', 'Sigue en Cloudflare; sólo cambian los registros.'],
    ['Respaldos', 'Neon guarda el historial reciente y un workflow de GitHub Actions copia cada noche la base, cifrada, a Cloudflare R2.', 'Un respaldo diario en el servidor y una copia cifrada en el mismo bucket de R2 (secciones 13.1 y 13.2). El workflow de GitHub se desactiva.'],
    ['Monitoreo de errores', 'Sentry, si están definidas `SENTRY_DSN` y `VITE_SENTRY_DSN`.', 'Igual: basta con copiar los mismos valores.'],
  ], [1900, 3500, 3960]),
  h2('2.2 Cómo queda el servidor'),
  ...codigo(`
Navegador ──HTTPS──▶ Nginx (puertos 80 y 443)
                      ├── sicatapp.com      ──▶ /var/www/sicat   (archivos de la página)
                      └── api.sicatapp.com  ──▶ 127.0.0.1:3000   (API NestJS con PM2)
                                                      │
                                                      ▼
                                           PostgreSQL 127.0.0.1:5432 (base "sicat")`),
  h2('2.3 Qué información hay que mover'),
  p('Toda la información de SICAT está en la base de datos: usuarios, grupos, asistencias y calificaciones, y también los **archivos** (entregas de tareas, justificantes, fotos de perfil y actas firmadas), que se guardan dentro de la base. Por eso sólo hay que copiar **la base de datos** y **las variables de entorno**. No hay que copiar carpetas de archivos.'),
  p('Se conservan el mismo dominio y los mismos subdominios, así que **no hay que cambiar el código** de SICAT.'),
)

// 3
add(h1('3. Requisitos'),
  h2('3.1 Servidor'),
  ...tabla(['Recurso', 'Mínimo', 'Recomendado'], [
    ['Procesador', '2 vCPU', '2 a 4 vCPU'],
    ['Memoria RAM', '2 GB, con 2 GB de swap', '4 GB'],
    ['Disco', '40 GB SSD', '80 GB SSD (los archivos de tareas crecen cada semestre)'],
    ['Sistema', 'Ubuntu Server 24.04 LTS de 64 bits', 'Igual'],
    ['Red', 'IP pública fija; puertos 22, 80 y 443 abiertos', 'Igual, con acceso SSH sólo por llave'],
  ], [2200, 3400, 3760]),
  ...nota('con menos de 2 GB de RAM, la compilación de la página (`npm run build`) puede fallar por falta de memoria. La sección 4.5 agrega memoria swap para evitarlo.'),
  h2('3.2 VPS o servidor propio'),
  ...tabla(['Opción', 'Ventajas', 'Qué cuidar'], [
    ['VPS rentado (cualquier proveedor que ofrezca Ubuntu 24.04)', 'IP pública incluida, buena conexión, energía y hardware a cargo del proveedor. Se contrata en minutos.', 'Pago mensual. Activa los respaldos o snapshots del proveedor, además de los de la sección 13.1.'],
    ['Servidor propio en el instituto', 'Sin renta mensual y con los datos dentro de la institución.', 'Necesita IP pública fija, abrir los puertos 80 y 443 en el firewall o módem, un regulador o UPS y respaldos fuera del edificio. Si no hay IP pública, se puede publicar con Cloudflare Tunnel (sección 9.4).'],
  ], [2300, 3400, 3660]),
  h2('3.3 Accesos que necesitas'),
  ...vinetas([
    '**Render:** el panel del servicio `sicat-backend`, para copiar sus variables de entorno y luego suspenderlo.',
    '**Neon:** la cadena de conexión de la base de producción.',
    '**Cloudflare:** el panel del dominio **sicatapp.com** (DNS y Workers).',
    '**GitHub:** acceso de lectura al repositorio de SICAT y, para desactivar el respaldo nocturno, permiso de administrador del repositorio (o pedírselo al responsable).',
    '**Cloudflare R2:** el bucket de respaldos, si se quiere seguir usando como copia fuera del servidor.',
    '**Servidor:** usuario con permisos de administrador (`sudo`) y su IP pública.',
  ]),
  h2('3.4 Qué pedir al responsable de SICAT'),
  p('Las cuentas de Render, Neon, Cloudflare y GitHub las administra el responsable del proyecto. Antes de empezar, pídele lo siguiente:'),
  ...tabla(['Qué', 'Para qué', 'Cómo entregarlo'], [
    ['Acceso al servicio `sicat-backend` en Render', 'Copiar las variables de entorno (sección 7.2) y suspender el servicio el día del cambio.', 'Invitación al equipo de Render, o que el responsable copie las variables y las entregue por el gestor de contraseñas.'],
    ['`JWT_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT`', 'Que nadie tenga que volver a iniciar sesión, que Admin y jefatura no tengan que configurar de nuevo la verificación en dos pasos y que sigan llegando los avisos push.', 'Sólo por el gestor de contraseñas; nunca por correo ni por mensaje.'],
    ['`SENTRY_DSN` y `VITE_SENTRY_DSN`, si existen', 'Que los errores sigan llegando al mismo proyecto de Sentry.', 'Por el gestor de contraseñas.'],
    ['`BACKUP_PASSPHRASE` y un token de R2 para el bucket de respaldos', 'Abrir los respaldos nocturnos ya guardados y seguir copiando ahí los del servidor (sección 13.2).', 'Sólo por el gestor de contraseñas. Sin la frase, los respaldos de R2 no se pueden abrir.'],
    ['Cadena de conexión directa de Neon (sin `-pooler`)', 'Copiar la base de datos (sección 6.2).', 'Por el gestor de contraseñas, o invitación al proyecto de Neon.'],
    ['Acceso al dominio sicatapp.com en Cloudflare', 'Cambiar el DNS y quitar el dominio del Worker (sección 11.2).', 'Invitación como miembro de la cuenta, limitada al dominio si es posible.'],
    ['Acceso de lectura al repositorio en GitHub', 'Descargar el código (sección 7.1).', 'Invitación como colaborador, o una llave de despliegue (deploy key) de sólo lectura para el servidor.'],
    ['Variables `VITE_*` con las que se compila la página', 'Compilar la página igual que hoy (sección 8.1).', 'Puede entregarlas por escrito: no son secretas.'],
    ['Fecha y hora del cambio', 'Elegir un momento sin clases ni captura de calificaciones (sección 3.5).', 'Acordarla con el responsable y con la jefatura antes de avisar a los usuarios.'],
  ], [2900, 3200, 3260]),
  ...nota('pide invitaciones a cada cuenta en lugar de compartir usuario y contraseña. Así cada persona entra con su propia cuenta, y al terminar se le quita el acceso sin cambiar nada más.'),
  h2('3.5 Tiempo estimado'),
  ...tabla(['Etapa', 'Tiempo', 'Servicio detenido'], [
    ['Preparar el servidor e instalar el software (capítulos 4 a 9)', '3 a 5 horas', 'No'],
    ['Ensayo con una copia de la base (capítulo 10)', '1 a 2 horas', 'No'],
    ['Día del cambio (capítulo 11)', '45 a 90 minutos', 'Sí, durante el cambio'],
  ], [5200, 2000, 2160]),
  p('Haz el cambio fuera de horario de clases, de preferencia en vacaciones y **nunca** durante la captura de calificaciones ni el cierre de periodo.'),
)

// 4
add(h1('4. Preparar el servidor'),
  h2('4.1 Actualizar el sistema'),
  p('Entra por SSH con el usuario que te dio el proveedor (normalmente `root` o `ubuntu`) y actualiza:'),
  ...codigo(`
sudo apt update && sudo apt upgrade -y
sudo apt install -y git curl ufw fail2ban unattended-upgrades build-essential rsync`),
  h2('4.2 Usuario de trabajo'),
  p('Crea un usuario `sicat` con permisos de administrador. Con él se instala y se ejecuta todo:'),
  ...codigo(`
sudo adduser sicat
sudo usermod -aG sudo sicat`),
  p('Desde tu computadora, copia tu llave SSH al nuevo usuario y prueba que puedas entrar con ella:'),
  ...codigo(`
ssh-copy-id sicat@<ip-del-servidor>
ssh sicat@<ip-del-servidor>`),
  h2('4.3 Endurecer SSH'),
  p('Cuando ya entres con la llave, desactiva el acceso de `root` y el acceso con contraseña. Edita `/etc/ssh/sshd_config` y deja estas líneas así:'),
  ...codigo(`
PermitRootLogin no
PasswordAuthentication no`),
  ...codigo('sudo systemctl restart ssh'),
  ...importante('antes de cerrar la sesión actual, abre otra terminal y comprueba que todavía puedes entrar con `ssh sicat@<ip-del-servidor>`. Si algo salió mal, corrígelo desde la sesión que sigue abierta.'),
  h2('4.4 Firewall'),
  ...codigo(`
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status`),
  p('Los puertos 3000 (API) y 5432 (PostgreSQL) quedan cerrados hacia afuera. Sólo los usa el propio servidor.'),
  h2('4.5 Memoria swap (si el servidor tiene 2 GB o menos)'),
  ...codigo(`
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab`),
  h2('4.6 Zona horaria y actualizaciones de seguridad'),
  ...codigo(`
sudo timedatectl set-timezone America/Mexico_City
sudo dpkg-reconfigure -plow unattended-upgrades`),
  p('SICAT calcula las fechas de tareas y asistencias con la variable `APP_TIMEZONE`, así que la zona del servidor sólo afecta la hora de los respaldos y de los registros (logs).'),
  p('Lo que sí importa es que el **reloj esté sincronizado**: los códigos de la verificación en dos pasos de Admin y jefatura cambian cada 30 segundos y se comparan con la hora del servidor. Comprueba que `timedatectl` muestre `System clock synchronized: yes`; Ubuntu lo sincroniza solo con `systemd-timesyncd`.'),
)

// 5
add(h1('5. Instalar el software'),
  h2('5.1 Node.js 24'),
  p('El proyecto usa Node.js 24 (archivo `.nvmrc`). Instálalo desde el repositorio oficial de NodeSource:'),
  ...codigo(`
curl -fsSL https://deb.nodesource.com/setup_24.x -o nodesource_setup.sh
sudo -E bash nodesource_setup.sh
sudo apt install -y nodejs
node -v        # debe mostrar v24.x`),
  h2('5.2 PostgreSQL'),
  p('Primero averigua qué versión usa Neon. Desde tu computadora o desde el servidor (con el cliente `psql` instalado), ejecuta:'),
  ...codigo(`psql "<cadena-de-conexion-de-neon>" -c "show server_version;"`),
  p('Instala en el servidor **esa misma versión mayor** o una más nueva. El programa que copia la base (`pg_dump`) no puede ser más viejo que el servidor de Neon. El repositorio oficial de PostgreSQL tiene todas las versiones; el ejemplo usa la 17:'),
  ...codigo(`
sudo apt install -y postgresql-common
sudo /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh
sudo apt install -y postgresql-17
sudo systemctl enable --now postgresql`),
  h2('5.3 Nginx, Certbot y PM2'),
  ...codigo(`
sudo apt install -y nginx certbot python3-certbot-nginx
sudo npm install -g pm2`),
  p('**Nginx** recibe las visitas y las reparte entre la página y la API. **Certbot** obtiene y renueva los certificados HTTPS. **PM2** mantiene la API encendida y la vuelve a levantar si se cae o si el servidor se reinicia.'),
)

// 6
add(h1('6. Base de datos'),
  h2('6.1 Crear el usuario y la base'),
  p('Elige una contraseña larga para la base y guárdala en el gestor de contraseñas. Luego:'),
  ...codigo(`
sudo -u postgres psql -c "CREATE USER sicat WITH PASSWORD '<contraseña-bd>';"
sudo -u postgres psql -c "CREATE DATABASE sicat OWNER sicat;"`),
  p('PostgreSQL sólo escucha en el propio servidor (`localhost`), que es lo que se necesita. No cambies esa configuración.'),
  h2('6.2 Copiar la base desde Neon'),
  p('En el panel de Neon, abre **Connection Details** y copia la cadena de conexión **directa**. Es la que **no** tiene `-pooler` en el nombre del host; si la cadena lo tiene, bórralo. El pooler de Neon no sirve para copiar la base.'),
  ...codigo(`
mkdir -p ~/migracion && cd ~/migracion
pg_dump "<cadena-directa-de-neon>" -Fc --no-owner --no-acl -f sicat-neon.dump
ls -lh sicat-neon.dump`),
  p('El archivo `sicat-neon.dump` tiene toda la información, incluidos los archivos de las tareas. Puede tardar varios minutos.'),
  h2('6.3 Restaurar en el servidor'),
  ...codigo(`
pg_restore --no-owner --no-acl -h localhost -U sicat -d sicat sicat-neon.dump`),
  p('Te pedirá la contraseña de la base. Puedes ignorar los avisos sobre extensiones o sobre el esquema `public`; cualquier error sobre una **tabla** sí hay que revisarlo.'),
  h2('6.4 Verificar la copia'),
  p('Cuenta los registros de algunas tablas en las dos bases y compara los números. Primero en Neon:'),
  ...codigo(`psql "<cadena-directa-de-neon>" -c 'SELECT (SELECT count(*) FROM "Usuario") usuarios, (SELECT count(*) FROM "Asistencia") asistencias, (SELECT count(*) FROM "ArchivoContenido") archivos;'`),
  p('Y luego en el servidor:'),
  ...codigo(`psql -h localhost -U sicat -d sicat -c 'SELECT (SELECT count(*) FROM "Usuario") usuarios, (SELECT count(*) FROM "Asistencia") asistencias, (SELECT count(*) FROM "ArchivoContenido") archivos;'`),
  p('Los tres números deben coincidir. La tabla `_prisma_migrations` también se copia; así SICAT sabe qué migraciones ya están aplicadas.'),
)

// 7
add(h1('7. API (backend)'),
  h2('7.1 Descargar el código'),
  ...codigo(`
sudo mkdir -p /opt/sicat && sudo chown sicat:sicat /opt/sicat
git clone https://github.com/<usuario>/SICAT.git /opt/sicat
cd /opt/sicat && git log -1 --oneline`),
  p('Comprueba que el último cambio (commit) sea el mismo que está en producción en Render (Render lo muestra en **Events**).'),
  h2('7.2 Variables de entorno'),
  p('En Render, abre `sicat-backend` › **Environment** y copia cada valor. Crea el archivo `/opt/sicat/backend/.env` con este contenido (el anexo A explica cada variable):'),
  ...codigo(`
DATABASE_URL="postgresql://sicat:<contraseña-bd>@localhost:5432/sicat?schema=public"
DIRECT_URL="postgresql://sicat:<contraseña-bd>@localhost:5432/sicat?schema=public"
NODE_ENV=production
PORT=3000
BIND_HOST=127.0.0.1
JWT_SECRET="<el mismo valor que en Render>"
FRONTEND_URL=https://sicatapp.com
APP_TIMEZONE=America/Mexico_City
AUTH_EMAIL_ENABLED=false
VAPID_PUBLIC_KEY="<el mismo valor que en Render>"
VAPID_PRIVATE_KEY="<el mismo valor que en Render>"
VAPID_SUBJECT="<el mismo valor que en Render>"
# Sólo si en Render existen, cópialas también:
# SENTRY_DSN
# MAIL_HOST, MAIL_PORT, MAIL_SECURE, MAIL_USER, MAIL_PASSWORD, MAIL_FROM
# CODIGOS_POR_CORREO_ENABLED, CORREO_INSTITUCIONAL_DOMINIO`),
  ...codigo('chmod 600 /opt/sicat/backend/.env'),
  ...importante('copia `JWT_SECRET` y las tres claves `VAPID_*` **exactamente** como están en Render. Si cambias `JWT_SECRET`, todos tendrán que iniciar sesión otra vez, y Admin y jefatura tendrán además que configurar de nuevo la verificación en dos pasos, porque su secreto se cifra con una clave derivada de `JWT_SECRET`. Si cambias las claves VAPID, dejan de llegar los avisos push a los celulares que ya los tenían activados.'),
  h2('7.3 Instalar, compilar y aplicar migraciones'),
  ...codigo(`
cd /opt/sicat/backend
npm ci
npm run build
npx prisma migrate status
npx prisma migrate deploy`),
  p('`migrate status` debe decir que la base está al día. Si falta alguna migración, `migrate deploy` la aplica. Render hacía este paso cada vez que arrancaba; aquí va dentro del script de actualización (sección 13.3).'),
  h2('7.4 Mantener la API encendida con PM2'),
  p('Crea el archivo `/opt/sicat/ecosystem.config.cjs`:'),
  ...codigo(`
module.exports = {
  apps: [{
    name: 'sicat-api',
    cwd: '/opt/sicat/backend',
    script: 'dist/src/main.js',
    instances: 1,
    exec_mode: 'fork',
    max_memory_restart: '800M',
  }],
}`),
  ...codigo(`
cd /opt/sicat
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup systemd     # copia y ejecuta el comando sudo que te muestra
pm2 install pm2-logrotate`),
  ...importante('deja **una sola instancia** (`instances: 1`). SICAT tiene tareas programadas que corren cada minuto (recordatorios de clase) y cada hora (notificaciones). Con dos instancias, cada aviso se enviaría dos veces.'),
  h2('7.5 Probar la API'),
  ...codigo(`
curl -s http://127.0.0.1:3000/api/salud
pm2 status
pm2 logs sicat-api --lines 50`),
  p('`curl` debe responder `{"estado":"ok","base":"ok"}`: la API está encendida y llega a la base. Si responde 503, la API no llega a PostgreSQL (revisa `DATABASE_URL`). En los registros debe aparecer `SICAT Backend running on port 3000`.'),
  ...nota('con `BIND_HOST=127.0.0.1` la API sólo escucha dentro del servidor; desde afuera se llega únicamente a través de Nginx, aunque el firewall se abriera por error.'),
)

// 8
add(h1('8. Página (frontend)'),
  h2('8.1 Variables de compilación'),
  p('La dirección de la API se fija al compilar la página. Crea `/opt/sicat/frontend/.env.production`:'),
  ...codigo(`
VITE_API_URL=https://api.sicatapp.com/api
VITE_EMAIL_AUTH_ENABLED=false`),
  p('Si en Cloudflare la página se compiló con otras variables `VITE_*` (por ejemplo `VITE_REGISTRO_PUBLICO_ENABLED` o `VITE_SENTRY_DSN`), agrégalas con el mismo valor.'),
  h2('8.2 Compilar y publicar'),
  ...codigo(`
cd /opt/sicat/frontend
npm ci
npm run build
sudo mkdir -p /var/www/sicat && sudo chown sicat:sicat /var/www/sicat
rsync -a --delete dist/ /var/www/sicat/`),
  p('La carpeta `dist` contiene la página ya lista: `index.html`, la carpeta `assets`, el service worker (`sw.js`) y los íconos de la aplicación instalable. El archivo `wrangler.json` que aparece ahí sólo lo usa Cloudflare y no estorba.'),
)

// 9
add(h1('9. Nginx y HTTPS'),
  h2('9.1 Configurar los dos sitios'),
  p('Crea el archivo `/etc/nginx/sites-available/sicat`:'),
  ...codigo(`
# Página
server {
    listen 80;
    server_name sicatapp.com;
    root /var/www/sicat;
    index index.html;

    # Archivos con huella en el nombre: se guardan en caché un año
    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
        try_files $uri =404;
    }
    # El service worker y el index siempre se revisan
    location = /sw.js {
        add_header Cache-Control "no-cache";
        try_files $uri =404;
    }
    # Aplicación de una sola página: toda ruta desconocida abre index.html
    location / {
        add_header Cache-Control "no-cache";
        try_files $uri $uri/ /index.html;
    }
}

# API
server {
    listen 80;
    server_name api.sicatapp.com;
    client_max_body_size 64m;   # tareas: hasta 12 archivos de 5 MB

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
    }
}`),
  ...codigo(`
sudo ln -s /etc/nginx/sites-available/sicat /etc/nginx/sites-enabled/sicat
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx`),
  h2('9.2 Certificados HTTPS'),
  p('Certbot sólo puede emitir el certificado cuando el dominio ya apunta a este servidor. Este paso se hace el día del cambio (capítulo 11), o en el ensayo con los subdominios de prueba (capítulo 10):'),
  ...codigo(`
sudo certbot --nginx -d sicatapp.com -d api.sicatapp.com --redirect
sudo certbot renew --dry-run`),
  p('Certbot agrega la parte HTTPS a la configuración de Nginx, redirige HTTP a HTTPS y deja programada la renovación automática. La prueba `--dry-run` confirma que la renovación funciona.'),
  ...nota('SICAT sólo acepta la sesión por HTTPS: la cookie de sesión es `secure` y `sameSite=strict`. Sin certificado se puede abrir la página, pero no se puede iniciar sesión.'),
  h2('9.3 Si Cloudflare sigue como proxy (nube naranja)'),
  p('Puedes dejar los registros de Cloudflare en modo proxy para conservar su protección y su caché. En ese caso:'),
  ...pasos([
    'Emite los certificados con los registros en modo **DNS only** (nube gris) y después activa el proxy.',
    'En Cloudflare › **SSL/TLS**, elige el modo **Full (strict)**.',
    'Para que el límite de intentos de inicio de sesión vea la IP real de cada persona, y no la de Cloudflare, crea este archivo con las direcciones oficiales de Cloudflare y recarga Nginx:',
  ]),
  ...codigo(`
{ for ip in $(curl -s https://www.cloudflare.com/ips-v4) $(curl -s https://www.cloudflare.com/ips-v6); do
    echo "set_real_ip_from $ip;"; done
  echo "real_ip_header CF-Connecting-IP;"; } | sudo tee /etc/nginx/conf.d/cloudflare-realip.conf
sudo nginx -t && sudo systemctl reload nginx`),
  p('Si dejas los registros en **DNS only**, no necesitas este archivo.'),
  h2('9.4 Servidor propio sin IP pública'),
  p('Si el equipo del instituto no tiene IP pública ni puertos abiertos, puedes publicarlo con **Cloudflare Tunnel** (`cloudflared`). El túnel sale del servidor hacia Cloudflare, así que no hace falta abrir puertos. En ese caso, en lugar de Certbot, Cloudflare se encarga del HTTPS. La configuración del túnel se hace desde el panel de Cloudflare (Zero Trust › Networks › Tunnels) apuntando `sicatapp.com` a `http://localhost:80` y `api.sicatapp.com` a `http://localhost:80`, con Nginx igual que arriba.'),
)

// 10
add(h1('10. Ensayo general'),
  p('Antes del día del cambio, prueba el servidor completo con subdominios temporales, sin tocar el sitio en producción. Así cualquier problema aparece sin prisa y sin afectar a nadie.'),
  ...pasos([
    'En Cloudflare › DNS, crea dos registros **A** en modo **DNS only** que apunten a la IP del servidor: `prueba` y `api-prueba`.',
    'Guarda una copia de la configuración de Nginx: `sudo cp /etc/nginx/sites-available/sicat ~/sicat.nginx.orig`.',
    'En el archivo de Nginx agrega los nombres de prueba: `server_name sicatapp.com prueba.sicatapp.com;` en la página y `server_name api.sicatapp.com api-prueba.sicatapp.com;` en la API. Recarga Nginx.',
    'Emite certificados sólo para los nombres de prueba: `sudo certbot --nginx -d prueba.sicatapp.com -d api-prueba.sicatapp.com --redirect`.',
    'En `backend/.env` cambia `FRONTEND_URL=https://prueba.sicatapp.com` y reinicia con `pm2 restart sicat-api`.',
    'En `frontend/.env.production` cambia `VITE_API_URL=https://api-prueba.sicatapp.com/api`, compila y publica de nuevo (sección 8.2).',
    'Abre **https://prueba.sicatapp.com** y recorre la lista de verificación de la sección 11.3. Recuerda que trabajas sobre una copia: lo que captures ahí no llega a producción.',
    'Al terminar, regresa `FRONTEND_URL` y `VITE_API_URL` a sus valores definitivos, compila de nuevo y reinicia la API.',
    'Deja Nginx como estaba y borra el certificado de prueba: `sudo cp ~/sicat.nginx.orig /etc/nginx/sites-available/sicat`, luego `sudo certbot delete --cert-name prueba.sicatapp.com` y `sudo nginx -t && sudo systemctl reload nginx`. Borra los registros `prueba` y `api-prueba` en Cloudflare.',
  ]),
  ...nota('`FRONTEND_URL` acepta varias direcciones separadas por comas, por ejemplo `https://sicatapp.com,https://prueba.sicatapp.com`, si quieres dejar las dos activas mientras pruebas.'),
)

// 11
add(h1('11. Día del cambio'),
  h2('11.1 Antes (uno o dos días)'),
  ...vinetas([
    'Avisa a docentes y alumnos del horario en que SICAT no estará disponible.',
    'En Cloudflare › DNS, baja el **TTL** de los registros de `sicatapp.com` y `api.sicatapp.com` a **1 minuto** (o Auto), para que el cambio se note rápido.',
    'Confirma que el ensayo (capítulo 10) salió bien y que el servidor tiene la versión definitiva de `.env` y `.env.production`.',
  ]),
  h2('11.2 Pasos del cambio'),
  ...pasos([
    '**Detén las escrituras.** En Render, abre `sicat-backend` y elige **Suspend Web Service**. Desde este momento nadie puede capturar nada, así que no se pierde información entre la copia y el cambio.',
    '**Copia final de la base.** Repite la sección 6.2 con un archivo nuevo (`sicat-final.dump`). Después desactiva el workflow de respaldo de GitHub (sección 13.2).',
    '**Restaura sobre una base limpia.** En el servidor: `pm2 stop sicat-api`, luego `sudo -u postgres psql -c "DROP DATABASE sicat;"` y `sudo -u postgres psql -c "CREATE DATABASE sicat OWNER sicat;"`, y restaura `sicat-final.dump` como en la sección 6.3. Verifica los conteos (sección 6.4).',
    '**Enciende la API.** `cd /opt/sicat/backend && npx prisma migrate deploy && pm2 start sicat-api`.',
    '**Quita el dominio del Worker.** En Cloudflare › Workers & Pages › `sicat` › Settings › **Domains & Routes**, elimina `sicatapp.com`. Mientras el dominio siga ligado al Worker, Cloudflare seguirá mostrando la página anterior.',
    '**Cambia el DNS.** En Cloudflare › DNS, deja `sicatapp.com` y `api.sicatapp.com` como registros **A** con la IP del servidor, en modo **DNS only**. Borra el registro CNAME que apuntaba a Render.',
    '**Emite los certificados** (sección 9.2). Si quieres el proxy de Cloudflare, actívalo después (sección 9.3).',
    '**Verifica** con la lista de la sección 11.3. Si algo grave falla y no se resuelve en 30 minutos, aplica el plan de reversa (capítulo 12).',
    '**Avisa** que SICAT ya está disponible. Pide a quien vea la página en blanco o con errores que cierre y vuelva a abrir el navegador o la aplicación instalada.',
  ]),
  h2('11.3 Lista de verificación'),
  ...tabla(['Prueba', 'Resultado esperado'], [
    ['Abrir https://sicatapp.com', 'Candado de HTTPS y pantalla de inicio de sesión.'],
    ['Abrir https://api.sicatapp.com/api/salud', 'Responde `{"estado":"ok","base":"ok"}`. La documentación `/api/docs` no se publica en producción; un 404 ahí es lo esperado.'],
    ['Iniciar sesión con un alumno, un docente, un jefe de carrera y administración', 'Cada uno ve su Inicio con sus datos de siempre.'],
    ['Con la cuenta de jefatura y la de administración, escribir el código de la app de autenticación', 'Lo acepta sin pedir configurar de nuevo la verificación en dos pasos.'],
    ['Recargar la página dentro de una sección (por ejemplo /tareas)', 'Se abre la misma sección, no un error 404.'],
    ['Abrir una entrega de tarea o un justificante existente', 'El archivo se descarga (viene de la base de datos).'],
    ['Subir un archivo a una tarea de prueba', 'Se guarda sin error «archivo demasiado grande».'],
    ['Descargar un reporte en PDF y uno en Excel', 'Los archivos se generan con el formato institucional.'],
    ['Pasar lista con código en una clase de prueba', 'El alumno registra su asistencia desde el celular.'],
    ['Activar los avisos push en un celular', 'Llega la notificación de prueba.'],
    ['Revisar `pm2 logs sicat-api`', 'Sin errores repetidos.'],
  ], [4400, 4960]),
)

// 12
add(h1('12. Plan de reversa'),
  p('Durante al menos **dos semanas** después del cambio, no borres nada en Render, Neon ni Cloudflare. Si hay un problema grave el día del cambio:'),
  ...pasos([
    'En Cloudflare › DNS, regresa `api.sicatapp.com` al CNAME de Render y vuelve a ligar `sicatapp.com` al Worker `sicat` (Domains & Routes).',
    'En Render, elige **Resume Web Service**.',
    'Avisa que SICAT vuelve a estar disponible y revisa con calma qué falló en el servidor.',
  ]),
  ...importante('si la reversa se hace **después** de que la gente capturó información en el servidor nuevo, esa información no estará en Neon. Antes de regresar, copia la base del servidor (sección 13.1) para restaurarla en Neon o para recuperar lo capturado.'),
)

// 13
add(h1('13. Operación del servidor'),
  h2('13.1 Respaldos automáticos'),
  p('Crea el script `/usr/local/bin/respaldo-sicat.sh`:'),
  ...codigo(`
#!/bin/bash
set -euo pipefail
DESTINO=/var/backups/sicat
mkdir -p "$DESTINO"
ARCHIVO="$DESTINO/sicat_$(date +%F_%H%M).dump"
pg_dump -Fc -d sicat -f "$ARCHIVO"
# Conserva los últimos 14 días
find "$DESTINO" -name 'sicat_*.dump' -mtime +14 -delete`),
  ...codigo(`
sudo chmod 755 /usr/local/bin/respaldo-sicat.sh
sudo mkdir -p /var/backups/sicat && sudo chown postgres:postgres /var/backups/sicat
sudo -u postgres crontab -e`),
  p('Al final del archivo que se abre, agrega esta línea para respaldar todos los días a las 2:00 a. m.:'),
  ...codigo('0 2 * * * /usr/local/bin/respaldo-sicat.sh'),
  ...importante('un respaldo que sólo existe en el mismo servidor se pierde con el servidor. La sección 13.2 agrega una copia cifrada en Cloudflare R2. Si no se usa R2, copia la carpeta `/var/backups/sicat` a otro lugar al menos una vez por semana: otro equipo del instituto (`rsync` por SSH) o un disco externo.'),
  p('**Prueba de restauración (cada semestre):** restaura el respaldo más reciente en una base aparte y comprueba que abre.'),
  ...codigo(`
sudo -u postgres createdb sicat_prueba
sudo -u postgres pg_restore -d sicat_prueba /var/backups/sicat/<archivo>.dump
sudo -u postgres psql -d sicat_prueba -c 'SELECT count(*) FROM "Usuario";'
sudo -u postgres dropdb sicat_prueba`),
  h2('13.2 Respaldo nocturno de GitHub y copia en R2'),
  p('Mientras SICAT usaba Neon, un workflow de GitHub Actions (`.github/workflows/respaldo-bd.yml`) copiaba la base cada noche a las 2:00, la cifraba y la guardaba en un bucket de Cloudflare R2. Ese workflow se conecta a la base por internet, y la base del servidor ya no acepta conexiones de afuera (y no conviene abrirla). Por eso:'),
  ...pasos([
    '**Desactiva el workflow** el día del cambio, después de la copia final: en GitHub, **Actions → Respaldo de la base → ··· → Disable workflow**. Si siguiera activo, copiaría cada noche la base de Neon, que ya no cambia.',
    '**Conserva los respaldos que ya están en R2** y la frase `BACKUP_PASSPHRASE`: son la historia de la base antes de la migración. Se abren con `gpg --decrypt -o sicat.dump <archivo>.dump.gpg`.',
    '**Usa el mismo bucket como copia fuera del servidor.** El respaldo diario de la sección 13.1 se cifra y se sube a R2, en la carpeta `respaldos/`, donde la regla del bucket ya borra lo de más de 30 días.',
  ]),
  p('Instala las herramientas y configura el acceso a R2 como usuario `postgres`, que es quien ejecuta el respaldo. En `rclone config` crea un remoto llamado `r2` de tipo **Amazon S3 → Cloudflare R2**, con el Access Key ID y el Secret Access Key del token de R2 y el endpoint `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`:'),
  ...codigo(`
sudo apt install -y rclone gnupg
sudo -u postgres rclone config
sudo -u postgres sh -c 'umask 077; cat > /var/lib/postgresql/.respaldo-frase'
# pega la frase de BACKUP_PASSPHRASE, Enter y luego Ctrl+D`),
  p('Agrega al final de `/usr/local/bin/respaldo-sicat.sh`:'),
  ...codigo(`
# Copia cifrada fuera del servidor (Cloudflare R2)
gpg --batch --yes --pinentry-mode loopback --symmetric --cipher-algo AES256 \\
    --passphrase-file /var/lib/postgresql/.respaldo-frase -o "$ARCHIVO.gpg" "$ARCHIVO"
rclone copy "$ARCHIVO.gpg" r2:<bucket>/respaldos/
rm -f "$ARCHIVO.gpg"`),
  p('Prueba el script a mano con `sudo -u postgres /usr/local/bin/respaldo-sicat.sh` y revisa en el panel de Cloudflare (**R2 → <bucket> → respaldos/**) que apareció el archivo `.dump.gpg` del día.'),
  ...nota('no vuelvas a apuntar el workflow de GitHub a la base del servidor: tendrías que exponer PostgreSQL a internet. El respaldo desde el propio servidor hace lo mismo sin abrir ese puerto.'),
  h2('13.3 Publicar una versión nueva de SICAT'),
  p('Antes, Render y Cloudflare publicaban solos cada cambio. Ahora se hace con el script `/opt/sicat/actualizar.sh`:'),
  ...codigo(`
#!/bin/bash
set -euo pipefail
sudo -u postgres /usr/local/bin/respaldo-sicat.sh
cd /opt/sicat
git pull --ff-only
cd backend
npm ci
npm run build
npx prisma migrate deploy
pm2 reload sicat-api
cd ../frontend
npm ci
npm run build
rsync -a --delete dist/ /var/www/sicat/
echo "SICAT actualizado a $(git log -1 --format='%h %s')"`),
  ...codigo(`
chmod +x /opt/sicat/actualizar.sh
/opt/sicat/actualizar.sh`),
  p('El script respalda la base antes de tocar nada. Si una actualización sale mal, regresa el código a la versión anterior con `git checkout <commit-anterior>`, vuelve a compilar y, si hace falta, restaura el respaldo.'),
  h2('13.4 Revisión periódica'),
  ...tabla(['Cada', 'Qué revisar', 'Comando'], [
    ['Semana', 'Que la API esté encendida y sin errores', '`pm2 status` y `pm2 logs sicat-api --lines 100`'],
    ['Semana', 'Que exista el respaldo del día en el servidor y en R2', '`ls -lh /var/backups/sicat` y `sudo -u postgres rclone ls r2:<bucket>/respaldos/`'],
    ['Mes', 'Espacio libre en disco (la base crece con los archivos de tareas)', '`df -h /` y `sudo -u postgres psql -c "SELECT pg_size_pretty(pg_database_size(\'sicat\'));"`'],
    ['Mes', 'Actualizaciones del sistema pendientes', '`sudo apt update && apt list --upgradable`'],
    ['Mes', 'Vigencia de los certificados', '`sudo certbot certificates`'],
    ['Semestre', 'Prueba de restauración', 'Sección 13.1'],
  ], [1200, 3800, 4360]),
  p('Para enterarte si SICAT se cae, usa un servicio gratuito de monitoreo de disponibilidad (UptimeRobot, Better Stack u otro) que consulte `https://api.sicatapp.com/api/salud` cada 5 minutos y avise por correo. Esa ruta no pide sesión y responde 503 si la API no llega a la base, así que avisa también cuando PostgreSQL se detiene. Si ya había un monitor apuntando a Render, sólo cambia la dirección.'),
)

// 14
add(h1('14. Apagar el hospedaje anterior'),
  p('Cuando hayan pasado dos semanas sin problemas y ya tengas al menos un respaldo copiado fuera del servidor:'),
  ...pasos([
    '**Neon:** descarga una última copia con `pg_dump` (sección 6.2) y guárdala junto a los respaldos. Después borra el proyecto o baja el plan.',
    '**Render:** borra el servicio `sicat-backend` y quita el dominio personalizado `api.sicatapp.com`.',
    '**Cloudflare:** borra el Worker `sicat` (Workers & Pages). El dominio, el DNS y el bucket R2 de respaldos se quedan en Cloudflare.',
    '**GitHub:** con el workflow de respaldo ya desactivado (sección 13.2), borra el secreto `NEON_DIRECT_URL` en **Settings → Secrets and variables → Actions**.',
    '**Repositorio:** `backend/render.yaml`, `frontend/wrangler.jsonc`, `.github/workflows/respaldo-bd.yml` y el plugin `@cloudflare/vite-plugin` ya no se usan. Puedes dejarlos (no estorban) o quitarlos en un cambio aparte.',
  ]),
)

// 15
add(h1('15. Problemas frecuentes'),
  ...tabla(['Síntoma', 'Causa probable', 'Solución'], [
    ['La página muestra **502 Bad Gateway**.', 'La API está apagada o no arrancó.', 'Revisa `pm2 status` y `pm2 logs sicat-api`. Un error de `JWT_SECRET` significa que falta en `.env` o tiene menos de 32 caracteres.'],
    ['Error **P1001** en los registros.', 'La API no llega a PostgreSQL.', '`sudo systemctl status postgresql`; revisa usuario, contraseña y base en `DATABASE_URL`.'],
    ['Se abre la página, pero **no deja iniciar sesión**.', 'Falta HTTPS, o `FRONTEND_URL` no coincide con la dirección de la página.', 'Emite el certificado (sección 9.2). `FRONTEND_URL` debe ser exactamente `https://sicatapp.com`, sin diagonal al final.'],
    ['Error de **CORS** en la consola del navegador.', '`FRONTEND_URL` o `VITE_API_URL` apuntan a otra dirección.', 'Corrígelas, reinicia la API y vuelve a compilar la página.'],
    ['**404** al recargar dentro de una sección.', 'Falta `try_files ... /index.html` en Nginx.', 'Revisa la sección 9.1 y recarga Nginx.'],
    ['«**Archivo demasiado grande**» (error 413) al subir tareas.', 'Falta `client_max_body_size` en el sitio de la API.', 'Agrégalo (sección 9.1) y recarga Nginx.'],
    ['Las notificaciones llegan **dos veces**.', 'Hay más de una instancia de la API.', 'Deja `instances: 1` en PM2 (sección 7.4).'],
    ['Dejaron de llegar los **avisos push**.', 'Las claves VAPID no son las mismas que en Render.', 'Copia los valores originales. Si se perdieron, cada persona debe desactivar y volver a activar los avisos.'],
    ['A todos les **cerró la sesión** después del cambio.', '`JWT_SECRET` distinto al de Render.', 'Es normal si se cambió a propósito; basta con iniciar sesión de nuevo.'],
    ['Admin y jefatura deben **configurar otra vez la verificación en dos pasos**.', '`JWT_SECRET` distinto al de Render: ya no se pueden descifrar sus secretos.', 'Pon el valor original en `.env` y reinicia la API. Si se perdió, cada quien la configura de nuevo al entrar.'],
    ['El **código de dos pasos** nunca es correcto, aunque la app lo muestre.', 'El reloj del servidor está desfasado.', 'Revisa `timedatectl` y activa la sincronización: `sudo timedatectl set-ntp true`.'],
    ['No aparecen respaldos nuevos en R2.', 'Falla `rclone` o `gpg` dentro del script.', 'Ejecuta `sudo -u postgres /usr/local/bin/respaldo-sicat.sh` a mano y lee el error.'],
    ['Se sigue viendo la **versión anterior** de la página.', 'El dominio sigue ligado al Worker, o el navegador guardó la página en caché.', 'Quita el dominio del Worker (sección 11.2, paso 5). Cierra y vuelve a abrir la aplicación.'],
    ['Muchos **«demasiados intentos»** al iniciar sesión.', 'Con el proxy de Cloudflare, todos parecen venir de la misma IP.', 'Configura la IP real (sección 9.3).'],
    ['`npm run build` se detiene con «Killed».', 'Falta memoria.', 'Agrega swap (sección 4.5).'],
  ], [2700, 2900, 3760]),
)

// Anexo A
add(h1('Anexo A. Variables de entorno'),
  h2('A.1 API: archivo backend/.env'),
  ...tabla(['Variable', 'Valor en el servidor', 'Notas'], [
    ['DATABASE_URL', '`postgresql://sicat:<contraseña-bd>@localhost:5432/sicat?schema=public`', 'Obligatoria.'],
    ['DIRECT_URL', 'Igual que DATABASE_URL', 'En Neon era distinta por el pooler; aquí no hay pooler.'],
    ['NODE_ENV', '`production`', 'Activa la cookie segura y las validaciones de producción.'],
    ['PORT', '`3000`', 'Debe coincidir con `proxy_pass` en Nginx.'],
    ['BIND_HOST', '`127.0.0.1`', 'La API sólo escucha dentro del servidor; afuera se llega por Nginx.'],
    ['JWT_SECRET', 'El mismo de Render', 'Al menos 32 caracteres. Cambiarlo cierra todas las sesiones y obliga a Admin y jefatura a configurar de nuevo la verificación en dos pasos.'],
    ['FRONTEND_URL', '`https://sicatapp.com`', 'Varias direcciones se separan con comas.'],
    ['APP_TIMEZONE', '`America/Mexico_City`', 'Zona para fechas límite y filtros por día.'],
    ['AUTH_EMAIL_ENABLED', '`false`', 'Sólo `true` si se configura el correo (MAIL_*).'],
    ['VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT', 'Las mismas de Render', 'Sin ellas no hay avisos push; SICAT sigue funcionando con las notificaciones internas.'],
    ['MAIL_HOST, MAIL_PORT, MAIL_SECURE, MAIL_USER, MAIL_PASSWORD, MAIL_FROM', 'Las mismas de Render, si existen', 'Servidor de correo para enviar códigos.'],
    ['CODIGOS_POR_CORREO_ENABLED, CORREO_INSTITUCIONAL_DOMINIO', 'Las mismas de Render, si existen', 'Envío de códigos de activación por correo institucional.'],
    ['SENTRY_DSN', 'La misma de Render, si existe', 'Envía los errores de la API a Sentry, sin datos personales.'],
    ['THROTTLE_DISABLED', 'No definir', 'Sólo para pruebas automáticas. En producción quitaría el límite de intentos.'],
  ], [2700, 3360, 3300]),
  h2('A.2 Página: archivo frontend/.env.production'),
  ...tabla(['Variable', 'Valor', 'Notas'], [
    ['VITE_API_URL', '`https://api.sicatapp.com/api`', 'Se fija al compilar; si cambia, hay que compilar de nuevo.'],
    ['VITE_EMAIL_AUTH_ENABLED', '`false`', 'Debe coincidir con AUTH_EMAIL_ENABLED.'],
    ['VITE_REGISTRO_PUBLICO_ENABLED', 'Igual que en Cloudflare, si existe', 'Muestra u oculta el registro público.'],
    ['VITE_SENTRY_DSN', 'Igual que en Cloudflare, si existe', 'Envía los errores de la página a Sentry.'],
  ], [2700, 3360, 3300]),
  ...nota('los archivos `.env` y `.env.production` no se suben al repositorio (están en `.gitignore`). Respáldalos junto con las contraseñas.'),
)

// Anexo B
add(h1('Anexo B. Lista de control de la migración'),
  ...tabla(['', 'Paso', 'Sección'], [
    ['☐', 'Accesos, secretos y fecha acordados con el responsable de SICAT', '3.4'],
    ['☐', 'Servidor contratado o instalado, con IP pública', '3'],
    ['☐', 'Usuario `sicat`, SSH por llave, firewall y swap', '4'],
    ['☐', 'Node.js 24, PostgreSQL, Nginx, Certbot y PM2 instalados', '5'],
    ['☐', 'Base creada, copiada desde Neon y verificada', '6'],
    ['☐', 'API compilada, `.env` completo y PM2 encendido', '7'],
    ['☐', 'Página compilada y publicada en /var/www/sicat', '8'],
    ['☐', 'Nginx configurado', '9.1'],
    ['☐', 'Ensayo con prueba.sicatapp.com aprobado', '10'],
    ['☐', 'Aviso a usuarios y TTL bajo', '11.1'],
    ['☐', 'Render suspendido, copia final restaurada', '11.2'],
    ['☐', 'Dominio quitado del Worker y DNS apuntando al servidor', '11.2'],
    ['☐', 'Certificados HTTPS emitidos', '9.2'],
    ['☐', 'Lista de verificación completa', '11.3'],
    ['☐', 'Admin y jefatura entran con su código de dos pasos', '11.3'],
    ['☐', 'Workflow de respaldo de GitHub desactivado', '13.2'],
    ['☐', 'Respaldo diario programado y copia cifrada en R2', '13.1, 13.2'],
    ['☐', 'Monitor de disponibilidad apuntando a /api/salud', '13.4'],
    ['☐', 'Después de dos semanas: Neon, Render y Worker dados de baja', '14'],
  ], [600, 7160, 1600]),
)

// ---------- documento ----------
const encabezado = new Header({ children: [new Paragraph({
  tabStops: [{ type: TabStopType.RIGHT, position: ANCHO }],
  border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: AZUL, space: 4 } },
  children: [img('itsco-logo.png', 30, 30), new TextRun(' '), img('sev-logo.png', 62, 29),
    new TextRun({ text: '\tSICAT · Guía de migración a servidor propio', size: 18, color: GRIS })],
})] })
const gris = (o) => new TextRun({ size: 18, color: GRIS, ...o })
const pie = new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [
  gris({ text: 'Página ' }), gris({ children: [PageNumber.CURRENT] }), gris({ text: ' de ' }), gris({ children: [PageNumber.TOTAL_PAGES] }),
] })] })
const vacio = () => new Header({ children: [new Paragraph({ children: [] })] })
const pagina = { size: { width: 12240, height: 15840 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } }

const doc = new Document({
  creator: 'SICAT', title: 'Guía de migración de SICAT a servidor propio o VPS', description: 'Migración de Render, Neon y Cloudflare a un servidor propio',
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
    { reference: 'pasos', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 300 } } } }] },
  ] },
  sections: [
    { properties: { page: pagina }, headers: { default: vacio() }, children: portada },
    { properties: { page: { ...pagina, pageNumbers: { start: 1 } } }, headers: { default: encabezado }, footers: { default: pie }, children: C },
  ],
})

Packer.toBuffer(doc).then((b) => { fs.writeFileSync(SALIDA, b); console.log('ok', SALIDA) })
