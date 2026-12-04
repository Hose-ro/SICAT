# Respaldos de la base de datos

## Qué se respalda y dónde

El workflow `.github/workflows/respaldo-bd.yml` corre cada noche a las 02:00
(hora del centro de México) y también a mano desde **Actions → Respaldo de la
base → Run workflow**.

1. `pg_dump --format=custom` contra la **URL directa** de Neon (sin `-pooler`
   ni `pgbouncer=true`; si la URL apunta al pooler, el workflow falla).
2. Cifra el respaldo con `gpg` (AES-256) usando el secreto `BACKUP_PASSPHRASE`.
   Nunca se guarda sin cifrar: el repositorio es público.
3. Comprueba que se descifra y que `pg_restore --list` lo lee.
4. Guarda dos copias del mismo archivo `sicat-AAAAMMDDThhmmssZ.dump.gpg`:
   - **Cloudflare R2**, en `respaldos/` del bucket. El bucket borra los de más
     de 30 días con su regla de ciclo de vida.
   - **Artefacto de GitHub** de la ejecución, con 30 días de retención.

Sin la frase de `BACKUP_PASSPHRASE` los respaldos no se pueden abrir.
Guárdala también fuera de GitHub (gestor de contraseñas de la institución).

## Configuración (una sola vez)

En Cloudflare:

1. **R2 → Create bucket**, por ejemplo `sicat-respaldos`, sin acceso público.
2. En el bucket, **Settings → Object lifecycle rules → Add rule**: prefijo
   `respaldos/`, *Delete objects* a los **30 días**.
3. **R2 → Manage R2 API Tokens → Create API token**: permiso *Object Read &
   Write*, limitado a ese bucket. Copia el *Access Key ID* y el *Secret Access
   Key*. El *Account ID* aparece en la página de R2.

En GitHub, **Settings → Secrets and variables → Actions → New repository
secret**:

| Secreto | Valor |
|---|---|
| `NEON_DIRECT_URL` | Cadena de conexión de Neon **sin** `-pooler` en el host (la misma que `DIRECT_URL` de Render). |
| `BACKUP_PASSPHRASE` | Frase larga y aleatoria, por ejemplo `openssl rand -base64 32`. |
| `R2_ACCOUNT_ID` | Account ID de Cloudflare. |
| `R2_ACCESS_KEY_ID` | Access Key ID del token de R2. |
| `R2_SECRET_ACCESS_KEY` | Secret Access Key del token de R2. |
| `R2_BUCKET` | Nombre del bucket (`sicat-respaldos`). |

Después ejecuta el workflow a mano una vez y confirma que termina en verde.

`PG_MAJOR` en el workflow (hoy `17`) debe ser igual o mayor que la versión de
Postgres del proyecto en Neon (**Settings → General**).

GitHub desactiva los workflows programados de un repositorio público tras 60
días sin actividad. Si eso pasa, vuelve a activarlo en la pestaña Actions.

## Restaurar un respaldo

Antes de un respaldo nocturno, considera el *point-in-time restore* de Neon
(**Branches → Restore**), que vuelve a cualquier momento de su ventana de
historial sin descargar nada. Este procedimiento es para cuando eso no alcanza
o Neon no está disponible.

Necesitas `gpg` y `pg_restore` de la misma versión mayor que `PG_MAJOR` o más
nueva (en macOS: `brew install gnupg postgresql@17`).

### 1. Descargar

Desde R2: en el panel de Cloudflare, **R2 → sicat-respaldos → respaldos/** y
descarga el archivo. O con la CLI de AWS:

```bash
aws s3 cp s3://sicat-respaldos/respaldos/sicat-AAAAMMDDThhmmssZ.dump.gpg . --endpoint-url https://<ACCOUNT_ID>.r2.cloudflarestorage.com
```

Desde GitHub, si es de los últimos 30 días: **Actions → Respaldo de la base →**
la ejecución **→ Artifacts**, o:

```bash
gh run download <id-de-la-ejecución> --repo <dueño>/SICAT
```

### 2. Descifrar

```bash
gpg --decrypt -o sicat.dump sicat-AAAAMMDDThhmmssZ.dump.gpg
```

Pide la frase de `BACKUP_PASSPHRASE`. Revisa el contenido con
`pg_restore --list sicat.dump | head`.

### 3. Restaurar en una base nueva, nunca encima de la de producción

Crea una base vacía: en Neon, **Branches → Create branch** o una base nueva en
el proyecto; en local, `createdb sicat_restaurada`. Luego:

```bash
pg_restore --no-owner --no-privileges --exit-on-error --dbname="<URL directa de la base nueva>" sicat.dump
```

El respaldo incluye la tabla `_prisma_migrations`, así que la base restaurada
queda al día con las migraciones y `prisma migrate deploy` no reaplica nada.

### 4. Verificar y cambiar

1. Apunta un backend local a la base restaurada y revisa que inicie sesión,
   abra listas de asistencia y calificaciones.
2. `GET /api/salud` debe responder `{"estado":"ok","base":"ok"}`.
3. Si todo está bien, cambia `DATABASE_URL` (con pooler) y `DIRECT_URL` (sin
   pooler) en Render para que apunten a la base restaurada, y vuelve a
   desplegar.
4. Borra `sicat.dump` de tu equipo: contiene datos personales sin cifrar.

## Monitoreo

- `GET /api/salud` (sin sesión) responde 200 si la base contesta y 503 si no.
  Configúralo en un monitor externo (UptimeRobot, Better Stack, etc.) cada
  5 minutos.
- Errores a Sentry sólo si existen `SENTRY_DSN` (Render) o `VITE_SENTRY_DSN`
  (build de Cloudflare). No se envían cuerpos, cookies, encabezados, query
  strings, datos de usuario ni variables locales.
