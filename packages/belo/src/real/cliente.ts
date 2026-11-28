import { UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

import { BeloError } from "../adapter";
import { BELO_MCP_URL, ProveedorOAuthBelo } from "./oauth";
import type { SesionBelo } from "./sesion";

/** Lo mínimo que el adapter necesita del MCP: llamar una herramienta y recibir JSON. Inyectable en tests. */
export interface LlamadorMcp {
  llamar(herramienta: string, argumentos?: Record<string, unknown>): Promise<unknown>;
}

declare global {
  var __beloClientesMcp: Map<string, Promise<Client>> | undefined;
}

function conexiones() {
  globalThis.__beloClientesMcp ??= new Map();
  return globalThis.__beloClientesMcp;
}

export function olvidarConexion(sid: string) {
  const conexion = conexiones().get(sid);
  conexiones().delete(sid);
  void conexion?.then((c) => c.close()).catch(() => undefined);
}

/** Traduce errores de red/MCP a los códigos del contrato. No incluye tokens ni datos personales. */
export function traducirError(error: unknown): BeloError {
  if (error instanceof BeloError) return error;
  if (error instanceof UnauthorizedError) return new BeloError("BELO_NO_CONECTADO", "Tu sesión con Belo venció. Volvé a conectar.");
  const texto = error instanceof Error ? error.message : String(error);
  if (/\b429\b|too many|demasiad|rate.?limit/i.test(texto)) {
    return new BeloError("BELO_RATE_LIMIT", "Belo pidió esperar un minuto antes de seguir.");
  }
  if (/permis|forbidden|\b403\b|insufficient.?scope/i.test(texto)) {
    return new BeloError("BELO_SIN_PERMISO", "Falta un permiso en Belo (por ejemplo \"convertir monedas\"). Desconectá y volvé a conectar tildándolo.");
  }
  if (/\b401\b|unauthori[sz]ed|invalid.?token|no conectad/i.test(texto)) {
    return new BeloError("BELO_NO_CONECTADO", "Tu sesión con Belo venció. Volvé a conectar.");
  }
  return new BeloError("BELO_NO_CONECTADO", `Belo no respondió como esperábamos: ${texto.slice(0, 200)}`, 502);
}

async function conectar(sesion: SesionBelo): Promise<Client> {
  const transporte = new StreamableHTTPClientTransport(new URL(BELO_MCP_URL), {
    authProvider: new ProveedorOAuthBelo(sesion),
  });
  const cliente = new Client({ name: "belo-permisos", version: "0.1.0" });
  await cliente.connect(transporte);
  return cliente;
}

/** Extrae el JSON de un resultado de herramienta MCP (structuredContent o el texto JSON). */
export function contenidoDeResultado(resultado: {
  structuredContent?: unknown;
  content?: unknown;
  isError?: boolean;
}): unknown {
  const textos = Array.isArray(resultado.content)
    ? resultado.content
        .filter((c): c is { type: "text"; text: string } => !!c && typeof c === "object" && (c as { type?: string }).type === "text")
        .map((c) => c.text)
    : [];
  if (resultado.isError) throw new Error(textos.join(" ") || "La herramienta de Belo devolvió un error.");
  if (resultado.structuredContent !== undefined) return resultado.structuredContent;
  const texto = textos.join("");
  try {
    return JSON.parse(texto);
  } catch {
    return texto;
  }
}

export function llamadorDeSesion(sesion: SesionBelo): LlamadorMcp {
  if (!sesion.tokens?.access_token) {
    throw new BeloError("BELO_NO_CONECTADO", "Conectá tu cuenta de Belo para usar el modo real.");
  }
  return {
    async llamar(herramienta, argumentos = {}) {
      let pendiente = conexiones().get(sesion.sid);
      if (!pendiente) {
        pendiente = conectar(sesion);
        conexiones().set(sesion.sid, pendiente);
        pendiente.catch(() => conexiones().delete(sesion.sid));
      }
      try {
        const cliente = await pendiente;
        const resultado = await cliente.callTool({ name: herramienta, arguments: argumentos });
        return contenidoDeResultado(resultado as Parameters<typeof contenidoDeResultado>[0]);
      } catch (error) {
        const traducido = traducirError(error);
        if (traducido.code === "BELO_NO_CONECTADO") olvidarConexion(sesion.sid);
        throw traducido;
      }
    },
  };
}
