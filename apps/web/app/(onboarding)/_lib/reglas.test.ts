import { describe, expect, it } from "vitest";

import { mockBorradorReglas, mockDilemas, mockRespuestasPorDefecto } from "@/lib/contrato/mocks";
import { borradorReglasSchema, reglaSchema } from "@/lib/contrato/schemas";
import type { Regla, RespuestaDilema } from "@/lib/contrato/types";

import { conParametro, ID_REGLA, opcionesRapidas, parametroEditable, proponerReglasDeterminista, resumirPerfil } from "./reglas";

const AHORA = new Date("2026-11-28T15:00:00.000Z");
const responder = (elegidas: Record<string, string>): RespuestaDilema[] =>
  mockDilemas.map((d) => ({ dilemaId: d.id, opcionId: elegidas[d.id] ?? d.opciones[0].id }));

describe("proponerReglasDeterminista", () => {
  it("con las respuestas recomendadas arma las 7 reglas del borrador de ejemplo", () => {
    const borrador = proponerReglasDeterminista(mockRespuestasPorDefecto, mockDilemas, AHORA);
    const resumen = (reglas: Regla[]) => reglas.map(({ id, tipo, parametros, origenDilemaId }) => ({ id, tipo, parametros, origenDilemaId }));
    expect(resumen(borrador.reglas)).toEqual(resumen(mockBorradorReglas.reglas as Regla[]));
    expect(borradorReglasSchema.safeParse(borrador).success).toBe(true);
  });

  it("nunca activa una regla: todo sale en borrador", () => {
    const { reglas } = proponerReglasDeterminista(mockRespuestasPorDefecto, mockDilemas, AHORA);
    expect(reglas.every((r) => r.activa === false)).toBe(true);
  });

  it("cada opción de cada dilema produce solo reglas válidas del catálogo cerrado", () => {
    for (const dilema of mockDilemas) {
      for (const opcion of dilema.opciones) {
        const { reglas, explicaciones } = proponerReglasDeterminista(responder({ [dilema.id]: opcion.id }), mockDilemas, AHORA);
        for (const regla of reglas) expect(reglaSchema.safeParse(regla).success, `${dilema.id}/${opcion.id}`).toBe(true);
        expect(new Set(reglas.map((r) => r.id)).size, "sin ids repetidos").toBe(reglas.length);
        expect(explicaciones).toHaveLength(reglas.length);
      }
    }
  });

  it("las opciones sin límite no agregan regla", () => {
    const { reglas } = proponerReglasDeterminista(
      responder({ "dilema-misma-persona": "diario-sin-tope", "dilema-comercio-nuevo": "nuevo-pagar", "dilema-subida-precio": "subida-pagar", "dilema-tope-suscripciones": "tope-sin" }),
      mockDilemas,
      AHORA,
    );
    expect(reglas.map((r) => r.tipo).sort()).toEqual(["inversion_autorizada", "max_por_pago", "saldo_minimo"]);
  });

  it("ignora dilemas u opciones que no existen en vez de inventar reglas", () => {
    const { reglas } = proponerReglasDeterminista(
      [
        { dilemaId: "dilema-inventado", opcionId: "x" },
        { dilemaId: "dilema-pago-grande", opcionId: "hasta-1-millon" },
      ],
      mockDilemas,
      AHORA,
    );
    expect(reglas).toEqual([]);
  });

  it("usa un id fijo por tipo de regla", () => {
    const { reglas } = proponerReglasDeterminista(mockRespuestasPorDefecto, mockDilemas, AHORA);
    for (const regla of reglas) expect(regla.id).toBe(ID_REGLA[regla.tipo]);
  });
});

describe("ajuste de parámetros", () => {
  const [pagoGrande] = mockBorradorReglas.reglas as Regla[];

  it("conParametro devuelve una regla nueva sin tocar la original", () => {
    const cambiada = conParametro(pagoGrande, "monto", 300);
    expect(cambiada.parametros).toMatchObject({ monto: 300, moneda: "USD" });
    expect(pagoGrande.parametros).toMatchObject({ monto: 100 });
  });

  it("los valores rápidos están dentro del rango permitido y siguen siendo reglas válidas", () => {
    for (const regla of mockBorradorReglas.reglas as Regla[]) {
      const editable = parametroEditable(regla);
      for (const valor of opcionesRapidas(regla)) {
        expect(editable).not.toBeNull();
        expect(valor).toBeGreaterThanOrEqual(editable!.min);
        expect(valor).toBeLessThanOrEqual(editable!.max);
        expect(reglaSchema.safeParse(conParametro(regla, editable!.clave, valor)).success, `${regla.tipo}=${valor}`).toBe(true);
      }
    }
  });
});

describe("resumirPerfil", () => {
  it("resume el perfil recomendado en una frase", () => {
    expect(resumirPerfil(mockBorradorReglas.reglas as Regla[])).toBe(
      "Pago solo hasta USD 100, nunca dejo tu saldo bajo USD 500 y solo invierto en USDC.",
    );
  });

  it("menciona la cripto cuando está autorizada", () => {
    const { reglas } = proponerReglasDeterminista(responder({ "dilema-colchon-inversion": "colchon-300-volatil" }), mockDilemas, AHORA);
    expect(resumirPerfil(reglas)).toContain("hasta 10% en cripto");
  });

  it("sin reglas lo dice claro", () => {
    expect(resumirPerfil([])).toBe("Sin reglas: todo te lo pregunto.");
  });
});
