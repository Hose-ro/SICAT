import { BadRequestException } from '@nestjs/common';
import type { PrismaClient } from '@prisma/client';
import { validatedUploadStorage } from '../common/uploads/validated-upload';
import type { Options } from 'multer';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'path';

/**
 * Carpeta donde se guardaban los archivos antes de pasarlos a la BD. Sólo se
 * lee para los registros viejos que todavía no tienen `ArchivoContenido`.
 */
const LEGACY_UPLOAD_ROOT = join(process.cwd(), 'uploads', 'tareas');
const MAX_FILES = 12;

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
]);

// Sin `directory`: el archivo validado queda en memoria (`file.buffer`) y se
// guarda en `ArchivoContenido`. El disco de Render no sobrevive a un deploy.
export const tareasUploadOptions: Options = {
  storage: validatedUploadStorage({
    maxBytes: 15 * 1024 * 1024,
  }),
  fileFilter: (_req, file, cb) => {
    const extension = extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(extension)) {
      return cb(
        new BadRequestException(
          'Solo se permiten archivos PDF, Word o imágenes',
        ) as any,
        false,
      );
    }
    cb(null, true);
  },
  limits: {
    files: MAX_FILES,
    fileSize: 15 * 1024 * 1024,
  },
};

/**
 * Ruta lógica con la que se guarda un archivo en la BD. No se sirve como
 * estático: `TareasArchivosController` la resuelve tras verificar sesión y
 * pertenencia, así que sólo el nombre de archivo es público.
 */
export function buildUploadUrl(filename: string) {
  return `/uploads/tareas/${filename}`;
}

/** Nombres generados por `nombreArchivoNuevo`: UUID + extensión permitida. */
const UPLOAD_FILENAME =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|docx?|png|jpe?g|webp)$/;

export function isUploadFilename(filename: string) {
  return UPLOAD_FILENAME.test(filename);
}

export function fileTypeFromName(name: string) {
  const extension = extname(name).toLowerCase();
  if (extension === '.pdf') return 'PDF';
  if (extension === '.doc' || extension === '.docx') return 'WORD';
  if (['.png', '.jpg', '.jpeg', '.webp'].includes(extension)) return 'IMAGEN';
  return 'OTRO';
}

export function isImageFile(name: string) {
  return ['.png', '.jpg', '.jpeg', '.webp'].includes(
    extname(name).toLowerCase(),
  );
}

/** Nombre único con el que se identifica el archivo en su URL lógica. */
export function nombreArchivoNuevo(originalname: string) {
  return `${randomUUID()}${extname(originalname).toLowerCase()}`;
}

const MIME_POR_EXTENSION: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx':
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

export function mimeDeArchivo(name: string) {
  return (
    MIME_POR_EXTENSION[extname(name).toLowerCase()] ??
    'application/octet-stream'
  );
}

/** Datos para `contenido: { create }` a partir de bytes ya validados. */
export function contenidoParaBd(datos: Uint8Array, mime: string) {
  return { mime, tamano: datos.length, datos: new Uint8Array(datos) };
}

/** `contenido: { create }` de un archivo recién subido y validado. */
export function contenidoSubido(file: Express.Multer.File) {
  return contenidoParaBd(
    file.buffer,
    file.mimetype || mimeDeArchivo(file.originalname),
  );
}

export type ReferenciaArchivo =
  { tareaArchivoId: number } | { entregaArchivoId: number };

type ClienteContenido = Pick<PrismaClient, 'archivoContenido'>;

/**
 * Bytes de un adjunto o evidencia. Si el registro es anterior a guardar en la
 * BD, intenta leerlo de la carpeta vieja y, si sigue ahí, lo copia a la BD
 * para la próxima vez. Devuelve null si el archivo ya no existe en ningún lado.
 */
export async function leerContenidoArchivo(
  prisma: ClienteContenido,
  referencia: ReferenciaArchivo,
  url: string,
): Promise<{ datos: Buffer; mime: string } | null> {
  const fila = await prisma.archivoContenido.findUnique({
    where: referencia as never,
    select: { datos: true, mime: true },
  });
  if (fila) return { datos: Buffer.from(fila.datos), mime: fila.mime };

  const filename = url.split('/').pop() ?? '';
  if (!isUploadFilename(filename)) return null;
  let datos: Buffer;
  try {
    datos = await readFile(join(LEGACY_UPLOAD_ROOT, filename));
  } catch {
    return null;
  }
  const mime = mimeDeArchivo(filename);
  await prisma.archivoContenido
    .create({ data: { ...referencia, ...contenidoParaBd(datos, mime) } })
    .catch(() => undefined);
  return { datos, mime };
}

export function collectUploadedFiles(
  files?: Record<string, Express.Multer.File[]>,
): Express.Multer.File[] {
  if (!files) return [];
  return Object.values(files).flat().filter(Boolean);
}
