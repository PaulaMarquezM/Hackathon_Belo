import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";

import type { OAuthClientInformationMixed, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";

/**
 * Sesión OAuth con Belo. Vive SOLO en el servidor:
 *  - en memoria del proceso (fuente principal), indexada por un id aleatorio;
 *  - y una copia cifrada (AES-256-GCM) en una cookie httpOnly para sobrevivir a reinicios de `next dev`.
 * Nunca se loguea ni se manda al navegador en claro.
 */
export interface SesionBelo {
  sid: string;
  redirectUrl: string;
  clientInformation?: OAuthClientInformationMixed;
  tokens?: OAuthTokens;
  codeVerifier?: string;
  state?: string;
  creadaEn: string;
}

export const NOMBRE_COOKIE = "belo_sesion";
/** Igual que el acceso de Belo: si nadie lo usa, se pide login de nuevo. */
export const DURACION_COOKIE_SEGUNDOS = 60 * 60 * 8;
const LARGO_MAXIMO_COOKIE = 3800;

declare global {
  var __beloSesiones: Map<string, SesionBelo> | undefined;
  var __beloSecretoEfimero: string | undefined;
}

function sesiones() {
  globalThis.__beloSesiones ??= new Map();
  return globalThis.__beloSesiones;
}

function clave() {
  const secreto = process.env.BELO_SESSION_SECRET;
  if (secreto && secreto.length >= 16) return createHash("sha256").update(secreto).digest();
  // Sin secreto configurado: uno efímero por proceso (la cookie deja de servir al reiniciar, la memoria no).
  globalThis.__beloSecretoEfimero ??= randomBytes(32).toString("hex");
  return createHash("sha256").update(globalThis.__beloSecretoEfimero).digest();
}

export function cifrar(texto: string): string {
  const iv = randomBytes(12);
  const cifrador = createCipheriv("aes-256-gcm", clave(), iv);
  const cuerpo = Buffer.concat([cifrador.update(texto, "utf8"), cifrador.final()]);
  return Buffer.concat([iv, cifrador.getAuthTag(), cuerpo]).toString("base64url");
}

export function descifrar(valor: string): string | null {
  try {
    const datos = Buffer.from(valor, "base64url");
    const descifrador = createDecipheriv("aes-256-gcm", clave(), datos.subarray(0, 12));
    descifrador.setAuthTag(datos.subarray(12, 28));
    return Buffer.concat([descifrador.update(datos.subarray(28)), descifrador.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export function nuevaSesion(redirectUrl: string): SesionBelo {
  const sesion: SesionBelo = { sid: randomUUID(), redirectUrl, creadaEn: new Date().toISOString() };
  sesiones().set(sesion.sid, sesion);
  return sesion;
}

export function guardarSesion(sesion: SesionBelo) {
  sesiones().set(sesion.sid, sesion);
}

export function borrarSesion(sid: string) {
  sesiones().delete(sid);
}

/** Valor de la cookie: la sesión completa cifrada si entra, si no solo el id (también cifrado). */
export function valorCookie(sesion: SesionBelo): string {
  const completo = cifrar(JSON.stringify(sesion));
  return completo.length <= LARGO_MAXIMO_COOKIE ? completo : cifrar(JSON.stringify({ sid: sesion.sid }));
}

export function leerCookie(cabecera: string | null | undefined, nombre = NOMBRE_COOKIE): string | null {
  if (!cabecera) return null;
  for (const parte of cabecera.split(";")) {
    const [k, ...resto] = parte.trim().split("=");
    if (k === nombre) return decodeURIComponent(resto.join("="));
  }
  return null;
}

/** Recupera la sesión desde la cookie: primero memoria, si no la copia cifrada. */
export function sesionDesdeCookie(valor: string | null | undefined): SesionBelo | null {
  if (!valor) return null;
  const texto = descifrar(valor);
  if (!texto) return null;
  let datos: Partial<SesionBelo>;
  try {
    datos = JSON.parse(texto) as Partial<SesionBelo>;
  } catch {
    return null;
  }
  if (!datos.sid) return null;
  const enMemoria = sesiones().get(datos.sid);
  if (enMemoria) return enMemoria;
  if (!datos.redirectUrl) return null;
  const restaurada = datos as SesionBelo;
  sesiones().set(restaurada.sid, restaurada);
  return restaurada;
}

export function sesionDesdeRequest(request: Request | undefined): SesionBelo | null {
  return sesionDesdeCookie(leerCookie(request?.headers.get("cookie")));
}
