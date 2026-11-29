import "server-only";

import { randomUUID } from "node:crypto";

import {
  BeloError,
  crearAdapterMock,
  modoBelo as modoBeloSlice1,
  obtenerAdapter,
  type BeloAdapter,
  type MockExtra,
} from "@belo/belo";

import { estadoControlDemo } from "@/app/api/aprobaciones/_state";
import type { CotizacionOperacion, Movimiento, Propuesta, TransactionApproveRequest } from "@/lib/contrato/types";

export const modoBelo = modoBeloSlice1;

export function cotizacionExpirada(cotizacion: CotizacionOperacion, ahora = new Date()) {
  if (cotizacion.estado === "expirada") return true;
  const vigente = cotizacion.estado === "pendiente" || cotizacion.estado === "confirmada";
  return vigente && new Date(cotizacion.expiraEn).getTime() <= ahora.getTime();
}

function baseUrl(request: Request) {
  return new URL(request.url).origin;
}

/**
 * Única entrada de Slice 4 a Belo. `obtenerAdapter` selecciona mock o MCP real
 * y recibe la request para poder leer la cookie httpOnly de OAuth en servidor.
 */
export function adapterBelo(request: Request): Promise<BeloAdapter> {
  return obtenerAdapter({ request, baseUrl: baseUrl(request) });
}

function recordarCotizacion(cotizacion: CotizacionOperacion) {
  estadoControlDemo().cotizaciones.set(cotizacion.id, cotizacion);
  return cotizacion;
}

function adapterMock(request: Request) {
  // El tipo público no expone responder/aprobarTransaccion porque en modo real
  // esas dos acciones suceden en la app de Belo. Nunca usamos estas funciones
  // para una cotización cuyo origen sea Belo real.
  return crearAdapterMock({ baseUrl: baseUrl(request) }) as BeloAdapter & MockExtra;
}

/** Crea una cotización con el adapter de Slice 1, nunca desde la UI. */
export async function cotizarPropuesta(request: Request, propuesta: Propuesta) {
  const adapter = await adapterBelo(request);
  const monedaDestino = propuesta.metadata?.monedaDestino;
  const esConversion = propuesta.tipo === "conversion" || propuesta.tipo === "inversion";
  const resultado = esConversion
    ? await adapter.cotizarConversion({
        propuestaId: propuesta.id,
        monto: propuesta.monto,
        monedaOrigen: propuesta.moneda,
        monedaDestino: monedaDestino ?? "USDC",
      })
    : await adapter.cotizarTransferencia({
        propuestaId: propuesta.id,
        destino: propuesta.destino,
        monto: propuesta.monto,
        moneda: propuesta.moneda,
      });
  return recordarCotizacion("cotizacion" in resultado ? resultado.cotizacion : resultado);
}

/** Lee el estado de Belo; el mapa local solo respalda fixtures históricos de la demo. */
export async function cargarCotizacion(request: Request, id: string) {
  try {
    const cotizacion = await (await adapterBelo(request)).estadoCotizacion(id);
    return recordarCotizacion(cotizacion);
  } catch (error) {
    const respaldo = estadoControlDemo().cotizaciones.get(id);
    if (respaldo && modoBelo() === "mock") return respaldo;
    throw error;
  }
}

/** Las propuestas anteriores a cotizacionId conservan su enlace en el registro del proceso. */
export async function recuperarCotizacion(request: Request, propuesta: Propuesta) {
  const origen = modoBelo() === "mock" ? "mock" : "belo";
  const id = propuesta.metadata?.cotizacionId ?? [...estadoControlDemo().cotizaciones.values()]
    .reverse()
    .find(cotizacion => cotizacion.propuestaId === propuesta.id && cotizacion.origen === origen)?.id;
  if (!id) return null;
  try {
    const cotizacion = await cargarCotizacion(request, id);
    if (cotizacion.propuestaId !== propuesta.id || cotizacion.origen !== origen) {
      throw new BeloError("COTIZACION_NO_ENCONTRADA", "Esta cotización no corresponde a la propuesta.", 409);
    }
    return cotizacion;
  } catch (error) {
    // El mock pierde sus tokens si se reinicia el proceso; la propuesta puede seguir en Supabase.
    if (origen === "mock" && id.startsWith("cot-") && error instanceof BeloError && error.status === 404) return null;
    throw error;
  }
}

export async function pedirAprobacionBelo(request: Request, cotizacionId: string) {
  return recordarCotizacion(await (await adapterBelo(request)).pedirAprobacion(cotizacionId));
}

export async function responderCotizacionMock(
  request: Request,
  cotizacionId: string,
  accion: "confirmar" | "rechazar",
) {
  const cotizacion = await adapterMock(request).responder(cotizacionId, accion);
  return recordarCotizacion(cotizacion);
}

export async function ejecutarCotizacionMock(
  request: Request,
  entrada: TransactionApproveRequest,
  reevaluar?: (cotizacion: CotizacionOperacion) => Promise<boolean> | boolean,
) {
  const resultado = await adapterMock(request).aprobarTransaccion(entrada, reevaluar);
  recordarCotizacion(resultado.cotizacion);
  return resultado;
}

// Compatibilidad de fixtures de Slice 4: no se usa por los endpoints nuevos.
export function crearCotizacionMock(propuesta: Propuesta, request: Request): CotizacionOperacion {
  const id = randomUUID();
  const creadaEn = new Date();
  const cotizacion: CotizacionOperacion = {
    id,
    propuestaId: propuesta.id,
    destino: propuesta.destino,
    monto: propuesta.monto,
    moneda: propuesta.moneda,
    comision: Number((propuesta.monto * 0.01).toFixed(2)),
    estado: "pendiente",
    approvalUrl: new URL(`/aprobar/${id}`, request.url).toString(),
    expiraEn: new Date(creadaEn.getTime() + 15 * 60 * 1000).toISOString(),
    creadaEn: creadaEn.toISOString(),
    origen: "mock",
    idExterno: null,
  };
  return recordarCotizacion(cotizacion);
}

export function cargarCotizacionMock(id: string) {
  return estadoControlDemo().cotizaciones.get(id) ?? null;
}

export function guardarCotizacionMock(cotizacion: CotizacionOperacion) {
  return recordarCotizacion(cotizacion);
}

export function registrarAprobadorMock(cotizacionId: string, aprobadaPor: string) {
  estadoControlDemo().aprobadores.set(cotizacionId, aprobadaPor);
}

export function aprobadorMock(cotizacionId: string) {
  return estadoControlDemo().aprobadores.get(cotizacionId) ?? null;
}

/** Movimiento local de evidencia para el recibo mock; el adapter ya movió su seed. */
export function crearMovimientoMock(propuesta: Propuesta): Movimiento {
  return {
    id: randomUUID(),
    fecha: new Date().toISOString(),
    tipo: propuesta.tipo === "conversion" ? "conversion" : propuesta.tipo === "inversion" ? "inversion" : propuesta.tipo === "transferencia" ? "transferencia" : "pago",
    destino: propuesta.destino,
    comercioNormalizado: propuesta.destino.toLocaleUpperCase("es"),
    monto: propuesta.monto,
    moneda: propuesta.moneda,
    direccion: "salida",
    categoria: "operación aprobada",
    propuestaId: propuesta.id,
  };
}

export function errorBelo(error: unknown) {
  if (error instanceof BeloError) return { mensaje: error.message, codigo: error.code, status: error.status };
  return null;
}
