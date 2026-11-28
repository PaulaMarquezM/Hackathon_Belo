import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => {
    throw new Error("Supabase está deshabilitado para control-demo.test.ts");
  },
}));

import { estadoControlDemo } from "@/app/api/aprobaciones/_state";
import { cargarPropuestaDemo } from "@/app/api/propuestas/_control";
import { mockPropuestaIngreso } from "@/lib/contrato/mocks";

const CLAVE_PROPUESTA_DEMO_ACTIVA = "propuesta-demo-activa";
const estado = estadoControlDemo();
let propuestasPrevias: typeof estado.propuestas;

beforeEach(() => {
  propuestasPrevias = new Map(estado.propuestas);
  estado.propuestas.clear();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
});

afterEach(() => {
  estado.propuestas.clear();
  propuestasPrevias.forEach((propuesta, id) => estado.propuestas.set(id, propuesta));
  vi.unstubAllEnvs();
});

describe("sincronización de la propuesta demo", () => {
  it.each(["ejecutada", "rechazada", "bloqueada"] as const)(
    "prioriza el estado terminal %s sobre el snapshot pendiente",
    async (estadoTerminal) => {
      const snapshotPendiente = { ...mockPropuestaIngreso, id: `propuesta-${estadoTerminal}`, estado: "pendiente_evaluacion" as const };
      const propuestaActual = { ...snapshotPendiente, estado: estadoTerminal };
      estado.propuestas.set(snapshotPendiente.id, propuestaActual);
      estado.propuestas.set(CLAVE_PROPUESTA_DEMO_ACTIVA, snapshotPendiente);

      const propuesta = await cargarPropuestaDemo(mockPropuestaIngreso);

      expect(propuesta.estado).toBe(estadoTerminal);
      expect(propuesta.estado).not.toBe("pendiente_evaluacion");
    },
  );
});
