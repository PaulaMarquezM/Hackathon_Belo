import "server-only";
import { headers } from "next/headers";

import { obtenerAdapter } from "@belo/belo";
import { datosSeed as datosDemo } from "@belo/agentes/fixtures";
import { detectarAlertas } from "@belo/motor";
import type { DatosOperativos } from "@belo/agentes/calculos";
import { GET as consultarReglas } from "@/app/api/reglas/route";
import { reglasResponseSchema } from "@/lib/contrato/schemas";

async function requestDeServidor() {
  const cabeceras = await headers();
  const host = cabeceras.get("x-forwarded-host") ?? cabeceras.get("host") ?? "localhost:3000";
  const protocolo = cabeceras.get("x-forwarded-proto") ?? "http";
  return new Request(`${protocolo}://${host}/operaciones`, {
    headers: { cookie: cabeceras.get("cookie") ?? "" },
  });
}

/** Saldos, movimientos y tasas siempre vienen del mismo BeloAdapter que cotiza. */
export async function cargarDatosOperativos(): Promise<DatosOperativos> {
  const base: DatosOperativos =
    process.env.BELO_MODE === "real"
      ? { ...datosDemo, saldos: [], tasas: [], precioUsdc: null, reglas: [] }
      : datosDemo;
  const conservarReglasDemo =
    process.env.BELO_MODE !== "real" && process.env.NEXT_PUBLIC_USE_MOCKS !== "false";
  let datos = base;
  try {
    const request = await requestDeServidor();
    const adapter = await obtenerAdapter({ request, baseUrl: new URL(request.url).origin });
    const hasta = new Date();
    const desde = new Date(hasta.getTime() - 120 * 24 * 60 * 60 * 1000);
    const [saldos, movimientos, tasas] = await Promise.all([
      adapter.saldos(),
      adapter.movimientos(desde.toISOString(), hasta.toISOString()),
      adapter.tasas(),
    ]);
    datos = {
      ...base,
      al: hasta.toISOString(),
      saldos,
      movimientos,
      tasas,
      alertas: detectarAlertas(movimientos, { ahora: hasta }),
    };
  } catch {
    // En modo real sin OAuth se muestra un resumen vacío, no datos de otra cuenta.
    if (process.env.BELO_MODE === "real") datos = { ...base, reglas: [] };
  }

  const sinPermisos = { ...datos, reglas: [] };
  try {
    const respuesta = await consultarReglas();
    if (respuesta.status === 501) return datos;
    if (!respuesta.ok) return sinPermisos;
    const resultado = reglasResponseSchema.safeParse(await respuesta.json());
    if (!resultado.success) return sinPermisos;
    if (!resultado.data.reglas.length && conservarReglasDemo) return datos;
    return { ...datos, reglas: resultado.data.reglas };
  } catch {
    return sinPermisos;
  }
}
