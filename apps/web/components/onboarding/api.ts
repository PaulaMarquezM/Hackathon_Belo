import { proponerReglasDeterminista } from "@/app/(onboarding)/_lib/reglas";
import { ejecutarSimulacion } from "@belo/motor";
import { USE_MOCKS, mockDilemas, mockMovimientos90Dias } from "@/lib/contrato/mocks";
import { borradorReglasSchema, dilemasResponseSchema, reglasResponseSchema, resultadoSimulacionSchema } from "@/lib/contrato/schemas";
import type { BorradorReglas, Dilema, Regla, RespuestaDilema, ResultadoSimulacion } from "@/lib/contrato/types";

/**
 * Cliente del Slice 2. Cada función usa el endpoint real y cae al fixture si el
 * endpoint no existe todavía o falla, sin cambiar la forma de los datos.
 */

async function pedir<T>(url: string, init: RequestInit | undefined, parse: (json: unknown) => T): Promise<T> {
  const respuesta = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  if (!respuesta.ok) throw new Error(`${url} respondió ${respuesta.status}`);
  return parse(await respuesta.json());
}

export async function cargarDilemas(): Promise<Dilema[]> {
  if (USE_MOCKS) return mockDilemas;
  try {
    return (await pedir("/api/onboarding/dilemas", undefined, (j) => dilemasResponseSchema.parse(j))).dilemas as Dilema[];
  } catch {
    return mockDilemas;
  }
}

export async function proponerReglas(respuestas: RespuestaDilema[], dilemas: Dilema[]): Promise<BorradorReglas> {
  try {
    return (await pedir(
      "/api/onboarding/reglas/proponer",
      { method: "POST", body: JSON.stringify({ respuestas }) },
      (j) => borradorReglasSchema.parse(j),
    )) as BorradorReglas;
  } catch {
    return proponerReglasDeterminista(respuestas, dilemas);
  }
}

export type Simulacion = { resultado: ResultadoSimulacion; deEjemplo: boolean };

/**
 * El simulador corre siempre contra el motor real (Slice 1): es determinista, usa el seed
 * y no toca Belo ni Supabase, así que también funciona con NEXT_PUBLIC_USE_MOCKS=true.
 * Si el endpoint falla, el navegador evalúa las mismas reglas sobre el mismo historial.
 */
export async function simular(reglas: Regla[]): Promise<Simulacion> {
  try {
    const resultado = await pedir(
      "/api/motor/simular",
      { method: "POST", body: JSON.stringify({ reglas }) },
      (j) => resultadoSimulacionSchema.parse(j),
    );
    return { resultado: resultado as ResultadoSimulacion, deEjemplo: false };
  } catch {
    return { resultado: ejecutarSimulacion(reglas, mockMovimientos90Dias), deEjemplo: true };
  }
}

/** Reglas activas guardadas, para simularlas sin volver a responder los dilemas. */
export async function cargarReglasActivas(): Promise<Regla[]> {
  try {
    const { reglas } = await pedir("/api/reglas", undefined, (j) => reglasResponseSchema.parse(j));
    return (reglas as Regla[]).filter((r) => r.activa);
  } catch {
    return [];
  }
}

export async function confirmarReglas(reglas: Regla[]): Promise<Regla[]> {
  return (await pedir("/api/reglas/confirmar", { method: "POST", body: JSON.stringify({ reglas }) }, (j) => reglasResponseSchema.parse(j)))
    .reglas as Regla[];
}
