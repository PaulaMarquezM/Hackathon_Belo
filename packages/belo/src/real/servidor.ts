/**
 * Helpers para las rutas /api/belo/* (sin depender de Next: reciben Request y devuelven datos).
 * Los tokens nunca salen de acá hacia el navegador: solo una cookie httpOnly cifrada.
 */
import { BeloError } from "../adapter";
import { olvidarConexion } from "./cliente";
import { completarOAuth, iniciarOAuth } from "./oauth";
import {
  borrarSesion,
  DURACION_COOKIE_SEGUNDOS,
  NOMBRE_COOKIE,
  nuevaSesion,
  sesionDesdeRequest,
  valorCookie,
  type SesionBelo,
} from "./sesion";

export { NOMBRE_COOKIE } from "./sesion";

export interface CookieSesion {
  nombre: string;
  valor: string;
  opciones: { httpOnly: true; sameSite: "lax"; secure: boolean; path: "/"; maxAge: number };
}

function cookie(sesion: SesionBelo, request: Request, maxAge = DURACION_COOKIE_SEGUNDOS): CookieSesion {
  return {
    nombre: NOMBRE_COOKIE,
    valor: maxAge > 0 ? valorCookie(sesion) : "",
    opciones: { httpOnly: true, sameSite: "lax", secure: new URL(request.url).protocol === "https:", path: "/", maxAge },
  };
}

/** Callback de OAuth. Belo solo acepta loopback (http://localhost) o dominios https de su lista. */
export function urlCallback(request: Request) {
  const configurada = process.env.BELO_REDIRECT_URL;
  if (configurada) return configurada;
  const url = new URL("/api/belo/oauth/callback", request.url);
  if (url.hostname === "127.0.0.1" || url.hostname === "[::1]") url.hostname = "localhost";
  return url.toString();
}

export async function iniciarConexion(request: Request): Promise<{ url: URL; cookie: CookieSesion }> {
  const sesion = nuevaSesion(urlCallback(request));
  const url = await iniciarOAuth(sesion);
  if (!url) throw new BeloError("BELO_NO_CONECTADO", "Belo no devolvió una página de inicio de sesión.");
  return { url, cookie: cookie(sesion, request) };
}

export async function completarConexion(request: Request): Promise<CookieSesion> {
  const parametros = new URL(request.url).searchParams;
  const error = parametros.get("error");
  if (error) throw new BeloError("BELO_NO_CONECTADO", `Belo canceló la conexión (${error.slice(0, 60)}).`);
  const codigo = parametros.get("code");
  if (!codigo) throw new BeloError("BELO_NO_CONECTADO", "Belo no devolvió el código de autorización.");
  const sesion = sesionDesdeRequest(request);
  if (!sesion) throw new BeloError("BELO_NO_CONECTADO", "Se perdió la sesión de conexión. Volvé a tocar \"Conectar Belo\".");
  await completarOAuth(sesion, codigo, parametros.get("state"));
  return cookie(sesion, request);
}

export function estaConectado(request: Request): boolean {
  return !!sesionDesdeRequest(request)?.tokens?.access_token;
}

export function desconectar(request: Request): CookieSesion {
  const sesion = sesionDesdeRequest(request);
  if (sesion) {
    olvidarConexion(sesion.sid);
    borrarSesion(sesion.sid);
  }
  return cookie(sesion ?? { sid: "x", redirectUrl: "", creadaEn: "" }, request, 0);
}
