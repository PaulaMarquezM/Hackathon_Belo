import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { mockBorradorReglas } from "../../../apps/web/lib/contrato/mocks";
import { borradorReglasSchema } from "../../../apps/web/lib/contrato/schemas";
import { generarConIA, resumirUsoIA } from "../ia";

vi.mock("server-only", () => ({}));
beforeEach(() => {
  vi.stubEnv("OPENAI_API_KEY", "clave-de-prueba");
  vi.stubEnv("IA_MODELO_RAPIDO", "");
  vi.stubEnv("IA_MODELO_DILEMAS", "");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function proveedorSimulado(objetos: unknown[]) {
  const solicitudes: {
    model: string;
    messages: { role: string; content: string }[];
    response_format: { type: string; json_schema: { strict: boolean } };
  }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: unknown, init: RequestInit) => {
      const solicitud = JSON.parse(String(init.body));
      solicitudes.push(solicitud);
      return Response.json({
        id: "chatcmpl-prueba",
        object: "chat.completion",
        created: 1,
        model: solicitud.model,
        choices: [{
          index: 0,
          message: { role: "assistant", content: JSON.stringify(objetos.shift()) },
          finish_reason: "stop",
        }],
        usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 },
      });
    }),
  );
  return solicitudes;
}

const parametros = (sesion: string) => ({
  uso: "analista" as const,
  sesion,
  sistema: "Elegí una redacción.",
  contexto: "Hechos de prueba",
  schema: z.object({ texto: z.enum(["calculado", "local"]) }).strict(),
  respaldo: { texto: "local" as const },
});

it("registra también los tokens de un intento inválido antes de corregirlo", async () => {
  const llamadas = proveedorSimulado([{ texto: "importe inventado" }, { texto: "calculado" }]);
  expect(await generarConIA(parametros("reintento"))).toEqual({ texto: "calculado" });
  expect(llamadas.map((r) => r.model)).toEqual(["gpt-4o-mini", "gpt-4o-mini"]);
  expect(llamadas[1].messages[0].content).toContain("Corregí la salida anterior");
  expect(llamadas[0].response_format).toMatchObject({ type: "json_schema", json_schema: { strict: true } });
  expect(resumirUsoIA("reintento")).toMatchObject({
    llamadas: 2,
    tokensEntrada: 200,
    tokensSalida: 40,
    sinMedicion: 0,
  });
  expect(resumirUsoIA("reintento").costoUsd).toBeCloseTo(0.000054, 9);
  expect(resumirUsoIA("reintento").mensualUsd).toBeCloseTo(0.00081, 9);
});

it("usa el modelo de dilemas y su tarifa solo para dilemas", async () => {
  const llamadas = proveedorSimulado([mockBorradorReglas]);
  const borrador = await generarConIA({
    ...parametros("dilemas"),
    uso: "dilemas",
    schema: borradorReglasSchema,
    respaldo: { reglas: [], explicaciones: [] },
  });
  expect(borrador).toEqual(mockBorradorReglas);
  expect(llamadas).toHaveLength(1);
  expect(llamadas[0]).toMatchObject({
    model: "gpt-4o",
    response_format: { type: "json_schema", json_schema: { strict: false } },
  });
  expect(resumirUsoIA("dilemas").costoUsd).toBeCloseTo(0.00045, 9);
});

it("dos respuestas inválidas terminan en el respaldo validado", async () => {
  const llamadas = proveedorSimulado([{}, {}]);
  expect(await generarConIA(parametros("respaldo"))).toEqual({ texto: "local" });
  expect(llamadas).toHaveLength(2);
});

it("distingue una caída del proveedor de una llamada medida en cero", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(null, { status: 503 })),
  );
  expect(await generarConIA(parametros("caida"))).toEqual({ texto: "local" });
  expect(resumirUsoIA("caida")).toMatchObject({
    llamadas: 1,
    sinMedicion: 1,
    costoUsd: null,
    mensualUsd: null,
  });
});

it("un modelo configurable sin tarifa no produce un costo inventado", async () => {
  vi.stubEnv("IA_MODELO_RAPIDO", "otro-modelo");
  const llamadas = proveedorSimulado([{ texto: "calculado" }]);
  await generarConIA(parametros("tarifa"));
  expect(llamadas[0].model).toBe("otro-modelo");
  expect(resumirUsoIA("tarifa")).toMatchObject({ tokensEntrada: 100, costoUsd: null, mensualUsd: null });
});

it("el modo sin clave conserva el respaldo sin llamar al proveedor ni contar consumo", async () => {
  vi.stubEnv("OPENAI_API_KEY", "");
  const llamadas = proveedorSimulado([]);
  expect(await generarConIA(parametros("sin-clave"))).toEqual({ texto: "local" });
  expect(llamadas).toHaveLength(0);
  expect(resumirUsoIA("sin-clave")).toMatchObject({ llamadas: 0, costoUsd: 0, mensualUsd: null });
});
