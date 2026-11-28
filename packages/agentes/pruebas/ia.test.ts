import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { generarConIA, resumirUsoIA } from "../ia";

vi.mock("server-only", () => ({}));
beforeEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "clave-de-prueba");
  vi.stubEnv("IA_MODELO_RAPIDO", "");
  vi.stubEnv("IA_MODELO_DILEMAS", "");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function proveedorSimulado(objetos: unknown[]) {
  const solicitudes: { model: string; system: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: unknown, init: RequestInit) => {
      const solicitud = JSON.parse(String(init.body));
      solicitudes.push(solicitud);
      const objeto = objetos.shift();
      const herramienta = solicitud.tools?.find((t: { name: string }) => t.name === "json");
      return Response.json({
        id: "msg-prueba",
        model: solicitud.model,
        type: "message",
        role: "assistant",
        content: herramienta
          ? [{ type: "tool_use", id: "json-prueba", name: "json", input: objeto }]
          : [{ type: "text", text: JSON.stringify(objeto) }],
        stop_reason: herramienta ? "tool_use" : "end_turn",
        stop_sequence: null,
        usage: { input_tokens: 100, output_tokens: 20 },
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
  expect(llamadas.map((r) => r.model)).toEqual(["claude-haiku-5-5", "claude-haiku-5-5"]);
  expect(llamadas[1].system).not.toEqual(llamadas[0].system);
  expect(resumirUsoIA("reintento")).toMatchObject({
    llamadas: 2,
    tokensEntrada: 200,
    tokensSalida: 40,
    sinMedicion: 0,
  });
  expect(resumirUsoIA("reintento").costoUsd).toBeCloseTo(0.00004, 9);
  expect(resumirUsoIA("reintento").mensualUsd).toBeCloseTo(0.0006, 9);
});

it("usa el modelo de dilemas y su tarifa solo para dilemas", async () => {
  const llamadas = proveedorSimulado([{ texto: "calculado" }]);
  await generarConIA({ ...parametros("dilemas"), uso: "dilemas" });
  expect(llamadas[0].model).toBe("claude-sonnet-5-5");
  expect(resumirUsoIA("dilemas").costoUsd).toBeCloseTo(0.0004, 9);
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
  vi.stubEnv("IA_MODELO_RAPIDO", "claude-otro-modelo");
  const llamadas = proveedorSimulado([{ texto: "calculado" }]);
  await generarConIA(parametros("tarifa"));
  expect(llamadas[0].model).toBe("claude-otro-modelo");
  expect(resumirUsoIA("tarifa")).toMatchObject({ tokensEntrada: 100, costoUsd: null, mensualUsd: null });
});

it("el modo sin clave conserva el respaldo sin llamar al proveedor ni contar consumo", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  const llamadas = proveedorSimulado([]);
  expect(await generarConIA(parametros("sin-clave"))).toEqual({ texto: "local" });
  expect(llamadas).toHaveLength(0);
  expect(resumirUsoIA("sin-clave")).toMatchObject({ llamadas: 0, costoUsd: 0, mensualUsd: null });
});
