import { ejecutarSimulacion } from "@belo/motor";
import { seedMovimientos, seedSaldos, seedTasas } from "@belo/belo/seed";

import type {
  BorradorReglas,
  CasoSimulado,
  CotizacionOperacion,
  Decision,
  Dilema,
  Movimiento,
  Propuesta,
  Recibo,
  Regla,
  RespuestaDilema,
  ResultadoEvaluacion,
  ResultadoSimulacion,
  Saldo,
  TasaRendimiento,
} from "./types";

/** Activa fixtures durante el desarrollo y como contingencia de la demo. */
export const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "true";

/**
 * Fixtures de Slice 4. Los demás slices añaden sus exports en las secciones
 * señaladas abajo: el archivo es único para evitar formas de datos paralelas.
 */
export const mockDecisionPregunta = {
  id: "dec-demo-pregunta-001",
  propuestaId: "prop-demo-usdc-001",
  decision: "preguntar",
  reglasAplicadas: ["regla-demo-destinatario-nuevo"],
  explicacion: "El destinatario es nuevo y requiere confirmación humana.",
  aprobadaPor: null,
  creadaEn: "2026-11-28T15:00:00.000Z",
  reevaluacion: false,
} satisfies Decision;

export const mockPropuestaIngreso = {
  id: "prop-demo-usdc-001",
  tipo: "conversion",
  destino: "Conversión demo a USDC",
  monto: 120,
  moneda: "USD",
  motivo: "Separar una parte del ingreso demo de USD 800 en una moneda estable.",
  agente: "ahorro_inversion",
  creadaEn: "2026-11-28T15:00:00.000Z",
  estado: "pendiente_evaluacion",
  metadata: { monedaDestino: "USDC", tasaReferenciaAnual: 3 },
} satisfies Propuesta;

// ── Slice 1 ────────────────────────────────────────────────────────────────
// Datos reales del seed determinista (packages/belo/src/mock/seed.ts) y del motor.

const reglaActiva = (id: string, origenDilemaId: string) => ({ id, activa: true, origenDilemaId, creadaEn: "2026-11-28T15:00:00.000Z" });

/** Las siete reglas que salen de las respuestas por defecto de los dilemas, ya confirmadas. */
export const mockReglas: Regla[] = [
  { ...reglaActiva("00000000-0000-4000-8000-000000000001", "dilema-pago-grande"), tipo: "max_por_pago", parametros: { monto: 100, moneda: "USD" } },
  { ...reglaActiva("00000000-0000-4000-8000-000000000002", "dilema-misma-persona"), tipo: "max_diario_destinatario", parametros: { monto: 150, moneda: "USD", destino: "*" } },
  { ...reglaActiva("00000000-0000-4000-8000-000000000003", "dilema-comercio-nuevo"), tipo: "destinatario_nuevo", parametros: {} },
  { ...reglaActiva("00000000-0000-4000-8000-000000000004", "dilema-subida-precio"), tipo: "subida_precio", parametros: { porcentaje: 10 } },
  { ...reglaActiva("00000000-0000-4000-8000-000000000005", "dilema-tope-suscripciones"), tipo: "tope_suscripciones_mes", parametros: { monto: 100, moneda: "USD" } },
  { ...reglaActiva("00000000-0000-4000-8000-000000000006", "dilema-colchon-inversion"), tipo: "saldo_minimo", parametros: { monto: 500, moneda: "USD" } },
  { ...reglaActiva("00000000-0000-4000-8000-000000000007", "dilema-colchon-inversion"), tipo: "inversion_autorizada", parametros: { productos: ["USDC"], topeVolatiles: 0 } },
];

/** 120 días de historial (los últimos 90 se simulan). Incluye los casos del guion. */
export const mockMovimientos90Dias: Movimiento[] = [...seedMovimientos];
export const mockSaldos: Saldo[] = [...seedSaldos];
export const mockTasas: TasaRendimiento[] = [...seedTasas];

export const mockResultadoPregunta = {
  decision: "preguntar",
  reglasAplicadas: mockDecisionPregunta.reglasAplicadas,
  explicacion: mockDecisionPregunta.explicacion,
  evaluadoEn: mockDecisionPregunta.creadaEn,
} satisfies ResultadoEvaluacion;

export const mockResumen = {
  saldos: [
    { moneda: "USD" as const, disponible: 800 },
    { moneda: "USDC" as const, disponible: 240 },
  ],
  gastoSemanal: 112,
  suscripciones: 36,
  alertas: [],
};

export const mockRespuestaChat = {
  respuesta: "Tu propuesta está esperando una confirmación antes de mover dinero.",
  fuentes: ["seed demo"],
};

export const mockRecibo = {
  id: "rec-demo-ejecutado-001",
  propuestaId: "prop-demo-usdc-001",
  decisionId: mockDecisionPregunta.id,
  texto: "Operación ejecutada: 120 USD a Belo Demo. Regla aplicada: destinatario nuevo. Aprobó: Usuario demo.",
  estado: "ejecutado",
  monto: 120,
  moneda: "USD",
  reglasAplicadas: mockDecisionPregunta.reglasAplicadas,
  aprobadoPor: "Usuario demo",
  creadoEn: "2026-11-28T15:10:00.000Z",
} satisfies Recibo;

export const mockEstadoAprobacion = {
  propuestaId: mockDecisionPregunta.propuestaId,
  estadoPropuesta: "requiere_revision" as const,
  decision: mockDecisionPregunta,
  requiereCotizacion: true,
};

export const mockCotizacion = {
  id: "cot-demo-usdc-001",
  propuestaId: mockDecisionPregunta.propuestaId,
  destino: "Conversión demo a USDC",
  monto: 120,
  moneda: "USD",
  comision: 1.2,
  estado: "pendiente",
  approvalUrl: "http://localhost:3000/aprobar/cot-demo-usdc-001",
  expiraEn: "2026-11-28T15:15:00.000Z",
  creadaEn: "2026-11-28T15:00:00.000Z",
  origen: "mock",
  idExterno: null,
} satisfies CotizacionOperacion;

// ── Slice 2 ────────────────────────────────────────────────────────────────

/** Resultado real de ejecutarSimulacion() con las reglas por defecto sobre el seed (mismo evaluar() que en vivo). */
export const mockResultadoSimulacion: ResultadoSimulacion = ejecutarSimulacion(mockReglas, mockMovimientos90Dias, {
  ahora: new Date("2026-11-28T15:00:00.000Z"),
});

// Los seis dilemas son fijos (la IA no los genera en vivo). Cada opción tiene un
// efecto concreto que app/(onboarding)/_lib/reglas.ts traduce a reglas del catálogo.

export const mockDilemas = [
  {
    id: "dilema-pago-grande",
    orden: 1,
    titulo: "¿Hasta cuánto pago sin preguntarte?",
    situacion: "Ej.: un proveedor te cobra USD 250.",
    opciones: [
      { id: "hasta-100", etiqueta: "Hasta USD 100", efectoEsperado: "Más que eso, te pregunto" },
      { id: "hasta-300", etiqueta: "Hasta USD 300", efectoEsperado: "Más que eso, te pregunto" },
      { id: "hasta-50", etiqueta: "Hasta USD 50", efectoEsperado: "Casi todo pasa por vos" },
    ],
  },
  {
    id: "dilema-misma-persona",
    orden: 2,
    titulo: "¿Cuánto por día a una misma persona?",
    situacion: "Ej.: tres pagos de USD 80 al mismo contacto.",
    opciones: [
      { id: "diario-150", etiqueta: "Hasta USD 150", efectoEsperado: "Más que eso en el día, te pregunto" },
      { id: "diario-300", etiqueta: "Hasta USD 300", efectoEsperado: "Más que eso en el día, te pregunto" },
      { id: "diario-sin-tope", etiqueta: "Sin límite", efectoEsperado: "No cuento cuánto le mandás por día" },
    ],
  },
  {
    id: "dilema-comercio-nuevo",
    orden: 3,
    titulo: "¿Le pago a alguien nuevo?",
    situacion: "Ej.: una tienda que nunca usaste te cobra USD 30.",
    opciones: [
      { id: "nuevo-preguntar", etiqueta: "Preguntame primero", efectoEsperado: "La primera vez, decidís vos" },
      { id: "nuevo-pagar", etiqueta: "Pagá, confío", efectoEsperado: "Lo trato como a cualquiera" },
    ],
  },
  {
    id: "dilema-subida-precio",
    orden: 4,
    titulo: "Si una suscripción sube, ¿la pago?",
    situacion: "Ej.: tu streaming subió 20% este mes.",
    opciones: [
      { id: "subida-10", etiqueta: "Si sube más de 10%, preguntame", efectoEsperado: "Te aviso ante cualquier subida" },
      { id: "subida-25", etiqueta: "Si sube más de 25%, preguntame", efectoEsperado: "Solo las subidas fuertes" },
      { id: "subida-pagar", etiqueta: "Pagala igual", efectoEsperado: "No miro el precio" },
    ],
  },
  {
    id: "dilema-tope-suscripciones",
    orden: 5,
    titulo: "¿Tope mensual de suscripciones?",
    situacion: "Este mes ya vas USD 112.",
    opciones: [
      { id: "tope-100", etiqueta: "USD 100 al mes", efectoEsperado: "Al pasarlo, te pregunto" },
      { id: "tope-150", etiqueta: "USD 150 al mes", efectoEsperado: "Al pasarlo, te pregunto" },
      { id: "tope-sin", etiqueta: "Sin tope", efectoEsperado: "No sumo tus suscripciones" },
    ],
  },
  {
    id: "dilema-colchon-inversion",
    orden: 6,
    titulo: "¿Qué hago con lo que sobra?",
    situacion: "Ej.: a fin de mes te sobran USD 180.",
    opciones: [
      { id: "colchon-500-usdc", etiqueta: "Guardá USD 500 e invertí en USDC", efectoEsperado: "Rinde ~3% al año, con riesgo" },
      { id: "colchon-500-nada", etiqueta: "Guardá USD 500, no inviertas", efectoEsperado: "Nada se invierte" },
      { id: "colchon-300-volatil", etiqueta: "Guardá USD 300, USDC y algo de cripto", efectoEsperado: "Hasta 10% en cripto, riesgo alto" },
    ],
  },
] satisfies Dilema[];

export const mockRespuestasPorDefecto = mockDilemas.map(
  (dilema) => ({ dilemaId: dilema.id, opcionId: dilema.opciones[0].id }) satisfies RespuestaDilema,
);

const base = (id: string, origenDilemaId: string) => ({ id, activa: false, origenDilemaId, creadaEn: "2026-11-28T15:00:00.000Z" });

/** Borrador que producen las respuestas por defecto (la primera opción de cada dilema). */
export const mockBorradorReglas = {
  reglas: [
    { ...base("00000000-0000-4000-8000-000000000001", "dilema-pago-grande"), tipo: "max_por_pago", parametros: { monto: 100, moneda: "USD" } },
    { ...base("00000000-0000-4000-8000-000000000002", "dilema-misma-persona"), tipo: "max_diario_destinatario", parametros: { monto: 150, moneda: "USD", destino: "*" } },
    { ...base("00000000-0000-4000-8000-000000000003", "dilema-comercio-nuevo"), tipo: "destinatario_nuevo", parametros: {} },
    { ...base("00000000-0000-4000-8000-000000000004", "dilema-subida-precio"), tipo: "subida_precio", parametros: { porcentaje: 10 } },
    { ...base("00000000-0000-4000-8000-000000000005", "dilema-tope-suscripciones"), tipo: "tope_suscripciones_mes", parametros: { monto: 100, moneda: "USD" } },
    { ...base("00000000-0000-4000-8000-000000000006", "dilema-colchon-inversion"), tipo: "saldo_minimo", parametros: { monto: 500, moneda: "USD" } },
    { ...base("00000000-0000-4000-8000-000000000007", "dilema-colchon-inversion"), tipo: "inversion_autorizada", parametros: { productos: ["USDC"], topeVolatiles: 0 } },
  ],
  explicaciones: [
    { reglaId: "00000000-0000-4000-8000-000000000001", dilemaId: "dilema-pago-grande", texto: 'Respondiste "Hasta USD 100". Te pregunto antes de pagar más de USD 100 de una vez.' },
    { reglaId: "00000000-0000-4000-8000-000000000002", dilemaId: "dilema-misma-persona", texto: 'Respondiste "Hasta USD 150". Te pregunto si en un día le mandaría más de USD 150 a una misma persona o comercio.' },
    { reglaId: "00000000-0000-4000-8000-000000000003", dilemaId: "dilema-comercio-nuevo", texto: 'Respondiste "Preguntame primero". Te pregunto antes de pagarle a alguien por primera vez.' },
    { reglaId: "00000000-0000-4000-8000-000000000004", dilemaId: "dilema-subida-precio", texto: 'Respondiste "Si sube más de 10%, preguntame". Te pregunto si una suscripción sube más de 10%.' },
    { reglaId: "00000000-0000-4000-8000-000000000005", dilemaId: "dilema-tope-suscripciones", texto: 'Respondiste "USD 100 al mes". Te pregunto si tus suscripciones pasan de USD 100 en el mes.' },
    { reglaId: "00000000-0000-4000-8000-000000000006", dilemaId: "dilema-colchon-inversion", texto: 'Respondiste "Guardá USD 500 e invertí en USDC". Nunca dejo tu saldo por debajo de USD 500. Si un pago lo rompe, lo freno.' },
    { reglaId: "00000000-0000-4000-8000-000000000007", dilemaId: "dilema-colchon-inversion", texto: 'Respondiste "Guardá USD 500 e invertí en USDC". Solo puedo proponerte invertir en USDC. Cualquier otra inversión la freno.' },
  ],
} satisfies BorradorReglas;
// Slice 3 puede complementar los fallbacks bootstrap con mockAlertaDuplicado.
