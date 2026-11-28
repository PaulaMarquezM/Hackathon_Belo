import { randomUUID } from "node:crypto";

import { normalizarComercio } from "@belo/motor";

import type {
  CotizacionOperacion,
  CotizarTransferenciaRequest,
  ExchangeFxRequest,
  ExchangeFxResponse,
  Movimiento,
  Propuesta,
  TransactionApproveRequest,
  TransactionApproveResponse,
} from "../../../../apps/web/lib/contrato/types";
import { BeloError, MINUTOS_VENCIMIENTO, type BeloAdapter } from "../adapter";
import { saldosDesde, seedMovimientos, seedTasas } from "./seed";

/** Precios fijos del mock (por unidad de la moneda de origen) y spread de Belo de ~1%. */
const TASAS_CAMBIO: Record<string, number> = {
  "USD>USDC": 1,
  "USDC>USD": 1,
  "USD>ARS": 1200,
  "ARS>USD": 1 / 1200,
  "USDC>ARS": 1200,
  "ARS>USDC": 1 / 1200,
};
const COMISION = 0.01;

interface EstadoMock {
  movimientos: Movimiento[];
  cotizaciones: Map<string, CotizacionOperacion>;
  /** Datos para ejecutar cada cotización (no viajan al cliente). */
  detalle: Map<string, { monedaDestino?: Movimiento["moneda"]; tasaCambio?: number; tipo: Propuesta["tipo"] }>;
  ejecutadas: Set<string>;
}

declare global {
  var __beloMock: EstadoMock | undefined;
}

/** Estado en memoria del proceso: sobrevive a recargas de Next en dev. */
export function estadoMock(): EstadoMock {
  globalThis.__beloMock ??= {
    movimientos: [...seedMovimientos],
    cotizaciones: new Map(),
    detalle: new Map(),
    ejecutadas: new Set(),
  };
  return globalThis.__beloMock;
}

export function reiniciarMock() {
  globalThis.__beloMock = undefined;
}

export interface OpcionesMock {
  /** Reloj inyectable para pruebas. */
  ahora?: () => Date;
  /** Base para approvalUrl (por ejemplo http://localhost:3000). */
  baseUrl?: string;
}

export function crearAdapterMock(opciones: OpcionesMock = {}): BeloAdapter & MockExtra {
  const ahora = opciones.ahora ?? (() => new Date());
  const base = opciones.baseUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  function vigente(cotizacion: CotizacionOperacion): CotizacionOperacion {
    if (cotizacion.estado === "pendiente" || cotizacion.estado === "confirmada") {
      if (new Date(cotizacion.expiraEn).getTime() <= ahora().getTime()) {
        const expirada = { ...cotizacion, estado: "expirada" as const };
        estadoMock().cotizaciones.set(cotizacion.id, expirada);
        return expirada;
      }
    }
    return cotizacion;
  }

  function buscar(id: string) {
    const cotizacion = estadoMock().cotizaciones.get(id);
    if (!cotizacion) throw new BeloError("COTIZACION_NO_ENCONTRADA", "No encontré esa cotización.", 404);
    return vigente(cotizacion);
  }

  function nuevaCotizacion(datos: Pick<CotizacionOperacion, "propuestaId" | "destino" | "monto" | "moneda">): CotizacionOperacion {
    const id = `cot-${randomUUID()}`;
    const creada = ahora();
    const cotizacion: CotizacionOperacion = {
      id,
      ...datos,
      comision: Math.round(datos.monto * COMISION * 100) / 100,
      estado: "pendiente",
      approvalUrl: new URL(`/aprobar/${id}`, base).toString(),
      expiraEn: new Date(creada.getTime() + MINUTOS_VENCIMIENTO * 60_000).toISOString(),
      creadaEn: creada.toISOString(),
      origen: "mock",
      idExterno: null,
    };
    estadoMock().cotizaciones.set(id, cotizacion);
    return cotizacion;
  }

  return {
    modo: "mock",

    async saldos() {
      return saldosDesde(estadoMock().movimientos);
    },

    async movimientos(desde, hasta) {
      return estadoMock().movimientos.filter((m) => m.fecha >= desde && m.fecha <= hasta);
    },

    async tasas() {
      return [...seedTasas];
    },

    async cotizarConversion(req: ExchangeFxRequest): Promise<ExchangeFxResponse> {
      const tasaCambio = TASAS_CAMBIO[`${req.monedaOrigen}>${req.monedaDestino}`];
      if (!tasaCambio) throw new BeloError("COTIZACION_NO_ENCONTRADA", `No hay par ${req.monedaOrigen}/${req.monedaDestino} en el mock.`, 400);
      const cotizacion = nuevaCotizacion({
        propuestaId: req.propuestaId,
        destino: `Conversión a ${req.monedaDestino}`,
        monto: req.monto,
        moneda: req.monedaOrigen,
      });
      estadoMock().detalle.set(cotizacion.id, { monedaDestino: req.monedaDestino, tasaCambio, tipo: "conversion" });
      return { cotizacion, tasaCambio };
    },

    async cotizarTransferencia(req: CotizarTransferenciaRequest) {
      const cotizacion = nuevaCotizacion(req);
      estadoMock().detalle.set(cotizacion.id, { tipo: "transferencia" });
      return cotizacion;
    },

    async pedirAprobacion(cotizacionId) {
      return buscar(cotizacionId);
    },

    async estadoCotizacion(cotizacionId) {
      return buscar(cotizacionId);
    },

    async responder(cotizacionId, accion) {
      const cotizacion = buscar(cotizacionId);
      if (cotizacion.estado === "expirada") throw new BeloError("COTIZACION_EXPIRADA", "La cotización venció. Pedí una nueva.");
      if (cotizacion.estado === "ejecutada") throw new BeloError("COTIZACION_YA_EJECUTADA", "Esta operación ya se ejecutó.");
      if (cotizacion.estado !== "pendiente") throw new BeloError("COTIZACION_NO_CONFIRMADA", `La cotización está ${cotizacion.estado}.`);
      const actualizada = { ...cotizacion, estado: accion === "confirmar" ? ("confirmada" as const) : ("rechazada" as const) };
      estadoMock().cotizaciones.set(cotizacionId, actualizada);
      return actualizada;
    },

    async aprobarTransaccion(req, reevaluar) {
      const cotizacion = buscar(req.cotizacionId);
      if (estadoMock().ejecutadas.has(cotizacion.id) || cotizacion.estado === "ejecutada") {
        throw new BeloError("COTIZACION_YA_EJECUTADA", "Esta operación ya se ejecutó: no se cobra dos veces.");
      }
      if (cotizacion.estado === "expirada") throw new BeloError("COTIZACION_EXPIRADA", "La cotización venció. Pedí una nueva.");
      if (cotizacion.estado !== "confirmada") throw new BeloError("COTIZACION_NO_CONFIRMADA", "Falta que la persona confirme la operación.");
      // Reevaluación final, justo antes de mover dinero.
      if (reevaluar && !(await reevaluar(cotizacion))) {
        throw new BeloError("REGLA_REEVALUADA_BLOQUEA", "Al volver a revisar tus reglas, esta operación quedó bloqueada.");
      }

      const detalle = estadoMock().detalle.get(cotizacion.id) ?? { tipo: "transferencia" as const };
      const fecha = ahora().toISOString();
      const salida: Movimiento = {
        id: `mov-${randomUUID()}`,
        fecha,
        tipo: detalle.tipo === "conversion" ? "conversion" : "transferencia",
        destino: cotizacion.destino,
        comercioNormalizado: normalizarComercio(cotizacion.destino),
        monto: cotizacion.monto,
        moneda: cotizacion.moneda,
        direccion: "salida",
        categoria: detalle.tipo === "conversion" ? "ahorro" : "transferencias",
        propuestaId: cotizacion.propuestaId,
      };
      const nuevos: Movimiento[] = [salida];
      if (detalle.monedaDestino && detalle.tasaCambio) {
        nuevos.push({
          ...salida,
          id: `mov-${randomUUID()}`,
          monto: Math.round((cotizacion.monto - cotizacion.comision) * detalle.tasaCambio * 100) / 100,
          moneda: detalle.monedaDestino,
          direccion: "entrada",
        });
      }
      const ejecutada = { ...cotizacion, estado: "ejecutada" as const };
      const estado = estadoMock();
      estado.movimientos.push(...nuevos);
      estado.cotizaciones.set(cotizacion.id, ejecutada);
      estado.ejecutadas.add(cotizacion.id);
      return { movimiento: salida, cotizacion: ejecutada };
    },
  };
}

/** Operaciones que solo existen en el mock (en real las hace Belo cuando la persona aprueba). */
export interface MockExtra {
  /** Simula la respuesta de la persona en /aprobar/[token]. */
  responder(cotizacionId: string, accion: "confirmar" | "rechazar"): Promise<CotizacionOperacion>;
  /**
   * transaction.approve: ejecuta solo una cotización confirmada, no vencida y no usada.
   * `reevaluar` devuelve false si el motor ahora bloquea (→ REGLA_REEVALUADA_BLOQUEA).
   */
  aprobarTransaccion(
    req: TransactionApproveRequest,
    reevaluar?: (cotizacion: CotizacionOperacion) => Promise<boolean> | boolean,
  ): Promise<TransactionApproveResponse>;
}
