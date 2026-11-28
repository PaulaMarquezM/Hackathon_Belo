import "server-only";

import {
  mockDecisionPregunta,
  mockCotizacion,
  mockPropuestaIngreso,
  mockRecibo,
} from "@/lib/contrato/mocks";
import type { CotizacionOperacion, Decision, Propuesta, Recibo } from "@/lib/contrato/types";

export interface EstadoControlDemo {
  propuestas: Map<string, Propuesta>;
  decisiones: Map<string, Decision>;
  cotizaciones: Map<string, CotizacionOperacion>;
  aprobadores: Map<string, string>;
  recibos: Map<string, Recibo>;
}

declare global {
  var __beloEstadoControlDemo: EstadoControlDemo | undefined;
}

export function estadoControlDemo(): EstadoControlDemo {
  if (!globalThis.__beloEstadoControlDemo) {
    globalThis.__beloEstadoControlDemo = {
      propuestas: new Map([[mockPropuestaIngreso.id, mockPropuestaIngreso]]),
      decisiones: new Map([[mockDecisionPregunta.propuestaId, mockDecisionPregunta]]),
      cotizaciones: new Map([[mockCotizacion.id, mockCotizacion]]),
      aprobadores: new Map(),
      recibos: new Map([[mockRecibo.id, mockRecibo]]),
    };
  }

  return globalThis.__beloEstadoControlDemo;
}
