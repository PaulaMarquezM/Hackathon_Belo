import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  alertaSeguridadSchema,
  chatResponseSchema,
  propuestaSchema,
  resumenResponseSchema,
} from "../../../apps/web/lib/contrato/schemas";
import {
  calcularRepartoIngreso,
  calcularResumen,
  detectarSuscripciones,
  propuestaDeIngreso,
} from "../calculos";
import {
  datosDemo,
  ingresoDemo,
  mockAlertaDuplicado,
  mockPropuestaIngreso,
  mockRespuestaChat,
  mockResumen,
} from "../fixtures";
import { orquestar } from "../orquestar";

vi.mock("server-only", () => ({}));
beforeEach(() => vi.stubEnv("ANTHROPIC_API_KEY", ""));

describe("foto de operaciones", () => {
  it("publica los cuatro fixtures con la forma del contrato", () => {
    expect(resumenResponseSchema.parse(mockResumen)).toMatchObject({ gastoSemanal: 98, suscripciones: 112 });
    expect(propuestaSchema.parse(mockPropuestaIngreso)).toMatchObject({
      id: "prop-demo-usdc-001",
      monto: 180,
    });
    expect(alertaSeguridadSchema.parse(mockAlertaDuplicado).tipo).toBe("duplicado");
    expect(chatResponseSchema.parse(mockRespuestaChat).fuentes).toHaveLength(5);
    expect(mockRespuestaChat.respuesta).toMatch(/USD 98 y ARS 1\.?200/);
  });

  it("compara los cargos del mes por comercio y moneda sin depender del orden", () => {
    const datos = { ...datosDemo, movimientos: [...datosDemo.movimientos].reverse() };
    expect(detectarSuscripciones(datos)).toMatchObject({
      monto: 112,
      tope: 100,
      exceso: 12,
      aumentos: [{ porcentaje: 20, actual: { destino: "Netflix" } }],
    });
  });

  it("respeta el corte y el límite de siete días UTC", () => {
    const pago = datosDemo.movimientos[0];
    const movimientos = ["2026-11-21T23:59:59Z", "2026-11-22T00:00:00Z", "2026-11-28T16:00:01Z"].map(
      (fecha) => ({ ...pago, fecha, monto: 9 }),
    );
    expect(calcularResumen({ ...datosDemo, movimientos }).gastoSemanal).toBe(9);
  });

  it("reserva impuestos, fijos y el piso antes de calcular el excedente", () => {
    expect(calcularRepartoIngreso(ingresoDemo, datosDemo)).toMatchObject({
      impuestos: 160,
      gastosFijos: 260,
      colchon: 200,
      excedente: 180,
      costoUsd: 1.78,
      spreadPorcentaje: 1,
      rendimientoUsdc: 5.35,
    });
    const tasas = [{ ...datosDemo.tasas[0], tasaAnualReferencia: 5 }];
    expect(calcularRepartoIngreso(ingresoDemo, { ...datosDemo, tasas })?.rendimientoUsdc).toBe(8.91);
  });

  it("una autorización ausente o inactiva nunca crea una propuesta", () => {
    expect(propuestaDeIngreso(ingresoDemo, { ...datosDemo, reglas: [] })).toBeUndefined();
    expect(
      propuestaDeIngreso(ingresoDemo, {
        ...datosDemo,
        reglas: datosDemo.reglas.map((r) => ({ ...r, activa: false })),
      }),
    ).toBeUndefined();
    expect(propuestaDeIngreso(ingresoDemo, { ...datosDemo, saldos: [] })).toBeUndefined();
  });

  it("no asigna gastos ni reservas por encima del saldo restante", () => {
    const saldos = [{ moneda: "USD" as const, disponible: 100 }];
    expect(calcularRepartoIngreso(ingresoDemo, { ...datosDemo, saldos })).toMatchObject({
      impuestos: 100,
      gastosFijos: 0,
      colchon: 0,
      yaUtilizado: 700,
      excedente: 0,
    });
  });

  it("un pago posterior reduce lo disponible para el ingreso", () => {
    const saldos = [{ moneda: "USD" as const, disponible: 700 }];
    expect(calcularRepartoIngreso(ingresoDemo, { ...datosDemo, saldos })).toMatchObject({
      excedente: 80,
      colchon: 200,
      yaUtilizado: 100,
    });
  });
});

describe("orquestador sin proveedor", () => {
  it.each([
    ["¿Cuánto gasté esta semana?", "analista", "USD 98", "mov-cafe-1"],
    ["¿Cuánto llevo en suscripciones?", "suscripciones", "USD 112", "mov-netflix-oct"],
    ["¿Cuál fue mi mayor gasto?", "analista", "USD 38", "mov-libreria"],
    ["¿Cuánto recibí?", "analista", "USD 800", ingresoDemo.id],
    ["¿Qué comercios son nuevos?", "seguridad", "Librería Sur", "mov-libreria"],
  ])("%s", async (mensaje, agente, hecho, fuente) => {
    const respuesta = await orquestar({ mensaje }, datosDemo, "prueba");
    expect(respuesta.agente).toBe(agente);
    expect(respuesta.respuesta).toContain(hecho);
    expect(respuesta.fuentes).toContain(fuente);
  });

  it("una consulta en ARS usa solo los pagos y las fuentes de esa moneda", async () => {
    const r = await orquestar({ mensaje: "¿Cuánto gasté esta semana en ARS?" }, datosDemo, "prueba");
    expect(r.respuesta).toMatch(/ARS 1\.?200/);
    expect(r.respuesta).not.toContain("USD");
    expect(r.fuentes).toEqual(["mov-transporte"]);
  });

  it("dos entregas del mismo evento devuelven el mismo borrador y conservan los saldos", async () => {
    const original = structuredClone(datosDemo);
    const evento = { tipo: "ingreso", movimientoId: ingresoDemo.id };
    const primero = await orquestar({ evento }, datosDemo, "prueba");
    expect((await orquestar({ evento }, datosDemo, "prueba")).propuesta).toEqual(primero.propuesta);
    expect(primero.propuesta).toMatchObject({
      estado: "pendiente_evaluacion",
      monto: 180,
      metadata: { monedaDestino: "USDC" },
    });
    expect(datosDemo).toEqual(original);
  });

  it("prioriza la detección del motor y permite proponer congelar la tarjeta", async () => {
    const datos = { ...datosDemo, alertas: [{ ...mockAlertaDuplicado, movimientoId: "mov-netflix-nov" }] };
    const resultado = await orquestar(
      { evento: { tipo: "cobro", movimientoId: "mov-netflix-nov" } },
      datos,
      "prueba",
    );
    expect(resultado).toMatchObject({
      agente: "seguridad",
      alerta: { tipo: "duplicado" },
      propuesta: { tipo: "congelar_tarjeta", estado: "pendiente_evaluacion", monto: 12 },
    });
  });

  it("conserva el borrador de seguridad recibido y no reabre una propuesta finalizada", async () => {
    const evento = { tipo: "cobro", movimientoId: mockAlertaDuplicado.movimientoId };
    const original = (await orquestar({ evento }, datosDemo, "prueba")).propuesta!;
    const propuesta = { ...original, id: "seguridad-del-motor" };
    const datos = { ...datosDemo, alertas: [{ ...mockAlertaDuplicado, propuesta }] };
    expect((await orquestar({ evento }, datos, "prueba")).propuesta?.id).toBe(propuesta.id);
    propuesta.estado = "cancelada";
    expect((await orquestar({ evento }, datos, "prueba")).propuesta).toBeUndefined();
  });

  it("un recurrente sin detección de seguridad muestra su aumento", async () => {
    const resultado = await orquestar(
      { evento: { tipo: "cobro", movimientoId: "mov-netflix-nov" } },
      datosDemo,
      "prueba",
    );
    expect(resultado.agente).toBe("suscripciones");
    expect(resultado.respuesta).toContain("20%");
    expect(resultado.propuesta).toBeUndefined();
  });

  it.each([
    [{}, 400],
    [{ mensaje: "Hola", evento: { tipo: "ingreso", movimientoId: ingresoDemo.id } }, 400],
    [{ evento: { tipo: "cobro", movimientoId: ingresoDemo.id } }, 422],
    [{ evento: { tipo: "ingreso", movimientoId: "ausente" } }, 404],
  ] as const)("rechaza entradas ambiguas o incompatibles", async (entrada, estado) => {
    await expect(orquestar(entrada, datosDemo, "prueba")).rejects.toMatchObject({ estado });
  });
});
