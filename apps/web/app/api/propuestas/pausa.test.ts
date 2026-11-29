import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => {
    throw new Error("Supabase está deshabilitado para pausa.test.ts");
  },
}));

import { guardarPausa, leerPausa } from "@/app/(onboarding)/_lib/almacen-reglas";
import { EXPLICACION_PAUSA, evaluarYGuardar } from "@/app/api/propuestas/_control";
import { mockPropuestaIngreso } from "@/lib/contrato/mocks";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
});

afterEach(async () => {
  await guardarPausa(false);
  vi.unstubAllEnvs();
});

describe("botón de pánico", () => {
  it("con el agente pausado, cualquier propuesta queda en No pago", async () => {
    expect((await leerPausa()).pausado).toBe(false);
    await guardarPausa(true);
    const estado = await leerPausa();
    expect(estado.pausado).toBe(true);
    expect(estado.desde).not.toBeNull();

    const propuesta = { ...mockPropuestaIngreso, id: "00000000-0000-4000-8000-0000000000b1", monto: 5, estado: "pendiente_evaluacion" as const };
    const { resultado } = await evaluarYGuardar(new Request("http://localhost/"), { dato: propuesta, fuente: "memoria" }, true);
    expect(resultado.decision).toBe("bloquear");
    expect(resultado.explicacion).toBe(EXPLICACION_PAUSA);
    expect(resultado.reglasAplicadas).toEqual(["sistema-agente-pausado"]);
  });

  it("al reactivarlo vuelven a valer las reglas", async () => {
    await guardarPausa(true);
    await guardarPausa(false);
    const propuesta = { ...mockPropuestaIngreso, id: "00000000-0000-4000-8000-0000000000b2", monto: 5, estado: "pendiente_evaluacion" as const };
    const { resultado } = await evaluarYGuardar(new Request("http://localhost/"), { dato: propuesta, fuente: "memoria" }, true);
    expect(resultado.explicacion).not.toBe(EXPLICACION_PAUSA);
  });
});
