import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mockPropuestaIngreso, mockReglas } from "@/lib/contrato/mocks";
import { POST as confirmar } from "@/app/api/reglas/confirmar/route";
import { GET as obtenerReglas } from "@/app/api/reglas/route";
import { POST as evaluar } from "./[id]/evaluar/route";
import { registrarPropuestaOperativa } from "./_control";
import { leerReglasOperativas } from "@/app/(onboarding)/_lib/almacen-reglas";
import type { Regla } from "@/lib/contrato/types";

beforeEach(() => {
  vi.stubEnv("BELO_MODE", "mock");
  vi.stubEnv("NEXT_PUBLIC_USE_MOCKS", "true");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.stubGlobal("__beloReglasPorModo", undefined);
  vi.stubGlobal("__beloEstadoControlDemo", undefined);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

async function activar(reglas: Regla[]) {
  const resp = await confirmar(new Request("http://localhost/api/reglas/confirmar", {
    method: "POST", body: JSON.stringify({ reglas }),
  }));
  expect(resp.status).toBe(200);
}

it("aplica el límite editado a la misma propuesta aunque ya fue revisada", async () => {
  const id = "conversion-prueba-reglas";
  await registrarPropuestaOperativa({ ...mockPropuestaIngreso, id, estado: "pendiente_evaluacion" });
  const revisar = async () => {
    const r = await evaluar(new Request("http://localhost/api/propuestas/" + id + "/evaluar"), { params: Promise.resolve({ id }) });
    expect(r.status).toBe(200);
    return (await r.json()).resultado;
  };
  expect(await revisar()).toMatchObject({ decision: "preguntar", explicacion: expect.stringContaining("USD 100") });
  const editadas = mockReglas.map(regla => regla.tipo === "max_por_pago" ? { ...regla, parametros: { ...regla.parametros, monto: 300 } } : regla);
  await activar(editadas);
  expect((await (await obtenerReglas()).json()).reglas).toEqual(editadas);
  expect(await revisar()).toMatchObject({ decision: "permitir" });
  await activar(mockReglas);
  expect(await revisar()).toMatchObject({ decision: "preguntar", explicacion: expect.stringContaining("USD 100") });
});

it("distingue el inicio de la demo de un conjunto vacío confirmado", async () => {
  expect(await leerReglasOperativas()).toEqual(mockReglas);
  await activar([]);
  expect(await leerReglasOperativas()).toEqual([]);
});

it("en modo real una cuenta sin reglas empieza sin permisos de demo", async () => {
  await activar(mockReglas);
  vi.stubEnv("BELO_MODE", "real");
  expect(await leerReglasOperativas()).toEqual([]);
  vi.stubEnv("BELO_MODE", "mock");
  expect(await leerReglasOperativas()).toEqual(mockReglas);
});
