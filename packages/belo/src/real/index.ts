import type {
  CotizacionOperacion,
  CotizarTransferenciaRequest,
  ExchangeFxRequest,
  ExchangeFxResponse,
  Moneda,
} from "../../../../apps/web/lib/contrato/types";
import { BeloError, montoMaximoReal, type BeloAdapter } from "../adapter";
import type { OpcionesAdapter } from "../index";
import { llamadorDeSesion, type LlamadorMcp } from "./cliente";
import { sesionDesdeRequest } from "./sesion";
import {
  cotizacionDesdePreview,
  estadoDesdeBelo,
  linkDeAprobacion,
  monedaHaciaBelo,
  montoDecimal,
  movimientosDesdeTransacciones,
  parDeConversion,
  saldosDesdeBalances,
  tasasDesdeBalances,
  tipoDireccion,
  transaccionDesdeRespuesta,
  transactionIdDe,
} from "./traducir";

/** Pesos por dólar para aplicar el tope real a montos en ARS (aproximado, solo para la barrera). */
const ARS_POR_USD = Number(process.env.BELO_ARS_POR_USD ?? "1500");

export function verificarTopeReal(monto: number, moneda: Moneda) {
  const tope = montoMaximoReal();
  const enDolares = moneda === "ARS" ? monto / (Number.isFinite(ARS_POR_USD) && ARS_POR_USD > 0 ? ARS_POR_USD : 1500) : monto;
  if (enDolares > tope + 1e-9) {
    throw new BeloError(
      "MONTO_SUPERA_TOPE_REAL",
      `Con dinero real solo opero hasta USD ${tope} por operación en la demo (pediste ${moneda} ${monto}).`,
    );
  }
}

interface RegistroCotizacion {
  cotizacion: CotizacionOperacion;
  tipo: "swap" | "transfer";
  clave?: string;
  tasaCambio?: number;
}

declare global {
  var __beloCotizacionesReales: Map<string, RegistroCotizacion> | undefined;
}

function registro() {
  globalThis.__beloCotizacionesReales ??= new Map();
  return globalThis.__beloCotizacionesReales;
}

export interface OpcionesReal extends OpcionesAdapter {
  /** Para tests: reemplaza la conexión MCP real. */
  llamador?: LlamadorMcp;
}

/** Adapter contra el MCP real de Belo. Mismos tipos de contrato que el mock. */
export async function crearAdapterReal(opciones: OpcionesReal = {}): Promise<BeloAdapter> {
  const ahora = opciones.ahora ?? (() => new Date());
  const base = opciones.baseUrl ?? (opciones.request ? new URL(opciones.request.url).origin : process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000");
  const mcp = opciones.llamador ?? (() => {
    const sesion = sesionDesdeRequest(opciones.request);
    if (!sesion) throw new BeloError("BELO_NO_CONECTADO", "Conectá tu cuenta de Belo para usar el modo real.");
    return llamadorDeSesion(sesion);
  })();

  async function transaccion(transactionId: string) {
    return transaccionDesdeRespuesta(await mcp.llamar("belo_get_transaction", { transactionId }));
  }

  return {
    modo: "real",

    async saldos() {
      return saldosDesdeBalances(await mcp.llamar("belo_get_balances"));
    },

    async tasas() {
      return tasasDesdeBalances(await mcp.llamar("belo_get_balances"), ahora());
    },

    async movimientos(desde, hasta) {
      const todos = [];
      for (let page = 1; page <= 5; page++) {
        const raw = await mcp.llamar("belo_list_transactions", { from: desde, to: hasta, page, limit: 100 });
        const lote = movimientosDesdeTransacciones(raw);
        todos.push(...lote);
        const siguiente = raw && typeof raw === "object" ? (raw as { pagination?: { nextPage?: unknown } }).pagination?.nextPage : null;
        if (!siguiente) break;
      }
      return todos;
    },

    async cotizarConversion(req: ExchangeFxRequest): Promise<ExchangeFxResponse> {
      verificarTopeReal(req.monto, req.monedaOrigen);
      const par = parDeConversion(req.monedaOrigen, req.monedaDestino);
      const clave = `${req.propuestaId}|${par.pairCode}|${par.type}|${montoDecimal(req.monto)}|${par.quoteCurrency}`;
      // Se reutiliza el precio hasta su vencimiento para no abusar de belo_preview_swap.
      for (const previo of registro().values()) {
        if (previo.clave === clave && previo.cotizacion.estado === "pendiente" && new Date(previo.cotizacion.expiraEn) > ahora()) {
          return { cotizacion: previo.cotizacion, tasaCambio: previo.tasaCambio ?? 1 };
        }
      }
      const raw = await mcp.llamar("belo_preview_swap", {
        pairCode: par.pairCode,
        type: par.type,
        quoteAmount: montoDecimal(req.monto),
        quoteCurrency: par.quoteCurrency,
      });
      const { cotizacion, tasaCambio } = cotizacionDesdePreview(
        raw,
        { propuestaId: req.propuestaId, destino: `Conversión a ${req.monedaDestino}`, monto: req.monto, moneda: req.monedaOrigen },
        base,
        ahora(),
      );
      registro().set(cotizacion.id, { cotizacion, tipo: "swap", clave, tasaCambio });
      return { cotizacion, tasaCambio };
    },

    async cotizarTransferencia(req: CotizarTransferenciaRequest) {
      verificarTopeReal(req.monto, req.moneda);
      const raw = await mcp.llamar("belo_preview_transfer", {
        address: req.destino,
        addressType: tipoDireccion(req.destino),
        currency: monedaHaciaBelo(req.moneda),
        quoteAmount: montoDecimal(req.monto),
      });
      const { cotizacion } = cotizacionDesdePreview(raw, req, base, ahora());
      registro().set(cotizacion.id, { cotizacion, tipo: "transfer" });
      return cotizacion;
    },

    async pedirAprobacion(cotizacionId) {
      const guardada = registro().get(cotizacionId);
      if (!guardada) throw new BeloError("COTIZACION_NO_ENCONTRADA", "No encontré esa cotización de Belo.", 404);
      if (new Date(guardada.cotizacion.expiraEn) <= ahora()) {
        const expirada = { ...guardada.cotizacion, estado: "expirada" as const };
        registro().set(cotizacionId, { ...guardada, cotizacion: expirada });
        throw new BeloError("COTIZACION_EXPIRADA", "La cotización de Belo venció. Pedí una nueva.");
      }
      verificarTopeReal(guardada.cotizacion.monto, guardada.cotizacion.moneda);
      const herramienta = guardada.tipo === "swap" ? "belo_confirm_swap" : "belo_confirm_transfer";
      const raw = await mcp.llamar(herramienta, { transactionId: transactionIdDe(cotizacionId), waitForApproval: false });
      const link = linkDeAprobacion(raw);
      const actualizada: CotizacionOperacion = {
        ...guardada.cotizacion,
        ...(link ? { approvalUrl: link } : {}),
        // Belo da 15 minutos para aprobar desde que se pide la aprobación.
        expiraEn: new Date(ahora().getTime() + 15 * 60_000).toISOString(),
      };
      registro().set(cotizacionId, { ...guardada, cotizacion: actualizada });
      return actualizada;
    },

    async estadoCotizacion(cotizacionId) {
      const tx = await transaccion(transactionIdDe(cotizacionId));
      const guardada = registro().get(cotizacionId);
      const estado = estadoDesdeBelo(tx);
      const previa: CotizacionOperacion = guardada?.cotizacion ?? {
        id: cotizacionId,
        propuestaId: "desconocida",
        destino: tx.type ?? "Operación en Belo",
        monto: Math.abs(tx.amount ?? 0) || 0.01,
        moneda: "USD",
        comision: tx.fee ?? 0,
        estado,
        approvalUrl: tx.approvalUrl ?? new URL(`/aprobar/${cotizacionId}`, base).toString(),
        expiraEn: tx.approvalExpiresAt ?? tx.expiresAt ?? ahora().toISOString(),
        creadaEn: tx.createdAt ?? ahora().toISOString(),
        origen: "belo",
        idExterno: tx.id,
      };
      const actualizada = {
        ...previa,
        estado,
        ...(tx.approvalExpiresAt ? { expiraEn: new Date(tx.approvalExpiresAt).toISOString() } : {}),
      };
      if (guardada) registro().set(cotizacionId, { ...guardada, cotizacion: actualizada });
      return actualizada;
    },
  };
}
