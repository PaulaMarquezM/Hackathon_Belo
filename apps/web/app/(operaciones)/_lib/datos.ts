import "server-only";
import { headers } from "next/headers";

import { BeloError, obtenerAdapter } from "@belo/belo";
import { datosSeed as datosDemo } from "@belo/agentes/fixtures";
import { detectarAlertas } from "@belo/motor";
import type { DatosOperativos, ProblemaHistorial } from "@belo/agentes/calculos";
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

function problemaHistorial(error: unknown): ProblemaHistorial {
  if (error instanceof BeloError && error.status === 401) {
    return { estado: 401, codigo: "BELO_NO_CONECTADO", mensaje: "Conectá Belo para consultar tus movimientos." };
  }
  if (error instanceof BeloError && error.status === 403) {
    return { estado: 403, codigo: "BELO_SIN_PERMISO", mensaje: "Autorizá el acceso al historial de Belo para consultar tus movimientos." };
  }
  return { estado: 503, codigo: "HISTORIAL_NO_DISPONIBLE", mensaje: "No pudimos leer tus movimientos de Belo. Volvé a intentar." };
}

export async function cargarDatosOperativos(): Promise<DatosOperativos> {
  const real = process.env.BELO_MODE === "real";
  const hasta = new Date();
  const desde = new Date(hasta.getTime() - 120 * 24 * 60 * 60 * 1000).toISOString();
  const base: DatosOperativos = real
    ? { al: hasta.toISOString(), saldos: [], movimientos: [], tasas: [], reglas: [], alertas: [], presupuesto: null, precioUsdc: null }
    : datosDemo;
  let datos: DatosOperativos;
  try {
    const request = await requestDeServidor();
    const adapter = await obtenerAdapter({ request, baseUrl: new URL(request.url).origin });
    const [saldos, movimientos, tasas] = await Promise.allSettled([
      adapter.saldos(), adapter.movimientos(desde, hasta.toISOString()), adapter.tasas(),
    ]);
    const historial = movimientos.status === "fulfilled" ? movimientos.value : base.movimientos;
    datos = {
      ...base,
      al: hasta.toISOString(),
      historialDesde: desde,
      saldos: saldos.status === "fulfilled" ? saldos.value : base.saldos,
      saldosNoDisponibles: real && saldos.status === "rejected",
      tasas: tasas.status === "fulfilled" ? tasas.value : base.tasas,
      movimientos: historial,
      alertas: detectarAlertas(historial, { ahora: hasta }),
    };
    if (real && movimientos.status === "rejected") datos.problemaHistorial = problemaHistorial(movimientos.reason);
  } catch (error) {
    datos = real ? { ...base, problemaHistorial: problemaHistorial(error), saldosNoDisponibles: true } : base;
  }

  if (datos.problemaHistorial?.estado === 401) return datos;
  const sinPermisos = { ...datos, reglas: [] };
  try {
    const respuesta = await consultarReglas();
    if (respuesta.status === 501) return datos;
    if (!respuesta.ok) return sinPermisos;
    const resultado = reglasResponseSchema.safeParse(await respuesta.json());
    if (!resultado.success) return sinPermisos;
    if (!resultado.data.reglas.length && !real && process.env.NEXT_PUBLIC_USE_MOCKS !== "false") return datos;
    return { ...datos, reglas: resultado.data.reglas };
  } catch {
    return sinPermisos;
  }
}
