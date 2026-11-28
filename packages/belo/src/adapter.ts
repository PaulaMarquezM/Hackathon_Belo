import type {
  CotizacionOperacion,
  CotizarTransferenciaRequest,
  ExchangeFxRequest,
  ExchangeFxResponse,
  McpError,
  Movimiento,
  Saldo,
  TasaRendimiento,
} from "../../../apps/web/lib/contrato/types";

export type ModoBelo = "real" | "mock";

/**
 * Única puerta hacia Belo. Slices 2, 3 y 4 solo hablan con esta interfaz;
 * nadie más importa el SDK de MCP. Ver docs/MCP_BELO.md §3.
 */
export interface BeloAdapter {
  modo: ModoBelo;
  saldos(): Promise<Saldo[]>;
  movimientos(desde: string, hasta: string): Promise<Movimiento[]>;
  /** Tasas anuales de referencia: variables y con riesgo. Real: yield.rate de belo_get_balances. */
  tasas(): Promise<TasaRendimiento[]>;
  /** Cotiza sin mover plata. Real: belo_preview_swap. */
  cotizarConversion(req: ExchangeFxRequest): Promise<ExchangeFxResponse>;
  cotizarTransferencia(req: CotizarTransferenciaRequest): Promise<CotizacionOperacion>;
  /**
   * Pide la aprobación de la persona. Real: belo_confirm_swap → notificación en la app de Belo.
   * Llamar SOLO después de la reevaluación final del motor: una vez aprobada en Belo ya no se frena.
   * Mock: no hace nada (la confirmación se simula en /aprobar/[token]).
   */
  pedirAprobacion(cotizacionId: string): Promise<CotizacionOperacion>;
  /** Estado actual. Real: belo_get_transaction. */
  estadoCotizacion(cotizacionId: string): Promise<CotizacionOperacion>;
}

export class BeloError extends Error {
  constructor(
    public readonly code: McpError["code"],
    message: string,
    public readonly status = code === "BELO_RATE_LIMIT" ? 429 : code === "BELO_NO_CONECTADO" ? 401 : code === "BELO_SIN_PERMISO" ? 403 : 409,
  ) {
    super(message);
    this.name = "BeloError";
  }

  toJSON(): McpError {
    return { code: this.code, message: this.message };
  }
}

export const MINUTOS_VENCIMIENTO = 15;

export function modoBelo(): ModoBelo {
  return process.env.BELO_MODE === "real" ? "real" : "mock";
}

/** Tope de dinero real por operación (barrera de código, independiente de las reglas del usuario). */
export function montoMaximoReal(): number {
  const valor = Number(process.env.BELO_MONTO_MAX_REAL ?? "5");
  return Number.isFinite(valor) && valor > 0 ? valor : 5;
}
