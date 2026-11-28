import type {
  CotizacionOperacion,
  Decision,
  Movimiento,
  Propuesta,
  Recibo,
  Regla,
  ResultadoEvaluacion,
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

export const mockReglas = [
  {
    id: "regla-demo-destinatario-nuevo",
    activa: true,
    origenDilemaId: "dilema-demo-seguridad",
    creadaEn: "2026-11-28T14:00:00.000Z",
    tipo: "destinatario_nuevo",
    parametros: {},
  },
] satisfies Regla[];

export const mockMovimientos90Dias = [
  {
    id: "mov-demo-ingreso-001",
    fecha: "2026-11-28T14:45:00.000Z",
    tipo: "ingreso",
    destino: "Cliente demo",
    comercioNormalizado: "CLIENTE DEMO",
    monto: 800,
    moneda: "USD",
    direccion: "entrada",
    categoria: "ingresos",
  },
] satisfies Movimiento[];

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

// Slice 1 puede reemplazar los fallbacks bootstrap por mockSaldos y
// mockResultadoSimulacion sin cambiar sus shapes públicas.
// Slice 2 agrega aquí: mockDilemas y mockBorradorReglas.
// Slice 3 puede reemplazar los fallbacks bootstrap por mockAlertaDuplicado.
