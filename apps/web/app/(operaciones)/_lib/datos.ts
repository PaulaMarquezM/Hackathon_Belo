import "server-only";
import { datosSeed as datosDemo } from "@belo/agentes/fixtures";
import type { DatosOperativos } from "@belo/agentes/calculos";
import { GET as consultarReglas } from "@/app/api/reglas/route";
import { reglasResponseSchema } from "@/lib/contrato/schemas";

/** El historial de la demo es fijo. Una lista confirmada vacía también es una decisión del usuario. */
export async function cargarDatosOperativos(): Promise<DatosOperativos> {
  // El historial del producto es simulado incluso en modo real. Saldos y mercado requieren el adapter de Slice 1.
  const base: DatosOperativos =
    process.env.BELO_MODE === "real"
      ? { ...datosDemo, saldos: [], tasas: [], precioUsdc: null, reglas: [] }
      : datosDemo;
  const conservarReglasDemo =
    process.env.BELO_MODE !== "real" && process.env.NEXT_PUBLIC_USE_MOCKS !== "false";
  const sinPermisos = { ...base, reglas: [] };
  try {
    const respuesta = await consultarReglas();
    if (respuesta.status === 501) return base;
    if (!respuesta.ok) return sinPermisos;
    const resultado = reglasResponseSchema.safeParse(await respuesta.json());
    if (!resultado.success) return sinPermisos;
    if (!resultado.data.reglas.length && conservarReglasDemo) return base;
    return { ...base, reglas: resultado.data.reglas };
  } catch {
    return sinPermisos;
  }
}
