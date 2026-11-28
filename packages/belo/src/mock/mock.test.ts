import { beforeEach, describe, expect, it } from "vitest";

import { BeloError } from "../adapter";
import { crearAdapterMock, reiniciarMock } from "./index";

let reloj = new Date("2026-11-28T15:00:00.000Z");
const adapter = () => crearAdapterMock({ ahora: () => reloj, baseUrl: "http://localhost:3000" });
const minutos = (n: number) => {
  reloj = new Date(reloj.getTime() + n * 60_000);
};

async function codigo(promesa: Promise<unknown>) {
  try {
    await promesa;
    return "OK";
  } catch (error) {
    return error instanceof BeloError ? error.code : String(error);
  }
}

beforeEach(() => {
  reiniciarMock();
  reloj = new Date("2026-11-28T15:00:00.000Z");
});

describe("Belo Mock", () => {
  it("cotiza con approvalUrl de un uso y vencimiento a 15 minutos", async () => {
    const { cotizacion, tasaCambio } = await adapter().cotizarConversion({ monto: 180, monedaOrigen: "USD", monedaDestino: "USDC", propuestaId: "p1" });
    expect(tasaCambio).toBe(1);
    expect(cotizacion.estado).toBe("pendiente");
    expect(cotizacion.approvalUrl).toBe(`http://localhost:3000/aprobar/${cotizacion.id}`);
    expect(new Date(cotizacion.expiraEn).getTime() - reloj.getTime()).toBe(15 * 60_000);
    expect(cotizacion.comision).toBe(1.8);
  });

  it("no ejecuta sin confirmación", async () => {
    const { cotizacion } = await adapter().cotizarConversion({ monto: 50, monedaOrigen: "USD", monedaDestino: "USDC", propuestaId: "p1" });
    expect(await codigo(adapter().aprobarTransaccion({ cotizacionId: cotizacion.id, aprobadoPor: "yo" }))).toBe("COTIZACION_NO_CONFIRMADA");
  });

  it("ejecuta una vez, mueve saldo y no permite la doble ejecución", async () => {
    const a = adapter();
    const usdAntes = (await a.saldos()).find((s) => s.moneda === "USD")!.disponible;
    const { cotizacion } = await a.cotizarConversion({ monto: 50, monedaOrigen: "USD", monedaDestino: "USDC", propuestaId: "p1" });
    await a.responder(cotizacion.id, "confirmar");
    const { movimiento, cotizacion: ejecutada } = await a.aprobarTransaccion({ cotizacionId: cotizacion.id, aprobadoPor: "yo" });
    expect(ejecutada.estado).toBe("ejecutada");
    expect(movimiento.propuestaId).toBe("p1");
    expect((await a.saldos()).find((s) => s.moneda === "USD")!.disponible).toBeCloseTo(usdAntes - 50);
    expect(await codigo(a.aprobarTransaccion({ cotizacionId: cotizacion.id, aprobadoPor: "yo" }))).toBe("COTIZACION_YA_EJECUTADA");
  });

  it("una cotización vencida no se confirma ni se ejecuta", async () => {
    const a = adapter();
    const { cotizacion } = await a.cotizarConversion({ monto: 50, monedaOrigen: "USD", monedaDestino: "USDC", propuestaId: "p1" });
    await a.responder(cotizacion.id, "confirmar");
    minutos(16);
    expect((await a.estadoCotizacion(cotizacion.id)).estado).toBe("expirada");
    expect(await codigo(a.aprobarTransaccion({ cotizacionId: cotizacion.id, aprobadoPor: "yo" }))).toBe("COTIZACION_EXPIRADA");
    expect(await codigo(a.responder(cotizacion.id, "confirmar"))).toBe("COTIZACION_EXPIRADA");
  });

  it("rechazada no se ejecuta", async () => {
    const a = adapter();
    const cot = await a.cotizarTransferencia({ destino: "Alquiler cowork", monto: 20, moneda: "USD", propuestaId: "p2" });
    await a.responder(cot.id, "rechazar");
    expect(await codigo(a.aprobarTransaccion({ cotizacionId: cot.id, aprobadoPor: "yo" }))).toBe("COTIZACION_NO_CONFIRMADA");
  });

  it("la reevaluación final puede frenar justo antes de mover dinero", async () => {
    const a = adapter();
    const { cotizacion } = await a.cotizarConversion({ monto: 50, monedaOrigen: "USD", monedaDestino: "USDC", propuestaId: "p1" });
    await a.responder(cotizacion.id, "confirmar");
    expect(await codigo(a.aprobarTransaccion({ cotizacionId: cotizacion.id, aprobadoPor: "yo" }, () => false))).toBe("REGLA_REEVALUADA_BLOQUEA");
    expect((await a.estadoCotizacion(cotizacion.id)).estado).toBe("confirmada");
  });

  it("cotización inexistente", async () => {
    expect(await codigo(adapter().estadoCotizacion("cot-nada"))).toBe("COTIZACION_NO_ENCONTRADA");
  });
});
