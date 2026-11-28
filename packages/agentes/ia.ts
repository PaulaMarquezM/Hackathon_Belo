import "server-only";

import { openai } from "@ai-sdk/openai";
import { generateText, NoObjectGeneratedError, Output, type LanguageModelUsage } from "ai";
import { z } from "zod";

export const COOKIE_SESION_IA = "belo-sesion-ia";

export type UsoAgente =
  | "orquestador"
  | "analista"
  | "suscripciones"
  | "seguridad"
  | "ahorro_inversion"
  | "dilemas";

// USD por millón de tokens, según docs/COSTOS.md.
const tarifas: Record<string, { entrada: number; salida: number }> = {
  "gpt-4o-mini": { entrada: 0.15, salida: 0.6 },
  "gpt-4o": { entrada: 2.5, salida: 10 },
};

type Medicion = {
  fecha: number;
  sesion: string;
  uso: UsoAgente;
  modelo: string;
  entrada: number | null;
  salida: number | null;
  costoUsd: number | null;
};

const memoria = globalThis as typeof globalThis & { usoAgentesBelo?: Medicion[] };
const registros = (memoria.usoAgentesBelo ??= []);
const duracionSesion = 24 * 60 * 60 * 1000;

function descartarVencidos() {
  const desde = Date.now() - duracionSesion;
  while (registros.length && registros[0].fecha < desde) registros.shift();
}

function registrar(sesion: string, uso: UsoAgente, modelo: string, tokens?: LanguageModelUsage) {
  const entrada = tokens?.inputTokens ?? null;
  const salida = tokens?.outputTokens ?? null;
  const tarifa = tarifas[modelo];
  const costoUsd =
    tarifa && entrada !== null && salida !== null
      ? (entrada * tarifa.entrada + salida * tarifa.salida) / 1_000_000
      : null;
  descartarVencidos();
  registros.push({ sesion, fecha: Date.now(), uso, modelo, entrada, salida, costoUsd });
  console.info("[agentes/ia]", { uso, modelo, entrada, salida, costoUsd });
}

export function resumirUsoIA(sesion?: string) {
  descartarVencidos();
  const llamadas = registros.filter((r) => r.sesion === sesion);
  const completo = llamadas.every((r) => r.costoUsd !== null);
  const costoUsd = completo ? llamadas.reduce((s, r) => s + r.costoUsd!, 0) : null;
  return {
    llamadas: llamadas.length,
    tokensEntrada: llamadas.reduce((s, r) => s + (r.entrada ?? 0), 0),
    tokensSalida: llamadas.reduce((s, r) => s + (r.salida ?? 0), 0),
    sinMedicion: llamadas.filter((r) => r.entrada === null || r.salida === null).length,
    costoUsd,
    mensualUsd: llamadas.length && costoUsd !== null ? (costoUsd / llamadas.length) * 30 : null,
  };
}

/** Único acceso al proveedor. Slice 2 usa uso="dilemas" con su schema y su borrador de respaldo. */
export async function generarConIA<T>({
  uso,
  sesion,
  sistema,
  contexto,
  schema,
  respaldo,
}: {
  uso: UsoAgente;
  sesion: string;
  sistema: string;
  contexto: string;
  schema: z.ZodType<T>;
  respaldo: NoInfer<T>;
}): Promise<T> {
  const local = schema.parse(respaldo);
  if (!process.env.OPENAI_API_KEY?.trim()) return local;

  const modelo =
    uso === "dilemas"
      ? process.env.IA_MODELO_DILEMAS?.trim() || "gpt-4o"
      : process.env.IA_MODELO_RAPIDO?.trim() || "gpt-4o-mini";

  for (let intento = 0; intento < 2; intento++) {
    try {
      const resultado = await generateText({
        model: openai.chat(modelo),
        // El borrador de reglas admite campos opcionales. Output.object valida ambos modos con Zod.
        providerOptions: { openai: { strictJsonSchema: uso !== "dilemas" } },
        system:
          intento === 0 ? sistema : sistema + " Corregí la salida anterior y respetá exactamente el esquema.",
        prompt: contexto,
        output: Output.object({ schema }),
        maxRetries: 0,
        abortSignal: AbortSignal.timeout(8_000),
        maxOutputTokens: uso === "dilemas" ? 2500 : 350,
      });
      const objeto = resultado.output;
      registrar(sesion, uso, modelo, resultado.totalUsage);
      return objeto;
    } catch (error) {
      const invalido = NoObjectGeneratedError.isInstance(error);
      registrar(sesion, uso, modelo, invalido ? error.usage : undefined);
      if (!invalido) break;
    }
  }
  return local;
}
