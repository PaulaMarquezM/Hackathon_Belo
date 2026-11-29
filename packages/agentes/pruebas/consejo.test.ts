import { beforeEach, describe, expect, it, vi } from "vitest";
import { propuestaSchema } from "../../../apps/web/lib/contrato/schemas";
import type { Regla } from "../../../apps/web/lib/contrato/types";
import { convocarConsejo, deliberar } from "../consejo";
import { datosSeed, ingresoSeed } from "../fixtures";

vi.mock("server-only", () => ({}));
beforeEach(() => vi.stubEnv("OPENAI_API_KEY", ""));

const conTope = (monto: number) =>
  datosSeed.reglas.map((r) =>
    r.tipo === "tope_suscripciones_mes" ? ({ ...r, parametros: { ...r.parametros, monto } } as Regla) : r,
  );
// El seed lleva USD 112 en suscripciones con tope de USD 100: Suscripciones pide apartar USD 12.
const sinDuplicados = { ...datosSeed, alertas: datosSeed.alertas.filter((a) => a.tipo !== "duplicado") };
const sinConflictos = { ...sinDuplicados, reglas: conTope(500) };

describe("consejo de agentes", () => {
  it("consulta a los cuatro especialistas", () => {
    const { opiniones } = deliberar(ingresoSeed, datosSeed);
    expect(opiniones.map((o) => o.agente)).toEqual(["ahorro_inversion", "seguridad", "suscripciones", "analista"]);
    expect(opiniones.every((o) => o.texto.length > 0 && o.texto.length <= 500)).toBe(true);
  });

  it("Seguridad aparta el cobro doble y el orquestador lo descuenta del excedente", () => {
    const consejo = deliberar(ingresoSeed, datosSeed);
    const seguridad = consejo.opiniones.find((o) => o.agente === "seguridad")!;
    expect(seguridad.postura).toBe("pide_reservar");
    expect(seguridad.reservaUsd).toBe(64.3);
    expect(consejo.montoInicialUsd).toBe(180);
    expect(consejo.opiniones.find((o) => o.agente === "suscripciones")!.reservaUsd).toBe(12);
    expect(consejo.montoFinalUsd).toBe(103.7);
    expect(consejo.veredicto).toContain("Seguridad y Suscripciones pidieron apartar plata");
    expect(consejo.plan.at(-1)!.texto).toContain("USD 103,70");
  });

  it("sin conflictos, los agentes coinciden en el monto de Ahorro", () => {
    const consejo = deliberar(ingresoSeed, sinConflictos);
    expect(consejo.montoFinalUsd).toBe(180);
    expect(consejo.veredicto).toContain("coinciden");
  });

  it("el exceso de suscripciones también se aparta", () => {
    const consejo = deliberar(ingresoSeed, { ...sinDuplicados, reglas: conTope(80) });
    const subs = consejo.opiniones.find((o) => o.agente === "suscripciones")!;
    expect(subs.postura).toBe("pide_reservar");
    expect(subs.reservaUsd).toBe(32);
    expect(consejo.montoFinalUsd).toBe(148);
  });

  it("las reservas nunca dejan el monto en negativo", () => {
    const alertas = datosSeed.alertas.map((a) => a);
    const movimientos = datosSeed.movimientos.map((m) =>
      alertas.some((a) => a.tipo === "duplicado" && a.movimientoId === m.id) ? { ...m, monto: 5000 } : m,
    );
    const consejo = deliberar(ingresoSeed, { ...datosSeed, movimientos });
    expect(consejo.montoFinalUsd).toBe(0);
    expect(consejo.veredicto).toContain("no se convierte nada");
  });

  it("sin USDC autorizado no hay propuesta, pero el resto opina igual", async () => {
    const reglas = datosSeed.reglas.filter((r) => r.tipo !== "inversion_autorizada");
    const consejo = await convocarConsejo(ingresoSeed, { ...datosSeed, reglas }, "s");
    expect(consejo.propuesta).toBeUndefined();
    expect(consejo.opiniones[0].postura).toBe("sin_novedad");
    expect(consejo.opiniones).toHaveLength(4);
  });

  it("devuelve una propuesta válida por el monto que decidió el consejo", async () => {
    const consejo = await convocarConsejo(ingresoSeed, datosSeed, "s");
    expect(propuestaSchema.parse(consejo.propuesta)).toMatchObject({
      tipo: "conversion",
      destino: "USDC",
      monto: 103.7,
      agente: "ahorro_inversion",
      estado: "pendiente_evaluacion",
    });
  });
});
