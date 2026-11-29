/**
 * Traducción pura entre las herramientas reales de Belo y los tipos del contrato.
 * Sin red: se prueba con fixtures inventados. Formas relevadas en docs/MCP_BELO.md §7.
 */
import { normalizarComercio } from "@belo/motor";
import { z } from "zod";

import type {
  CotizacionOperacion,
  EstadoCotizacion,
  Moneda,
  Movimiento,
  Saldo,
  TasaRendimiento,
} from "../../../../apps/web/lib/contrato/types";

// ── Monedas ───────────────────────────────────────────────────────────────────
// El contrato solo conoce USD | ARS | USDC. En Belo no existe "USD": los dólares son USDT.

const DESDE_BELO: Record<string, Moneda> = { USDT: "USD", USDC: "USDC", ARGT: "ARS", ARS: "ARS" };
const HACIA_BELO: Record<Moneda, string> = { USD: "USDT", USDC: "USDC", ARS: "ARGt" };

export function monedaDesdeBelo(codigo: string | undefined | null): Moneda | null {
  return codigo ? DESDE_BELO[codigo.toUpperCase()] ?? null : null;
}

export function monedaHaciaBelo(moneda: Moneda): string {
  return HACIA_BELO[moneda];
}

/** Montos de Belo: strings decimales ("1500.00"). Nunca se aceptan formatos raros. */
export const decimalSchema = z.union([
  z.string().trim().regex(/^-?\d+(\.\d+)?$/, "monto decimal inválido").transform(Number),
  z.number().finite(),
]);

export function decimal(valor: unknown): number {
  return decimalSchema.parse(valor);
}

/** "2.32%" | "2.32" | 0.0232 → porcentaje anual (2.32). */
export function tasaAnual(valor: unknown): number | null {
  if (valor === undefined || valor === null || valor === "") return null;
  if (typeof valor === "number") return valor < 1 ? Math.round(valor * 10000) / 100 : valor;
  const limpio = String(valor).replace("%", "").replace(",", ".").trim();
  const numero = Number(limpio);
  return Number.isFinite(numero) ? numero : null;
}

const redondear = (n: number) => Math.round(n * 100) / 100;

// ── Saldos y tasas: belo_get_balances ─────────────────────────────────────────

const balanceSchema = z
  .object({
    currencyCode: z.string(),
    available: decimalSchema,
    type: z.string().optional(),
    yield: z.object({ rate: z.union([z.string(), z.number()]).optional() }).passthrough().nullish(),
  })
  .passthrough();

export const balancesSchema = z.union([
  z.array(balanceSchema),
  z.object({ data: z.array(balanceSchema) }).transform((o) => o.data),
  z.object({ balances: z.array(balanceSchema) }).passthrough().transform((o) => o.balances),
]);

export function saldosDesdeBalances(raw: unknown): Saldo[] {
  const balances = balancesSchema.parse(raw);
  const totales = new Map<Moneda, number>();
  for (const balance of balances) {
    const moneda = monedaDesdeBelo(balance.currencyCode);
    if (!moneda) continue; // BTC, ETH, BRAt… no están en el contrato
    totales.set(moneda, (totales.get(moneda) ?? 0) + balance.available);
  }
  return [...totales].map(([moneda, disponible]) => ({ moneda, disponible: redondear(disponible) }));
}

const RIESGO: Record<Moneda, TasaRendimiento["riesgo"]> = { USD: "bajo", USDC: "bajo", ARS: "medio" };

export function tasasDesdeBalances(raw: unknown, ahora = new Date()): TasaRendimiento[] {
  const tasas: TasaRendimiento[] = [];
  for (const balance of balancesSchema.parse(raw)) {
    const moneda = monedaDesdeBelo(balance.currencyCode);
    const tasa = tasaAnual(balance.yield?.rate);
    if (!moneda || tasa === null || tasas.some((t) => t.moneda === moneda)) continue;
    tasas.push({ moneda, tasaAnualReferencia: tasa, variable: true, riesgo: RIESGO[moneda], actualizadoEn: ahora.toISOString() });
  }
  return tasas;
}

// ── Movimientos: belo_list_transactions ───────────────────────────────────────

const transaccionSchema = z
  .object({
    id: z.string(),
    type: z.string().optional(),
    status: z.string().optional(),
    createdAt: z.string().optional(),
    date: z.string().optional(),
    amount: decimalSchema.optional(),
    currency: z.string().optional(),
    currencyCode: z.string().optional(),
    direction: z.string().optional(),
    metadata: z.record(z.unknown()).nullish(),
    receipt: z.record(z.unknown()).nullish(),
    approval: z.object({ status: z.string().optional(), url: z.string().optional() }).passthrough().nullish(),
    approvalUrl: z.string().optional(),
    approvalExpiresAt: z.string().optional(),
    expiresAt: z.string().optional(),
    fee: decimalSchema.optional(),
  })
  .passthrough();

export type TransaccionBelo = z.infer<typeof transaccionSchema>;

export const listaTransaccionesSchema = z.union([
  z.array(transaccionSchema),
  z.object({ transactions: z.array(transaccionSchema) }).passthrough().transform((o) => o.transactions),
  z.object({ items: z.array(transaccionSchema) }).passthrough().transform((o) => o.items),
  z.object({ data: z.array(transaccionSchema) }).passthrough().transform((o) => o.data),
]);

export function transaccionDesdeRespuesta(raw: unknown): TransaccionBelo {
  const objeto = raw && typeof raw === "object" && "transaction" in raw ? (raw as { transaction: unknown }).transaction : raw;
  return transaccionSchema.parse(objeto);
}

const TIPO_MOVIMIENTO: Record<string, Movimiento["tipo"]> = {
  deposit: "ingreso",
  withdrawal: "transferencia",
  transfer: "transferencia",
  swap: "conversion",
  pix_payout: "pago",
};

function textoDe(registro: Record<string, unknown> | null | undefined, ...claves: string[]): string | undefined {
  for (const clave of claves) {
    const valor = registro?.[clave];
    if (typeof valor === "string" && valor.trim()) return valor.trim();
    if (valor && typeof valor === "object" && "name" in valor && typeof (valor as { name: unknown }).name === "string") {
      return (valor as { name: string }).name;
    }
  }
  return undefined;
}

/** Movimientos reales → contrato. Lo que no se puede traducir con certeza se descarta, no se inventa. */
export function movimientosDesdeTransacciones(raw: unknown): Movimiento[] {
  const movimientos: Movimiento[] = [];
  for (const tx of listaTransaccionesSchema.parse(raw)) {
    const moneda = monedaDesdeBelo(tx.currency ?? tx.currencyCode);
    const fecha = tx.createdAt ?? tx.date;
    if (!moneda || !fecha || tx.amount === undefined || Number.isNaN(Date.parse(fecha))) continue;
    if (tx.status && !["success", "completed"].includes(tx.status)) continue;
    const tipo = TIPO_MOVIMIENTO[tx.type ?? ""] ?? "pago";
    const entrada = tx.direction
      ? /^(in|incoming|credit|entrada)$/i.test(tx.direction)
      : tx.amount < 0
        ? false
        : tipo === "ingreso";
    const destino = (textoDe(tx.receipt, "counterparty", "recipient", "sender") ?? textoDe(tx.metadata, "counterparty", "description") ?? tx.type ?? "Belo").slice(0, 160);
    movimientos.push({
      id: `belo-${tx.id}`.slice(0, 128),
      fecha: new Date(fecha).toISOString(),
      tipo,
      destino,
      comercioNormalizado: normalizarComercio(destino) || "BELO",
      monto: Math.abs(tx.amount),
      moneda,
      direccion: entrada ? "entrada" : "salida",
      categoria: tx.type ?? "belo",
    });
  }
  return movimientos.filter((m) => m.monto > 0);
}

// ── Estados ───────────────────────────────────────────────────────────────────

/** awaiting_approval/pending → pendiente · approved → confirmada · success → ejecutada · failed/rejected → rechazada · expired → expirada */
export function estadoDesdeBelo(tx: Pick<TransaccionBelo, "status" | "approval">): EstadoCotizacion {
  const aprobacion = tx.approval?.status?.toLowerCase();
  const estado = tx.status?.toLowerCase();
  if (estado === "success" || estado === "completed") return "ejecutada";
  if (aprobacion === "expired" || estado === "expired") return "expirada";
  if (aprobacion === "rejected" || estado === "rejected") return "rechazada";
  if (estado === "failed") return aprobacion === "expired" ? "expirada" : "rechazada";
  if (aprobacion === "approved") return "confirmada";
  return "pendiente";
}

// ── Conversiones: belo_preview_swap ───────────────────────────────────────────

export interface ParConversion {
  pairCode: string;
  type: "BUY" | "SELL";
  quoteCurrency: string;
}

/**
 * Par BASE/QUOTE de Belo para ir de `origen` a `destino`.
 * Supuesto (a confirmar con un preview real): el monto que pasamos está en la moneda de ORIGEN
 * (quoteCurrency = origen); BUY compra la base, SELL la vende.
 *  USD→USDC: USDC/USDT BUY · USDC→USD: USDC/USDT SELL
 *  USD→ARS: USDT/ARGt SELL · ARS→USD: USDT/ARGt BUY
 *  USDC→ARS: USDC/ARGt SELL · ARS→USDC: USDC/ARGt BUY
 */
export function parDeConversion(origen: Moneda, destino: Moneda): ParConversion {
  const pares: Record<string, ParConversion> = {
    "USD>USDC": { pairCode: "USDC/USDT", type: "BUY", quoteCurrency: "USDT" },
    "USDC>USD": { pairCode: "USDC/USDT", type: "SELL", quoteCurrency: "USDC" },
    "USD>ARS": { pairCode: "USDT/ARGt", type: "SELL", quoteCurrency: "USDT" },
    "ARS>USD": { pairCode: "USDT/ARGt", type: "BUY", quoteCurrency: "ARGt" },
    "USDC>ARS": { pairCode: "USDC/ARGt", type: "SELL", quoteCurrency: "USDC" },
    "ARS>USDC": { pairCode: "USDC/ARGt", type: "BUY", quoteCurrency: "ARGt" },
  };
  const par = pares[`${origen}>${destino}`];
  if (!par) throw new Error(`No hay par de conversión ${origen} → ${destino}.`);
  return par;
}

/** quoteAmount siempre como string decimal con 2 decimales: nunca un float suelto. */
export function montoDecimal(monto: number): string {
  return (Math.round(monto * 100) / 100).toFixed(2);
}

const previewSchema = z
  .object({
    id: z.string(),
    price: decimalSchema.optional(),
    exchangeRate: decimalSchema.optional(),
    fee: decimalSchema.optional(),
    expiresAt: z.string().optional(),
    status: z.string().optional(),
  })
  .passthrough();

export function previewDesdeRespuesta(raw: unknown) {
  const objeto = raw && typeof raw === "object" && "transaction" in raw ? (raw as { transaction: unknown }).transaction : raw;
  return previewSchema.parse(objeto);
}

export const PREFIJO_COTIZACION = "belo-";

export function idCotizacion(transactionId: string) {
  return `${PREFIJO_COTIZACION}${transactionId}`;
}

export function transactionIdDe(cotizacionId: string) {
  return cotizacionId.startsWith(PREFIJO_COTIZACION) ? cotizacionId.slice(PREFIJO_COTIZACION.length) : cotizacionId;
}

export function cotizacionDesdePreview(
  raw: unknown,
  datos: { propuestaId: string; destino: string; monto: number; moneda: Moneda },
  base: string,
  ahora = new Date(),
): { cotizacion: CotizacionOperacion; tasaCambio: number } {
  const preview = previewDesdeRespuesta(raw);
  const id = idCotizacion(preview.id);
  const expira = preview.expiresAt && !Number.isNaN(Date.parse(preview.expiresAt))
    ? new Date(preview.expiresAt)
    : new Date(ahora.getTime() + 15 * 60_000);
  return {
    cotizacion: {
      id,
      propuestaId: datos.propuestaId,
      destino: datos.destino.slice(0, 160),
      monto: datos.monto,
      moneda: datos.moneda,
      comision: redondear(preview.fee ?? 0),
      estado: "pendiente",
      approvalUrl: new URL(`/aprobar/${id}`, base).toString(),
      expiraEn: expira.toISOString(),
      creadaEn: ahora.toISOString(),
      origen: "belo",
      idExterno: preview.id,
    },
    tasaCambio: preview.exchangeRate ?? preview.price ?? 1,
  };
}

/** Link de aprobación de Belo si la respuesta del confirm lo trae (si no, la persona aprueba en la app). */
export function linkDeAprobacion(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const candidatos = [raw, (raw as { transaction?: unknown }).transaction, (raw as { approval?: unknown }).approval].filter(
    (x): x is Record<string, unknown> => !!x && typeof x === "object",
  );
  for (const objeto of candidatos) {
    for (const clave of ["approvalUrl", "approval_url", "url", "link"]) {
      const valor = objeto[clave];
      if (typeof valor === "string" && /^https:\/\//.test(valor)) return valor;
    }
    const aprobacion = objeto.approval;
    if (aprobacion && typeof aprobacion === "object") {
      const url = (aprobacion as Record<string, unknown>).url;
      if (typeof url === "string" && /^https:\/\//.test(url)) return url;
    }
  }
  return null;
}

/** Tipo de dirección para belo_preview_transfer a partir del destino visible. */
export function tipoDireccion(destino: string): string {
  const limpio = destino.trim();
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(limpio)) return "EMAIL";
  if (/^\d{22}$/.test(limpio)) return limpio.startsWith("000") ? "CVU" : "CBU";
  if (/^[a-z0-9]+(\.[a-z0-9]+){1,}$/i.test(limpio)) return "ALIAS";
  return "BELOTAG";
}
