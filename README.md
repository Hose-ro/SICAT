# SICAT - Sistema de Control de Asistencias y Tareas

## Stack
- **Frontend**: React + Vite + Tailwind CSS
- **Backend**: NestJS
- **ORM**: Prisma
- **Base de datos**: PostgreSQL

## Estructura
```
SICAT/
├── frontend/   # React + Vite + Tailwind
└── backend/    # NestJS + Prisma
```

## Requisitos

- Node.js 24 LTS (24.22.1 o posterior dentro de la rama 24).
- npm 12.2.1 o posterior dentro de la rama 12.
- PostgreSQL.

La versión de Node se fija en `.nvmrc`; con nvm, ejecuta `nvm install` y `nvm use` desde la raíz.

## Inicio rápido

### Base de datos local

Con PostgreSQL en ejecución, crea una base vacía llamada `sicat`. Si tu usuario
local tiene permiso para crear bases de datos, puedes hacerlo con `createdb sicat`.

### Backend

Desde la raíz del repositorio, entra a `backend` y crea el archivo de configuración.

```bash
cd backend
cp -n .env.example .env
```

En `backend/.env`, configura `DATABASE_URL` y `DIRECT_URL` con la conexión directa
a tu base local `sicat`. Usa la misma URL para ambas y define un `JWT_SECRET`
propio. Conserva `FRONTEND_URL=http://localhost:5173` si usas el puerto por defecto.

Todavía desde `backend`, instala las dependencias, aplica las migraciones del
repositorio e inicia la API.

```bash
npm ci
npm run prisma:migrate:deploy
npm run start:dev
```

### Frontend

En otra terminal, desde la raíz del repositorio, ejecuta lo siguiente.

```bash
cd frontend
npm ci
npm run dev
```

`frontend/.npmrc` permite a npm 12 instalar el paquete `xlsx` desde la URL
declarada en `frontend/package.json`.

### Verificar la instalación

Abre el frontend en `http://localhost:5173`. Para comprobar la conexión entre la
API y PostgreSQL, ejecuta `curl -fsS http://localhost:3000/api/salud`. La respuesta
esperada es `{"estado":"ok","base":"ok"}`.

### Demo local con datos ficticios

Con PostgreSQL en ejecución, configura `backend/.env` como se indica arriba e
instala las dependencias de ambos proyectos. El usuario de PostgreSQL necesita
permiso para crear la base `sicat_demo_local` la primera vez.

Desde la raíz ejecuta:

```bash
npm --prefix backend run demo:local
```

El comando prepara su propia base, carga el escenario ficticio e inicia el
frontend y la API en la interfaz local. Abre `http://127.0.0.1:5173/login` y usa
las cuentas de Administración, Jefatura, Docencia o Alumnado que aparecen en
la terminal. Administración solicita configurar la verificación en dos pasos
en el primer acceso. En la demo encontrarás grupos, horarios, asistencias,
tareas, entregas y dos periodos de historial.

Si los puertos predeterminados están ocupados, ejecuta por ejemplo:

```bash
SICAT_DEMO_API_PORT=4300 SICAT_DEMO_WEB_PORT=5177 npm --prefix backend run demo:local
```

Abre la dirección que imprime el comando. Las ejecuciones posteriores conservan
los datos de la demo. Usa `Ctrl+C` para detener ambos servicios.

## URLs
- Frontend: http://localhost:5173
- Backend API: http://localhost:3000/api
- Swagger docs: http://localhost:3000/api/docs
