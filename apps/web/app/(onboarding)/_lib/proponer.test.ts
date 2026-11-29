import { describe, expect, it } from "vitest";

import { mockDilemas, mockRespuestasPorDefecto } from "@/lib/contrato/mocks";
import { borradorReglasSchema } from "@/lib/contrato/schemas";
import type { BorradorReglas, Regla } from "@/lib/contrato/types";

import { type GenerarBorrador, proponerBorrador } from "./proponer";
import { proponerReglasDeterminista } from "./reglas";

const AHORA = new Date("2026-11-28T15:00:00.000Z");
const respaldo = proponerReglasDeterminista(mockRespuestasPorDefecto, mockDilemas, AHORA);
const base = { respuestas: mockRespuestasPorDefecto, dilemas: mockDilemas, ahora: AHORA };

const conTextosNuevos = (b: BorradorReglas): BorradorReglas => ({
  reglas: structuredClone(b.reglas),
  explicaciones: b.explicaciones.map((e) => ({ ...e, texto: `Nuevo: ${e.texto}` })),
});
const generarCon = (transformar: (b: BorradorReglas) => BorradorReglas): GenerarBorrador =>
  async ({ respaldo }) => transformar(respaldo);

describe("proponerBorrador", () => {
  it("sin helper usa el mapeo determinista", async () => {
    const { borrador, origen } = await proponerBorrador(base);
    expect(origen).toBe("determinista");
    expect(borrador).toEqual(respaldo);
  });

  it("si el helper devuelve el respaldo (sin clave o salida inválida) no lo cuenta como IA", async () => {
    const { origen } = await proponerBorrador({ ...base, generar: async ({ respaldo }) => respaldo });
    expect(origen).toBe("determinista");
  });

  it("acepta las explicaciones de la IA cuando las reglas no cambian", async () => {
    const { borrador, origen } = await proponerBorrador({ ...base, generar: generarCon(conTextosNuevos) });
    expect(origen).toBe("ia");
    expect(borrador.reglas).toEqual(respaldo.reglas);
    expect(borrador.explicaciones.every((e) => e.texto.startsWith("Nuevo: "))).toBe(true);
    expect(borradorReglasSchema.safeParse(borrador).success).toBe(true);
  });

  it("acepta la IA aunque devuelva los campos de cada regla en otro orden", async () => {
    const desordenar = (r: Regla) => Object.fromEntries(Object.entries(r).reverse()) as Regla;
    const { origen } = await proponerBorrador({
      ...base,
      generar: generarCon((b) => ({ ...conTextosNuevos(b), reglas: b.reglas.map(desordenar) })),
    });
    expect(origen).toBe("ia");
  });

  it("descarta la IA si agrega un campo opcional a una regla", async () => {
    const { origen } = await proponerBorrador({
      ...base,
      generar: generarCon((b) => ({
        ...conTextosNuevos(b),
        reglas: b.reglas.map((r) =>
          r.tipo === "subida_precio" ? ({ ...r, parametros: { ...r.parametros, destino: "*" } } as Regla) : r,
        ),
      })),
    });
    expect(origen).toBe("determinista");
  });

  it("descarta la IA si afloja un límite", async () => {
    const { borrador, origen } = await proponerBorrador({
      ...base,
      generar: generarCon((b) => {
        const nuevo = conTextosNuevos(b);
        nuevo.reglas = nuevo.reglas.map((r) =>
          r.tipo === "max_por_pago" ? ({ ...r, parametros: { ...r.parametros, monto: 5000 } } as Regla) : r,
        );
        return nuevo;
      }),
    });
    expect(origen).toBe("determinista");
    expect(borrador).toEqual(respaldo);
  });

  it("descarta la IA si activa, quita o agrega reglas", async () => {
    const activa = generarCon((b) => ({ ...conTextosNuevos(b), reglas: b.reglas.map((r) => ({ ...r, activa: true }) as Regla) }));
    const quita = generarCon((b) => ({ ...conTextosNuevos(b), reglas: b.reglas.slice(1) }));
    const agrega = generarCon((b) => ({ ...conTextosNuevos(b), reglas: [...b.reglas, { ...b.reglas[0], id: "00000000-0000-4000-8000-000000000099" }] }));
    for (const generar of [activa, quita, agrega]) {
      expect((await proponerBorrador({ ...base, generar })).origen).toBe("determinista");
    }
  });

  it("descarta la IA si le falta la explicación de alguna regla", async () => {
    const generar = generarCon((b) => ({ ...conTextosNuevos(b), explicaciones: conTextosNuevos(b).explicaciones.slice(1) }));
    expect((await proponerBorrador({ ...base, generar })).origen).toBe("determinista");
  });

  it("si el helper falla, cae al mapeo determinista", async () => {
    const { borrador, origen } = await proponerBorrador({ ...base, generar: async () => { throw new Error("timeout"); } });
    expect(origen).toBe("determinista");
    expect(borrador).toEqual(respaldo);
  });

  it("no llama a la IA si no hay reglas que explicar", async () => {
    let llamadas = 0;
    await proponerBorrador({ ...base, respuestas: [], generar: async ({ respaldo }) => { llamadas++; return respaldo; } });
    expect(llamadas).toBe(0);
  });
});
