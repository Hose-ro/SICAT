import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { PrismaClient } from '@prisma/client';
import { Client } from 'pg';
import { cargarDemo, credenciales } from './seeds/demo-local.seed';

const backend = resolve(__dirname, '..');
const frontend = resolve(backend, '../frontend');
const baseDemo = 'sicat_demo_local';
const host = '127.0.0.1';

function puertoDemo(
  variable: 'SICAT_DEMO_API_PORT' | 'SICAT_DEMO_WEB_PORT',
  predeterminado: number,
) {
  const puerto = Number(process.env[variable] ?? predeterminado);
  if (!Number.isInteger(puerto) || puerto < 1 || puerto > 65535) {
    throw new Error(`${variable} debe ser un puerto entre 1 y 65535.`);
  }
  return puerto;
}

async function prepararBase(urlLocal: string | undefined) {
  if (!urlLocal)
    throw new Error('Configura DATABASE_URL local en backend/.env.');
  const url = new URL(urlLocal);
  if (
    !['postgresql:', 'postgres:'].includes(url.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  ) {
    throw new Error('La demo requiere PostgreSQL en esta máquina.');
  }

  // Usa sólo la conexión local y un nombre dedicado, sin reutilizar parámetros
  // de conexión de la aplicación (Prisma, esquemas, poolers, etc.).
  url.search = '';
  url.pathname = '/postgres';
  const postgres = new Client({ connectionString: url.href });
  try {
    await postgres.connect();
    const existente = await postgres.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [baseDemo],
    );
    if (!existente.rowCount) {
      try {
        await postgres.query(`CREATE DATABASE "${baseDemo}"`);
      } catch (error) {
        if (error.code !== '42P04') throw error;
      }
    }
  } finally {
    await postgres.end();
  }

  url.pathname = `/${baseDemo}`;
  return url.href;
}

function iniciarDemo(env: NodeJS.ProcessEnv, puertoWeb: number, api: string) {
  const apiProcess = spawn(
    process.execPath,
    [require.resolve('ts-node/dist/bin.js'), '--transpile-only', 'src/main.ts'],
    { cwd: backend, env, stdio: 'inherit' },
  );
  const webProcess = spawn(
    process.execPath,
    [
      'node_modules/vite/bin/vite.js',
      '--config',
      'vite.audit.config.js',
      '--host',
      host,
      '--port',
      String(puertoWeb),
      '--strictPort',
    ],
    {
      cwd: frontend,
      env: { ...env, VITE_API_URL: api, VITE_SENTRY_DSN: '' },
      stdio: 'inherit',
    },
  );
  const children = [apiProcess, webProcess];
  let deteniendo = false;
  const detener = (code: number) => {
    if (deteniendo) return;
    deteniendo = true;
    process.exitCode = code;
    for (const child of children) child.kill();
  };
  process.once('SIGINT', () => detener(0));
  process.once('SIGTERM', () => detener(0));
  for (const child of children) {
    child.once('exit', (code) => detener(code ?? 1));
    child.once('error', (error) => {
      console.error(error.message);
      detener(1);
    });
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--serve')) {
    throw new Error('Uso: demo-local.ts [--serve]');
  }
  const puertoApi = puertoDemo('SICAT_DEMO_API_PORT', 3000);
  const puertoWeb = puertoDemo('SICAT_DEMO_WEB_PORT', 5173);
  if (puertoApi === puertoWeb) {
    throw new Error(
      'La API y el frontend de la demo requieren puertos distintos.',
    );
  }
  const web = `http://${host}:${puertoWeb}`;
  const api = `http://${host}:${puertoApi}/api`;
  const local = parseEnv(readFileSync(resolve(backend, '.env'), 'utf8'));
  const databaseUrl = await prepararBase(
    local.DIRECT_URL || local.DATABASE_URL,
  );
  const env = {
    ...process.env,
    DATABASE_URL: databaseUrl,
    DIRECT_URL: databaseUrl,
    NODE_ENV: 'development',
    APP_TIMEZONE: 'America/Mexico_City',
    TZ: 'America/Mexico_City',
    PORT: String(puertoApi),
    BIND_HOST: host,
    FRONTEND_URL: web,
    JWT_SECRET: randomBytes(32).toString('hex'),
    AUTH_EMAIL_ENABLED: 'false',
    CODIGOS_POR_CORREO_ENABLED: 'false',
    SENTRY_DSN: '',
    VAPID_PUBLIC_KEY: '',
    VAPID_PRIVATE_KEY: '',
  };
  Object.assign(process.env, { TZ: env.TZ, APP_TIMEZONE: env.APP_TIMEZONE });

  // La demo usa una base dedicada con el esquema actual, incluso si se creó
  // con una versión anterior del script y no tiene historial de migraciones.
  const schema = spawnSync(
    process.execPath,
    [
      resolve(backend, 'node_modules/.bin/prisma'),
      'db',
      'push',
      '--skip-generate',
    ],
    { cwd: backend, env, stdio: 'inherit' },
  );
  if (schema.error) throw schema.error;
  if (schema.status !== 0)
    throw new Error('No se pudo aplicar el esquema a la base de la demo.');

  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  try {
    await cargarDemo(prisma);
  } finally {
    await prisma.$disconnect();
  }

  console.log(`Demo local en ${web}/login (base ${baseDemo})`);
  console.table(credenciales);
  if (args[0] === '--serve') iniciarDemo(env, puertoWeb, api);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
