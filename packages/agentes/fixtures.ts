import type { AlertaSeguridad, Moneda, Movimiento, Regla } from "../../apps/web/lib/contrato/types";
import { calcularResumen, propuestaDeIngreso, responderPregunta, type DatosOperativos } from "./calculos";

// Foto de la demo mientras Slice 1 publica su historial, detecciones y precios de lectura.
const corte = "2026-11-28T16:00:00.000Z";
function pago(
  id: string,
  fecha: string,
  destino: string,
  monto: number,
  esSuscripcion = false,
  moneda: Moneda = "USD",
): Movimiento {
  return {
    id,
    fecha: fecha + ":00.000Z",
    destino,
    monto,
    moneda,
    tipo: "pago",
    direccion: "salida",
    comercioNormalizado: destino.toLowerCase(),
    categoria: esSuscripcion ? "Suscripciones" : "Compras",
    esSuscripcion,
  };
}

export const ingresoDemo: Movimiento = {
  id: "mov-demo-usdc-001",
  fecha: "2026-11-28T15:00:00.000Z",
  tipo: "ingreso",
  direccion: "entrada",
  destino: "Proyecto de diseño",
  comercioNormalizado: "proyecto de diseno",
  categoria: "Trabajo",
  monto: 800,
  moneda: "USD",
};

const reglaBase = {
  activa: true,
  creadaEn: "2026-10-01T00:00:00.000Z",
  origenDilemaId: "dilema-colchon-inversion",
};
const reglas: Regla[] = [
  {
    ...reglaBase,
    id: "demo-tope",
    origenDilemaId: "dilema-tope-suscripciones",
    tipo: "tope_suscripciones_mes",
    parametros: { moneda: "USD", monto: 100 },
  },
  { ...reglaBase, id: "demo-colchon", tipo: "saldo_minimo", parametros: { moneda: "USD", monto: 200 } },
  {
    ...reglaBase,
    id: "demo-usdc",
    tipo: "inversion_autorizada",
    parametros: { productos: ["USDC"], topeVolatiles: 0 },
  },
];

export const mockAlertaDuplicado: AlertaSeguridad = {
  tipo: "duplicado",
  movimientoId: "mov-cafe-2",
  explicacion: "Café Sur registró dos cobros de USD 24 con cinco minutos de diferencia.",
};

export const datosDemo: DatosOperativos = {
  al: corte,
  reglas,
  saldos: [
    { moneda: "USD", disponible: 800 },
    { moneda: "ARS", disponible: 48200 },
    { moneda: "USDC", disponible: 65 },
  ],
  movimientos: [
    pago("mov-netflix-oct", "2026-10-25T12:00", "Netflix", 10, true),
    pago("mov-saas", "2026-11-04T12:00", "Estudio Pro", 90, true),
    pago("mov-spotify", "2026-11-07T12:00", "Spotify", 10, true),
    pago("mov-netflix-nov", "2026-11-25T12:00", "Netflix", 12, true),
    pago("mov-cafe-1", "2026-11-26T14:00", "Café Sur", 24),
    pago("mov-cafe-2", "2026-11-26T14:05", "Café Sur", 24),
    pago("mov-libreria", "2026-11-27T11:00", "Librería Sur", 38),
    pago("mov-transporte", "2026-11-27T16:00", "Transporte", 1200, false, "ARS"),
    ingresoDemo,
  ],
  alertas: [
    mockAlertaDuplicado,
    {
      tipo: "comercio_nuevo",
      movimientoId: "mov-libreria",
      explicacion: "Librería Sur aparece por primera vez en tu historial.",
    },
  ],
  tasas: [{ moneda: "USDC", tasaAnualReferencia: 3, variable: true, riesgo: "bajo", actualizadoEn: corte }],
  presupuesto: { porcentajeImpuestos: 20, gastosFijosUsd: 260 },
  precioUsdc: { referenciaUsd: 1, compraUsd: 1.01 },
};

export const mockResumen = calcularResumen(datosDemo);
export const mockPropuestaIngreso = propuestaDeIngreso(ingresoDemo, datosDemo)!;
export const mockRespuestaChat = responderPregunta("gasto_semanal", datosDemo);

// ── Datos de la app: el seed de Slice 1 ────────────────────────────────────────
// La foto de arriba queda solo para las pruebas unitarias de este paquete. La app,
// el resumen, el chat y la propuesta de ingreso usan el mismo historial que el motor
// y el simulador, así todas las pantallas cuentan la misma historia.
import { detectarAlertas } from "@belo/motor";
import { SEED_IDS, seedMovimientos, seedReglas, seedSaldos, seedTasas } from "../belo/src/mock/seed";

const corteSeed = "2026-11-28T16:00:00.000Z";
const movimientosSeed = [...seedMovimientos];

export const ingresoSeed: Movimiento = movimientosSeed.find((m) => m.id === SEED_IDS.ingreso800)!;

export const datosSeed: DatosOperativos = {
  al: corteSeed,
  reglas: [...seedReglas],
  saldos: [...seedSaldos],
  movimientos: movimientosSeed,
  alertas: detectarAlertas(movimientosSeed, { ahora: new Date(corteSeed) }),
  tasas: [...seedTasas],
  // 20% de impuestos y USD 460 de gastos fijos que cubre este ingreso → excedente de USD 180.
  presupuesto: { porcentajeImpuestos: 20, gastosFijosUsd: 460 },
  precioUsdc: { referenciaUsd: 1, compraUsd: 1.01 },
};

export const mockResumenSeed = calcularResumen(datosSeed);
export const mockPropuestaIngresoSeed = propuestaDeIngreso(ingresoSeed, datosSeed)!;
export const mockRespuestaChatSeed = responderPregunta("gasto_semanal", datosSeed);
export const mockAlertaDuplicadoSeed: AlertaSeguridad = datosSeed.alertas.find((a) => a.tipo === "duplicado")!;
