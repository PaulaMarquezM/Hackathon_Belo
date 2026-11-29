import { afterEach, describe, expect, it } from "vitest";

import { BeloError } from "../adapter";
import { contenidoDeResultado, traducirError, type LlamadorMcp } from "./cliente";
import { crearAdapterReal, verificarTopeReal } from "./index";
import { cifrar, descifrar, nuevaSesion, sesionDesdeCookie, valorCookie } from "./sesion";
import {
  cotizacionDesdePreview,
  estadoDesdeBelo,
  linkDeAprobacion,
  montoDecimal,
  movimientosDesdeTransacciones,
  parDeConversion,
  saldosDesdeBalances,
  tasasDesdeBalances,
  tipoDireccion,
} from "./traducir";

// Fixtures inventados con la forma relevada en docs/MCP_BELO.md §7. Ningún dato real.
const BALANCES = [
  { currencyCode: "USDT", name: "Tether", type: "stablecoin", decimals: 2, available: "12.50", earned: { total: "0.10", today: "0", month: "0.05" }, yield: { rate: "4.10%" } },
  { currencyCode: "USDC", name: "USD Coin", type: "stablecoin", decimals: 2, available: "3.00", yield: { rate: "2.32%" } },
  { currencyCode: "ARGt", name: "Peso", type: "fiat_token", decimals: 2, available: "15000.00" },
  { currencyCode: "BTC", name: "Bitcoin", type: "crypto", decimals: 8, available: "0.00010000" },
];

const AHORA = new Date("2026-11-28T15:00:00.000Z");

function llamadorFalso(respuestas: Record<string, unknown>) {
  const llamadas: Array<{ herramienta: string; argumentos: Record<string, unknown> }> = [];
  const llamador: LlamadorMcp = {
    async llamar(herramienta, argumentos = {}) {
      llamadas.push({ herramienta, argumentos });
      if (!(herramienta in respuestas)) throw new Error(`herramienta inesperada ${herramienta}`);
      const r = respuestas[herramienta];
      return typeof r === "function" ? (r as (a: Record<string, unknown>) => unknown)(argumentos) : r;
    },
  };
  return { llamador, llamadas };
}

afterEach(() => {
  globalThis.__beloCotizacionesReales = undefined;
  delete process.env.BELO_MONTO_MAX_REAL;
});

describe("traducción de Belo → contrato", () => {
  it("mapea saldos: USDT→USD, ARGt→ARS, USDC→USDC e ignora el resto", () => {
    expect(saldosDesdeBalances(BALANCES)).toEqual([
      { moneda: "USD", disponible: 12.5 },
      { moneda: "USDC", disponible: 3 },
      { moneda: "ARS", disponible: 15000 },
    ]);
    expect(saldosDesdeBalances({ balances: BALANCES })).toHaveLength(3);
  });

  it("toma la tasa real de yield.rate, variable y con riesgo", () => {
    const tasas = tasasDesdeBalances(BALANCES, AHORA);
    expect(tasas).toContainEqual({ moneda: "USDC", tasaAnualReferencia: 2.32, variable: true, riesgo: "bajo", actualizadoEn: AHORA.toISOString() });
    expect(tasas.find((t) => t.moneda === "ARS")).toBeUndefined();
  });

  it("lee los saldos y tasas devueltos dentro de data", async () => {
    const { llamador } = llamadorFalso({ belo_get_balances: { data: BALANCES } });
    const adapter = await crearAdapterReal({ llamador, ahora: () => AHORA });
    expect(await adapter.saldos()).toEqual(saldosDesdeBalances(BALANCES));
    expect(await adapter.tasas()).toEqual(tasasDesdeBalances(BALANCES, AHORA));
  });

  it("rechaza montos que no son decimales válidos", () => {
    expect(() => saldosDesdeBalances([{ currencyCode: "USDT", available: "1,5e3" }])).toThrow();
  });

  it("traduce movimientos exitosos y descarta los pendientes o en monedas fuera del contrato", () => {
    const movimientos = movimientosDesdeTransacciones({
      transactions: [
        { id: "tx-1", type: "deposit", status: "success", createdAt: "2026-11-20T10:00:00Z", amount: "100.00", currency: "USDT", receipt: { counterparty: "Cliente Demo" } },
        { id: "tx-2", type: "swap", status: "success", createdAt: "2026-11-21T10:00:00Z", amount: "-5.00", currency: "USDT" },
        { id: "tx-3", type: "transfer", status: "pending", createdAt: "2026-11-22T10:00:00Z", amount: "1.00", currency: "USDT" },
        { id: "tx-4", type: "deposit", status: "success", createdAt: "2026-11-22T10:00:00Z", amount: "0.1", currency: "BTC" },
      ],
      pagination: { total: 4, nextPage: null },
    });
    expect(movimientos).toHaveLength(2);
    expect(movimientos[0]).toMatchObject({ id: "belo-tx-1", tipo: "ingreso", direccion: "entrada", monto: 100, moneda: "USD", destino: "Cliente Demo" });
    expect(movimientos[1]).toMatchObject({ tipo: "conversion", direccion: "salida", monto: 5 });
  });

  it("mapea estados de belo_get_transaction", () => {
    expect(estadoDesdeBelo({ status: "awaiting_approval", approval: { status: "awaiting" } })).toBe("pendiente");
    expect(estadoDesdeBelo({ status: "pending" })).toBe("pendiente");
    expect(estadoDesdeBelo({ status: "pending", approval: { status: "approved" } })).toBe("confirmada");
    expect(estadoDesdeBelo({ status: "success", approval: { status: "approved" } })).toBe("ejecutada");
    expect(estadoDesdeBelo({ status: "failed", approval: { status: "rejected" } })).toBe("rechazada");
    expect(estadoDesdeBelo({ status: "failed", approval: { status: "expired" } })).toBe("expirada");
    expect(estadoDesdeBelo({ status: "failed" })).toBe("rechazada");
  });

  it("elige el par BASE/QUOTE y el monto como string decimal", () => {
    expect(parDeConversion("USD", "USDC")).toEqual({ pairCode: "USDC/USDT", type: "BUY", quoteCurrency: "USDT" });
    expect(parDeConversion("USD", "ARS")).toEqual({ pairCode: "USDT/ARGt", type: "SELL", quoteCurrency: "USDT" });
    expect(() => parDeConversion("USD", "USD")).toThrow();
    expect(montoDecimal(1)).toBe("1.00");
    expect(montoDecimal(0.1 + 0.2)).toBe("0.30");
  });

  it("arma la cotización desde el preview con origen belo e idExterno", () => {
    const { cotizacion, tasaCambio } = cotizacionDesdePreview(
      { id: "uuid-preview-1", price: "0.99", fee: "0.01", expiresAt: "2026-11-28T15:00:30.000Z" },
      { propuestaId: "prop-1", destino: "Conversión a USDC", monto: 1, moneda: "USD" },
      "http://localhost:3000",
      AHORA,
    );
    expect(cotizacion).toMatchObject({ id: "belo-uuid-preview-1", origen: "belo", idExterno: "uuid-preview-1", comision: 0.01, estado: "pendiente", approvalUrl: "http://localhost:3000/aprobar/belo-uuid-preview-1" });
    expect(tasaCambio).toBe(0.99);
  });

  it("detecta el link de aprobación de Belo solo si es https", () => {
    expect(linkDeAprobacion({ status: "awaiting_approval", approval: { url: "https://belo.app/aprobar/abc" } })).toBe("https://belo.app/aprobar/abc");
    expect(linkDeAprobacion({ status: "awaiting_approval" })).toBeNull();
    expect(linkDeAprobacion({ approvalUrl: "javascript:alert(1)" })).toBeNull();
  });

  it("deduce el tipo de dirección del destino", () => {
    expect(tipoDireccion("demo@ejemplo.com")).toBe("EMAIL");
    expect(tipoDireccion("0000003100000000000001")).toBe("CVU");
    expect(tipoDireccion("mi.alias.demo")).toBe("ALIAS");
    expect(tipoDireccion("demotag")).toBe("BELOTAG");
  });

  it("extrae el JSON del resultado MCP y propaga errores de herramienta", () => {
    expect(contenidoDeResultado({ content: [{ type: "text", text: '{"a":1}' }] })).toEqual({ a: 1 });
    expect(contenidoDeResultado({ structuredContent: { b: 2 }, content: [] })).toEqual({ b: 2 });
    expect(() => contenidoDeResultado({ isError: true, content: [{ type: "text", text: "No tenés permisos" }] })).toThrow("No tenés permisos");
  });

  it("traduce errores a códigos del contrato", () => {
    expect(traducirError(new Error("HTTP 429 Too Many Requests")).code).toBe("BELO_RATE_LIMIT");
    expect(traducirError(new Error("No tenés permisos para swaps:execute")).code).toBe("BELO_SIN_PERMISO");
    expect(traducirError(new Error("401 Unauthorized")).code).toBe("BELO_NO_CONECTADO");
  });
});

describe("tope de dinero real", () => {
  it("rechaza montos por encima de BELO_MONTO_MAX_REAL (por defecto USD 5)", () => {
    expect(() => verificarTopeReal(5, "USD")).not.toThrow();
    expect(() => verificarTopeReal(5.01, "USD")).toThrow(BeloError);
    process.env.BELO_MONTO_MAX_REAL = "1";
    try {
      verificarTopeReal(2, "USDC");
      expect.unreachable();
    } catch (error) {
      expect((error as BeloError).code).toBe("MONTO_SUPERA_TOPE_REAL");
    }
  });

  it("no llama a Belo si la conversión supera el tope", async () => {
    const { llamador, llamadas } = llamadorFalso({});
    const adapter = await crearAdapterReal({ llamador, ahora: () => AHORA });
    await expect(adapter.cotizarConversion({ monto: 180, monedaOrigen: "USD", monedaDestino: "USDC", propuestaId: "p" })).rejects.toMatchObject({ code: "MONTO_SUPERA_TOPE_REAL" });
    expect(llamadas).toHaveLength(0);
  });
});

describe("adapter real con MCP falso", () => {
  it("cotiza, reutiliza el precio hasta expiresAt, pide aprobación y consulta el estado", async () => {
    let estado = { status: "awaiting_approval", approval: { status: "awaiting" } } as Record<string, unknown>;
    const { llamador, llamadas } = llamadorFalso({
      belo_preview_swap: { id: "11111111-1111-4111-8111-111111111111", price: "0.99", fee: "0.01", expiresAt: "2026-11-28T15:10:00.000Z" },
      belo_confirm_swap: { status: "awaiting_approval", approvalExpiresAt: "2026-11-28T15:15:00.000Z" },
      belo_get_transaction: () => ({ id: "11111111-1111-4111-8111-111111111111", ...estado }),
    });
    const adapter = await crearAdapterReal({ llamador, ahora: () => AHORA, baseUrl: "http://localhost:3000" });
    const req = { monto: 1, monedaOrigen: "USD" as const, monedaDestino: "USDC" as const, propuestaId: "prop-real-1" };

    const primera = await adapter.cotizarConversion(req);
    const segunda = await adapter.cotizarConversion(req);
    expect(segunda.cotizacion.id).toBe(primera.cotizacion.id);
    expect(llamadas.filter((l) => l.herramienta === "belo_preview_swap")).toHaveLength(1);
    expect(llamadas[0].argumentos).toEqual({ pairCode: "USDC/USDT", type: "BUY", quoteAmount: "1.00", quoteCurrency: "USDT" });

    const pedida = await adapter.pedirAprobacion(primera.cotizacion.id);
    expect(pedida.approvalUrl).toBe("http://localhost:3000/aprobar/belo-11111111-1111-4111-8111-111111111111");
    expect(llamadas.find((l) => l.herramienta === "belo_confirm_swap")?.argumentos).toEqual({ transactionId: "11111111-1111-4111-8111-111111111111", waitForApproval: false });

    expect((await adapter.estadoCotizacion(primera.cotizacion.id)).estado).toBe("pendiente");
    estado = { status: "success", approval: { status: "approved" } };
    const final = await adapter.estadoCotizacion(primera.cotizacion.id);
    expect(final).toMatchObject({ estado: "ejecutada", propuestaId: "prop-real-1", origen: "belo" });
  });

  it("no pide aprobación de una cotización vencida", async () => {
    const { llamador, llamadas } = llamadorFalso({
      belo_preview_swap: { id: "22222222-2222-4222-8222-222222222222", fee: "0", expiresAt: "2026-11-28T14:59:00.000Z" },
    });
    const adapter = await crearAdapterReal({ llamador, ahora: () => AHORA });
    const { cotizacion } = await adapter.cotizarConversion({ monto: 1, monedaOrigen: "USD", monedaDestino: "USDC", propuestaId: "p2" });
    await expect(adapter.pedirAprobacion(cotizacion.id)).rejects.toMatchObject({ code: "COTIZACION_EXPIRADA" });
    expect(llamadas.some((l) => l.herramienta === "belo_confirm_swap")).toBe(false);
  });

  it("sin sesión ni llamador responde BELO_NO_CONECTADO", async () => {
    await expect(crearAdapterReal({ request: new Request("http://localhost:3000/api/x") })).rejects.toMatchObject({ code: "BELO_NO_CONECTADO" });
  });
});

describe("sesión cifrada", () => {
  it("cifra y descifra; un valor alterado no se acepta", () => {
    const valor = cifrar("hola");
    expect(descifrar(valor)).toBe("hola");
    expect(descifrar(valor.slice(0, -2) + "xx")).toBeNull();
  });

  it("la cookie no contiene tokens en claro y restaura la sesión", () => {
    const sesion = nuevaSesion("http://localhost:3000/api/belo/oauth/callback");
    sesion.tokens = { access_token: "token-de-prueba-secreto", token_type: "Bearer" };
    const cookie = valorCookie(sesion);
    expect(cookie).not.toContain("token-de-prueba-secreto");
    globalThis.__beloSesiones?.delete(sesion.sid);
    expect(sesionDesdeCookie(cookie)?.tokens?.access_token).toBe("token-de-prueba-secreto");
  });
});
