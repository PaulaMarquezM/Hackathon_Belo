// Tipos del contrato compartido: la única fuente de verdad. Import solo de tipos (se borra al compilar).
export type {
  AlertaSeguridad,
  CasoSimulado,
  DecisionMotor,
  Moneda,
  Movimiento,
  Propuesta,
  Regla,
  ResultadoEvaluacion,
  ResultadoSimulacion,
  Saldo,
} from "../../../apps/web/lib/contrato/types";

import type { DecisionMotor } from "../../../apps/web/lib/contrato/types";

/** Lo que encuentra una regla (del catálogo o de sistema) al mirar una propuesta. */
export interface Hallazgo {
  /** id de la Regla del contrato, o "sistema-*" para barreras fijas que el usuario no puede apagar. */
  reglaId: string;
  tipo: string;
  decision: Exclude<DecisionMotor, "permitir">;
  /** Frase simple para la persona: qué pasó y por qué. */
  mensaje: string;
  /** Cambio mínimo que habría dado otra decisión ("Lo habría pagado si…"). */
  contrafactual?: string;
}

export interface OpcionesEvaluacion {
  /** Reloj inyectable. Por defecto, la fecha de la propuesta. */
  ahora?: Date;
  /** Saldos actuales. Si no vienen, se calculan desde el historial. */
  saldos?: { moneda: string; disponible: number }[];
  /** El simulador evalúa borradores (activa: false). En vivo solo cuentan las activas. */
  incluirInactivas?: boolean;
  /** Pista de que la propuesta es un cobro recurrente (el simulador la toma del movimiento). */
  esSuscripcion?: boolean;
}
