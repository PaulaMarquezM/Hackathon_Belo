import { describe, expect, it } from "vitest";

import { evaluar } from "@belo/motor";
import { seedMovimientos, seedReglas } from "@belo/belo/seed";
import type { Movimiento, Propuesta, Regla } from "@/lib/contrato/types";

import { cambiarConfianza, comerciosDeConfianza, sugerirConfianza } from "./index";

const reglas = [...seedReglas] as Regla[];
const movimientos = [...seedMovimientos] as Movimiento[];

function pago(destino: string, monto: number): Propuesta {
  return {
    id: "00000000-0000-4000-8000-0000000000aa",
    tipo: "pago",
    destino,
    monto,
    moneda: "USD",
    motivo: "Pago mensual",
    agente: "orquestador",
    creadaEn: "2026-11-28T12:00:00.000Z",
    estado: "pendiente_evaluacion",
  };
}

describe("permisos que se ganan", () => {
  it("sugiere un comercio que te preguntó varias veces solo por el monto y siempre pagaste", () => {
    const sugerencias = sugerirConfianza(reglas, movimientos);
    const cowork = sugerencias.find((s) => s.destino === "Alquiler cowork");
    expect(cowork).toMatchObject({ monto: 220, veces: 3, moneda: "USD" });
    // Un comercio nuevo o un duplicado no se "gana": no aparecen.
    expect(sugerencias.map((s) => s.destino)).not.toContain("Tienda Nueva SRL");
    expect(sugerencias.map((s) => s.destino)).not.toContain("Supermercado Día");
  });

  it("con tu OK, ese comercio se paga directo hasta el monto y no más", () => {
    const conConfianza = cambiarConfianza(reglas, "Alquiler cowork", 220);
    const historial = movimientos;
    expect(evaluar(pago("Alquiler cowork", 220), reglas, historial).decision).toBe("preguntar");
    expect(evaluar(pago("Alquiler cowork", 220), conConfianza, historial).decision).toBe("permitir");
    expect(evaluar(pago("Alquiler cowork", 250), conConfianza, historial).decision).toBe("preguntar");
    expect(comerciosDeConfianza(conConfianza)).toEqual([{ destino: "Alquiler cowork", monto: 220 }]);
    expect(sugerirConfianza(conConfianza, movimientos).map((s) => s.destino)).not.toContain("Alquiler cowork");
  });

  it("la confianza no pasa a otro comercio ni a una imitación", () => {
    const conConfianza = cambiarConfianza(reglas, "Alquiler cowork", 220);
    expect(evaluar(pago("Otro proveedor", 220), conConfianza, movimientos).decision).not.toBe("permitir");
    expect(evaluar(pago("Alquiler c0work", 220), conConfianza, movimientos).decision).not.toBe("permitir");
  });

  it("quitar la confianza vuelve a preguntar", () => {
    const sinConfianza = cambiarConfianza(cambiarConfianza(reglas, "Alquiler cowork", 220), "Alquiler cowork", null);
    expect(comerciosDeConfianza(sinConfianza)).toEqual([]);
    expect(sinConfianza.every((r) => !("confianza" in r.parametros))).toBe(true);
  });
});
