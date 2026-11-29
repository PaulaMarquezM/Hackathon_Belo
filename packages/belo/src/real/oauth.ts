import { auth, type OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import type { OAuthClientInformationMixed, OAuthClientMetadata, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";

import { BeloError } from "../adapter";
import { guardarSesion, type SesionBelo } from "./sesion";

export const BELO_MCP_URL = process.env.BELO_MCP_URL ?? "https://b2b.belo.app/mcp";
/**
 * El registro dinámico automático del SDK lo frena Cloudflare (403). El servidor OAuth real es
 * bifrost y su /oauth/register acepta el registro hecho a mano con redirección en loopback (localhost).
 */
export const BELO_REGISTRO_URL = process.env.BELO_OAUTH_REGISTER_URL ?? "https://bifrost.belo.app/oauth/register";
/** Consultar + convertir monedas. offline_access permite refrescar sin volver a pedir login. */
export const BELO_SCOPES =
  process.env.BELO_SCOPES ?? "account:read transactions:read vaults:read swaps:execute offline_access";

declare global {
  var __beloClientes: Map<string, OAuthClientInformationMixed> | undefined;
}

/** Un cliente OAuth registrado por redirect_uri (se reutiliza entre sesiones del mismo proceso). */
function clientesRegistrados() {
  globalThis.__beloClientes ??= new Map();
  return globalThis.__beloClientes;
}

export function metadatosCliente(redirectUrl: string): OAuthClientMetadata {
  return {
    client_name: "AgenticAIX4Belo",
    redirect_uris: [redirectUrl],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
    scope: BELO_SCOPES,
  };
}

/** Registro manual contra bifrost. Devuelve null si falla (el SDK intentará su registro dinámico). */
export async function registrarClienteManual(redirectUrl: string, fetchFn: typeof fetch = fetch) {
  const enCache = clientesRegistrados().get(redirectUrl);
  if (enCache) return enCache;
  if (process.env.BELO_CLIENT_ID) {
    const info = { client_id: process.env.BELO_CLIENT_ID };
    clientesRegistrados().set(redirectUrl, info);
    return info;
  }
  try {
    const respuesta = await fetchFn(BELO_REGISTRO_URL, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(metadatosCliente(redirectUrl)),
    });
    if (!respuesta.ok) return null;
    const datos = (await respuesta.json()) as { client_id?: unknown };
    if (typeof datos.client_id !== "string") return null;
    const info = datos as OAuthClientInformationMixed;
    clientesRegistrados().set(redirectUrl, info);
    return info;
  } catch {
    return null;
  }
}

/** OAuthClientProvider del SDK respaldado por nuestra sesión de servidor. PKCE S256 lo maneja el SDK. */
export class ProveedorOAuthBelo implements OAuthClientProvider {
  urlAutorizacion: URL | null = null;

  constructor(private readonly sesion: SesionBelo) {}

  get redirectUrl() {
    return this.sesion.redirectUrl;
  }

  get clientMetadata() {
    return metadatosCliente(this.sesion.redirectUrl);
  }

  state() {
    this.sesion.state ??= crypto.randomUUID();
    guardarSesion(this.sesion);
    return this.sesion.state;
  }

  clientInformation() {
    return this.sesion.clientInformation ?? clientesRegistrados().get(this.sesion.redirectUrl);
  }

  saveClientInformation(info: OAuthClientInformationMixed) {
    this.sesion.clientInformation = info;
    clientesRegistrados().set(this.sesion.redirectUrl, info);
    guardarSesion(this.sesion);
  }

  tokens() {
    return this.sesion.tokens;
  }

  saveTokens(tokens: OAuthTokens) {
    this.sesion.tokens = tokens;
    guardarSesion(this.sesion);
  }

  redirectToAuthorization(url: URL) {
    this.urlAutorizacion = url;
  }

  saveCodeVerifier(verifier: string) {
    this.sesion.codeVerifier = verifier;
    guardarSesion(this.sesion);
  }

  codeVerifier() {
    if (!this.sesion.codeVerifier) throw new BeloError("BELO_NO_CONECTADO", "Falta el verificador PKCE: volvé a conectar Belo.");
    return this.sesion.codeVerifier;
  }

  invalidateCredentials(alcance: "all" | "client" | "tokens" | "verifier" | "discovery") {
    if (alcance === "all" || alcance === "tokens") this.sesion.tokens = undefined;
    if (alcance === "all" || alcance === "client") {
      this.sesion.clientInformation = undefined;
      clientesRegistrados().delete(this.sesion.redirectUrl);
    }
    if (alcance === "all" || alcance === "verifier") this.sesion.codeVerifier = undefined;
    guardarSesion(this.sesion);
  }
}

/** Paso 1: devuelve la URL de login de Belo a la que hay que redirigir a la persona. */
export async function iniciarOAuth(sesion: SesionBelo): Promise<URL | null> {
  const registrado = await registrarClienteManual(sesion.redirectUrl);
  if (registrado) sesion.clientInformation = registrado;
  guardarSesion(sesion);
  const proveedor = new ProveedorOAuthBelo(sesion);
  const resultado = await auth(proveedor, { serverUrl: BELO_MCP_URL, scope: BELO_SCOPES });
  return resultado === "REDIRECT" ? proveedor.urlAutorizacion : null;
}

/** Paso 2: canjea el código del callback por tokens (quedan solo en servidor). */
export async function completarOAuth(sesion: SesionBelo, codigo: string, state: string | null) {
  if (!sesion.state || state !== sesion.state) {
    throw new BeloError("BELO_NO_CONECTADO", "La respuesta de Belo no coincide con este inicio de sesión. Volvé a conectar.");
  }
  const proveedor = new ProveedorOAuthBelo(sesion);
  const resultado = await auth(proveedor, { serverUrl: BELO_MCP_URL, authorizationCode: codigo, scope: BELO_SCOPES });
  if (resultado !== "AUTHORIZED") throw new BeloError("BELO_NO_CONECTADO", "Belo no autorizó la conexión.");
  sesion.state = undefined;
  sesion.codeVerifier = undefined;
  guardarSesion(sesion);
}
