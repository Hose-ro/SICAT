import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'crypto';

/*
 * Verificación en dos pasos (TOTP, RFC 6238): HMAC-SHA1, 6 dígitos, pasos de
 * 30 s, compatible con Google Authenticator, Microsoft Authenticator y 1Password.
 */

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const PASO_S = 30;
export const ROLES_DOS_PASOS = ['ADMIN', 'JEFE_CARRERA'] as const;

export const requiereDosPasos = (rol: string) =>
  (ROLES_DOS_PASOS as readonly string[]).includes(rol);

export function base32(buffer: Buffer) {
  let bits = '';
  for (const byte of buffer) bits += byte.toString(2).padStart(8, '0');
  let salida = '';
  for (let i = 0; i < bits.length; i += 5)
    salida += ALFABETO[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
  return salida;
}

function deBase32(texto: string) {
  let bits = '';
  for (const letra of texto.replace(/[\s=]/g, '').toUpperCase()) {
    const valor = ALFABETO.indexOf(letra);
    if (valor < 0) throw new Error('Secreto base32 inválido');
    bits += valor.toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8)
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

export const nuevoSecreto = () => base32(randomBytes(20));

export const pasoActual = (ahora = Date.now()) =>
  Math.floor(ahora / 1000 / PASO_S);

export function codigoTotp(secreto: string, paso: number, digitos = 6) {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(paso));
  const hmac = createHmac('sha1', deBase32(secreto)).update(contador).digest();
  const desfase = hmac[hmac.length - 1] & 0x0f;
  const numero = hmac.readUInt32BE(desfase) & 0x7fffffff;
  return String(numero % 10 ** digitos).padStart(digitos, '0');
}

/**
 * Paso en que el código es válido (±1 paso por desfase del reloj del
 * teléfono), o null. `ultimoPaso` evita reusar un código ya aceptado.
 */
export function verificarTotp(
  secreto: string,
  codigo: string,
  ultimoPaso: number | null,
  ahora = Date.now(),
) {
  if (!/^\d{6}$/.test(codigo)) return null;
  const actual = pasoActual(ahora);
  for (const paso of [actual - 1, actual, actual + 1]) {
    if (ultimoPaso != null && paso <= ultimoPaso) continue;
    const esperado = Buffer.from(codigoTotp(secreto, paso));
    if (timingSafeEqual(esperado, Buffer.from(codigo))) return paso;
  }
  return null;
}

export const uriTotp = (secreto: string, cuenta: string) =>
  `otpauth://totp/${encodeURIComponent(`SICAT:${cuenta}`)}?secret=${secreto}&issuer=SICAT&algorithm=SHA1&digits=6&period=${PASO_S}`;

// El secreto se guarda cifrado; la clave sale de JWT_SECRET (si éste cambia,
// cada cuenta vuelve a configurar la verificación en dos pasos).
const clave = (jwtSecret: string) =>
  Buffer.from(hkdfSync('sha256', jwtSecret, 'sicat', 'totp-secreto', 32));

export function cifrarSecreto(secreto: string, jwtSecret: string) {
  const iv = randomBytes(12);
  const cifrador = createCipheriv('aes-256-gcm', clave(jwtSecret), iv);
  const datos = Buffer.concat([cifrador.update(secreto), cifrador.final()]);
  return [iv, cifrador.getAuthTag(), datos]
    .map((b) => b.toString('base64url'))
    .join('.');
}

export function descifrarSecreto(guardado: string, jwtSecret: string) {
  const [iv, etiqueta, datos] = guardado
    .split('.')
    .map((p) => Buffer.from(p, 'base64url'));
  const descifrador = createDecipheriv('aes-256-gcm', clave(jwtSecret), iv);
  descifrador.setAuthTag(etiqueta);
  return Buffer.concat([
    descifrador.update(datos),
    descifrador.final(),
  ]).toString();
}

// Sin 0/O ni 1/I para dictarlos o copiarlos sin errores.
const ALFABETO_RECUPERACION = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function codigosRecuperacion(cantidad = 10) {
  return Array.from({ length: cantidad }, () => {
    const letras = Array.from(
      { length: 8 },
      () => ALFABETO_RECUPERACION[randomInt(ALFABETO_RECUPERACION.length)],
    ).join('');
    return `${letras.slice(0, 4)}-${letras.slice(4)}`;
  });
}

export const normalizarRecuperacion = (codigo: string) =>
  codigo.replace(/[\s-]/g, '').toUpperCase();

export const hashRecuperacion = (codigo: string) =>
  createHash('sha256').update(normalizarRecuperacion(codigo)).digest('hex');
