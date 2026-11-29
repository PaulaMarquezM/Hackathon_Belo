import { afterEach, expect, it, vi } from "vitest";
import { ejecutarSimulacion } from "@belo/motor";
import { mockMovimientos90Dias, mockReglas } from "@/lib/contrato/mocks";
import { simular } from "./api";

vi.mock("@/lib/contrato/mocks", async (original) => ({
  ...await original<typeof import("@/lib/contrato/mocks")>(), USE_MOCKS: true,
}));

afterEach(() => vi.unstubAllGlobals());

it.each([true, false])("recalcula el cambio de USD 100 a USD 300 con el motor disponible=%s", async (disponible) => {
  const peticiones = vi.fn(async (_url: string, opciones: RequestInit) => {
    if (!disponible) throw new Error("Sin conexión");
    const { reglas } = JSON.parse(opciones.body as string);
    return Response.json(ejecutarSimulacion(reglas, mockMovimientos90Dias));
  });
  vi.stubGlobal("fetch", peticiones);
  const nuevas = mockReglas.map(regla => regla.tipo === "max_por_pago" ? { ...regla, parametros: { ...regla.parametros, monto: 300 } } : regla);
  for (const [reglas, permitidas, preguntadas] of [[mockReglas, 95, 13], [nuevas, 96, 12]] as const) {
    expect(await simular(reglas)).toMatchObject({ deEjemplo: !disponible, resultado: { permitidas, preguntadas, bloqueadas: 2 } });
  }
  expect(peticiones).toHaveBeenCalledTimes(2);
});
