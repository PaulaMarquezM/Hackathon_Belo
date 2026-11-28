import "server-only";

import { randomUUID } from "node:crypto";

import { estadoControlDemo } from "@/app/api/aprobaciones/_state";
import type { CotizacionOperacion, Movimiento, Propuesta } from "@/lib/contrato/types";

export function modoBelo() {
  return process.env.BELO_MODE === "real" ? "real" : "mock";
}

export function cotizacionExpirada(cotizacion: CotizacionOperacion, ahora = new Date()) {
  return new Date(cotizacion.expiraEn).getTime() <= ahora.getTime();
}

export function crearCotizacionMock(propuesta: Propuesta, request: Request): CotizacionOperacion {
  const id = randomUUID();
  const creadaEn = new Date();
  const expiraEn = new Date(creadaEn.getTime() + 15 * 60 * 1000);
  const cotizacion: CotizacionOperacion = {
    id,
    propuestaId: propuesta.id,
    destino: propuesta.destino,
    monto: propuesta.monto,
    moneda: propuesta.moneda,
    comision: Number((propuesta.monto * 0.01).toFixed(2)),
    estado: "pendiente",
    approvalUrl: new URL(`/aprobar/${id}`, request.url).toString(),
    expiraEn: expiraEn.toISOString(),
    creadaEn: creadaEn.toISOString(),
    origen: "mock",
    idExterno: null,
  };
  estadoControlDemo().cotizaciones.set(id, cotizacion);
  return cotizacion;
}

export function cargarCotizacionMock(id: string) {
  return estadoControlDemo().cotizaciones.get(id) ?? null;
}

export function guardarCotizacionMock(cotizacion: CotizacionOperacion) {
  estadoControlDemo().cotizaciones.set(cotizacion.id, cotizacion);
  return cotizacion;
}

export function registrarAprobadorMock(cotizacionId: string, aprobadaPor: string) {
  estadoControlDemo().aprobadores.set(cotizacionId, aprobadaPor);
}

export function aprobadorMock(cotizacionId: string) {
  return estadoControlDemo().aprobadores.get(cotizacionId) ?? null;
}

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
