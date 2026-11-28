import type { Decision, Recibo } from "./types";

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

// Slice 1 agrega aquí: mockMovimientos90Dias, mockSaldos,
// mockReglas, mockResultadoSimulacion y mockCotizacion.
// Slice 2 agrega aquí: mockDilemas y mockBorradorReglas.
export { mockResumen, mockPropuestaIngreso, mockAlertaDuplicado, mockRespuestaChat } from "@belo/agentes/fixtures";
