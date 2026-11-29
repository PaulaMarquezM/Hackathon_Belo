import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BeloError, crearAdapterMock, obtenerAdapter } from "@belo/belo";
import { orquestar } from "@belo/agentes/orquestar";
import { cargarDatosOperativos } from "./datos";
import { GET as resumen } from "@/app/api/resumen/route";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/app/(onboarding)/_lib/almacen-reglas", () => ({ leerReglasOperativas: async () => [] }));
vi.mock("@belo/belo", async (importOriginal) => ({
  ...await importOriginal<typeof import("@belo/belo")>(), obtenerAdapter: vi.fn(),
}));

beforeEach(() => { vi.stubEnv("BELO_MODE", "real"); vi.stubEnv("OPENAI_API_KEY", ""); });
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

it("sin sesión no mezcla datos demo en el chat ni en el resumen", async () => {
  vi.mocked(obtenerAdapter).mockRejectedValue(new BeloError("BELO_NO_CONECTADO", "Sesión ausente"));
  const datos = await cargarDatosOperativos();
  expect(datos).toMatchObject({ movimientos: [], alertas: [], saldos: [], reglas: [], presupuesto: null, problemaHistorial: { estado: 401 } });
  expect(await orquestar({ mensaje: "¿Cuánto recibí?" }, datos, "prueba")).toMatchObject({ respuesta: "Conectá Belo para consultar tus movimientos.", fuentes: [] });
  expect((await resumen()).status).toBe(401);
});

it("conserva los saldos autorizados si Belo no permite leer el historial", async () => {
  const adapter = crearAdapterMock();
  vi.mocked(obtenerAdapter).mockResolvedValue({
    ...adapter,
    saldos: async () => [{ moneda: "USD", disponible: 25 }],
    movimientos: async () => { throw new BeloError("BELO_SIN_PERMISO", "Historial"); },
  });
  const datos = await cargarDatosOperativos();
  expect(datos).toMatchObject({ saldos: [{ moneda: "USD", disponible: 25 }], movimientos: [], problemaHistorial: { estado: 403 } });
  expect((await resumen()).status).toBe(403);
});

it("un historial leído y vacío sí puede informar cero", async () => {
  vi.mocked(obtenerAdapter).mockResolvedValue({ ...crearAdapterMock(), movimientos: async () => [] });
  const datos = await cargarDatosOperativos();
  expect(datos.problemaHistorial).toBeUndefined();
  expect((await orquestar({ mensaje: "¿Cuánto recibí?" }, datos, "prueba")).respuesta).toContain("No registraste ingresos");
  expect(await (await resumen()).json()).toMatchObject({ gastoSemanal: 0, suscripciones: 0 });
});
