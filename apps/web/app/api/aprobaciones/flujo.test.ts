import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { evaluarMotor } = vi.hoisted(() => ({ evaluarMotor: vi.fn() }));

vi.mock("@belo/motor", async () => {
  const actual = await vi.importActual<typeof import("@belo/motor")>("@belo/motor");
  return { ...actual, evaluar: evaluarMotor };
});

// Cinturón y tiradores: aun con .env.local presente, esta suite no puede abrir
// una conexión a Supabase ni tocar la propuesta demo compartida.
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => {
    throw new Error("Supabase está deshabilitado para flujo.test.ts");
  },
}));

import { estadoMock, reiniciarMock } from "@belo/belo";
import { GET as consultarCotizacion } from "@/app/api/aprobaciones/[id]/route";
import { POST as confirmarAprobacion } from "@/app/api/aprobaciones/[id]/confirmar/route";
import { POST as ejecutarAprobacion } from "@/app/api/aprobaciones/[id]/ejecutar/route";
import { POST as iniciarAprobacion } from "@/app/api/aprobaciones/[id]/iniciar/route";
import { crearCotizacionMock, cotizacionExpirada, guardarCotizacionMock } from "@/app/api/aprobaciones/_flow";
import { estadoControlDemo } from "@/app/api/aprobaciones/_state";
import { POST as evaluarPropuesta } from "@/app/api/propuestas/[id]/evaluar/route";
import { mockPropuestaIngreso } from "@/lib/contrato/mocks";
import type { DecisionMotor, Propuesta, ResultadoEvaluacion } from "@/lib/contrato/types";

const estado = estadoControlDemo();
let propuestasPrevias: typeof estado.propuestas;
let decisionesPrevias: typeof estado.decisiones;
let cotizacionesPrevias: typeof estado.cotizaciones;
let aprobadoresPrevios: typeof estado.aprobadores;
let recibosPrevios: typeof estado.recibos;

beforeEach(() => {
  propuestasPrevias = new Map(estado.propuestas);
  decisionesPrevias = new Map(estado.decisiones);
  cotizacionesPrevias = new Map(estado.cotizaciones);
  aprobadoresPrevios = new Map(estado.aprobadores);
  recibosPrevios = new Map(estado.recibos);
  estado.propuestas.clear();
  estado.decisiones.clear();
  estado.cotizaciones.clear();
  estado.aprobadores.clear();
  estado.recibos.clear();
  reiniciarMock();
  // Estas pruebas ejercitan exclusivamente el fallback de Slice 4.
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.stubEnv("BELO_MODE", "mock");
});

afterEach(() => {
  estado.propuestas.clear();
  propuestasPrevias.forEach((valor, id) => estado.propuestas.set(id, valor));
  estado.decisiones.clear();
  decisionesPrevias.forEach((valor, id) => estado.decisiones.set(id, valor));
  estado.cotizaciones.clear();
  cotizacionesPrevias.forEach((valor, id) => estado.cotizaciones.set(id, valor));
  estado.aprobadores.clear();
  aprobadoresPrevios.forEach((valor, id) => estado.aprobadores.set(id, valor));
  estado.recibos.clear();
  recibosPrevios.forEach((valor, id) => estado.recibos.set(id, valor));
  reiniciarMock();
  evaluarMotor.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function contexto(id: string) {
  return { params: Promise.resolve({ id }) };
}

function propuestaDePrueba(id: string): Propuesta {
  return { ...mockPropuestaIngreso, id, estado: "borrador" };
}

function resultadoMotor(decision: DecisionMotor): ResultadoEvaluacion {
  return {
    decision,
    reglasAplicadas: decision === "permitir" ? [] : ["regla-demo-destinatario-nuevo"],
    explicacion: decision === "bloquear" ? "La regla de demo frena esta operación." : "La regla de demo requiere confirmación.",
    evaluadoEn: new Date().toISOString(),
  };
}

function usarMotor(decision: DecisionMotor) {
  evaluarMotor.mockReturnValue(resultadoMotor(decision));
}

async function iniciar(propuesta: Propuesta) {
  const respuesta = await iniciarAprobacion(
    new Request(`http://localhost:3000/api/aprobaciones/${propuesta.id}/iniciar`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ aprobadoPor: "Persona demo" }),
    }),
    contexto(propuesta.id),
  );
  expect(respuesta.status).toBe(200);
  return (await respuesta.json()) as { cotizacion: { id: string; estado: string; approvalUrl: string } };
}

async function confirmar(cotizacionId: string, accion: "confirmar" | "rechazar") {
  return confirmarAprobacion(
    new Request(`http://localhost:3000/api/aprobaciones/${cotizacionId}/confirmar`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ accion, aprobadoPor: "Persona demo" }),
    }),
    contexto(cotizacionId),
  );
}

async function ejecutar(cotizacionId: string) {
  return ejecutarAprobacion(
    new Request(`http://localhost:3000/api/aprobaciones/${cotizacionId}/ejecutar`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ aprobadoPor: "Persona demo" }),
    }),
    contexto(cotizacionId),
  );
}

describe("flujo de cotización mock", () => {
  it("genera una cotización de un solo uso que vence en 15 minutos", () => {
    const cotizacion = crearCotizacionMock(mockPropuestaIngreso, new Request("http://localhost:3000/api/aprobaciones/demo/iniciar"));

    expect(cotizacion.origen).toBe("mock");
    expect(cotizacion.idExterno).toBeNull();
    expect(cotizacion.estado).toBe("pendiente");
    expect(cotizacion.approvalUrl).toContain(`/aprobar/${cotizacion.id}`);
    expect(new Date(cotizacion.expiraEn).getTime() - new Date(cotizacion.creadaEn).getTime()).toBe(15 * 60 * 1000);
    expect(cotizacionExpirada(cotizacion, new Date(cotizacion.creadaEn))).toBe(false);
  });

  it("reconoce una cotización vencida", () => {
    const cotizacion = crearCotizacionMock(mockPropuestaIngreso, new Request("http://localhost:3000/api/aprobaciones/demo/iniciar"));
    const vencida = { ...cotizacion, expiraEn: "2020-01-01T00:00:00.000Z" };

    expect(cotizacionExpirada(vencida)).toBe(true);
  });

  it("bloquea una evaluación inicial, no cotiza y emite recibo bloqueado", async () => {
    const propuesta = propuestaDePrueba("propuesta-bloqueada");
    estado.propuestas.set(propuesta.id, propuesta);
    usarMotor("bloquear");

    const respuesta = await evaluarPropuesta(
      new Request(`http://localhost:3000/api/propuestas/${propuesta.id}/evaluar`, { method: "POST" }),
      contexto(propuesta.id),
    );
    const cuerpo = (await respuesta.json()) as { decision: { decision: string } };

    expect(respuesta.status).toBe(200);
    expect(cuerpo.decision.decision).toBe("bloquear");
    expect(estado.propuestas.get(propuesta.id)?.estado).toBe("bloqueada");
    expect([...estado.cotizaciones.values()]).toHaveLength(0);
    expect([...estado.recibos.values()]).toEqual(expect.arrayContaining([expect.objectContaining({ propuestaId: propuesta.id, estado: "bloqueado" })]));
  });

  it("guarda un recibo rechazado cuando la persona rechaza la cotización", async () => {
    const propuesta = propuestaDePrueba("propuesta-rechazada");
    estado.propuestas.set(propuesta.id, propuesta);
    usarMotor("preguntar");
    const { cotizacion } = await iniciar(propuesta);

    const respuesta = await confirmar(cotizacion.id, "rechazar");

    expect(respuesta.status).toBe(200);
    expect(estado.cotizaciones.get(cotizacion.id)?.estado).toBe("rechazada");
    expect(estado.propuestas.get(propuesta.id)?.estado).toBe("rechazada");
    expect([...estado.recibos.values()]).toEqual(expect.arrayContaining([expect.objectContaining({ propuestaId: propuesta.id, estado: "rechazado", aprobadoPor: "Persona demo" })]));
  });

  it("completa iniciar, confirmar, reevaluar y ejecutar con recibo ejecutado", async () => {
    const propuesta = propuestaDePrueba("propuesta-ejecutada");
    estado.propuestas.set(propuesta.id, propuesta);
    usarMotor("preguntar");
    const { cotizacion } = await iniciar(propuesta);

    const confirmacion = await confirmar(cotizacion.id, "confirmar");
    expect(confirmacion.status).toBe(200);
    const ejecucion = await ejecutar(cotizacion.id);
    const cuerpo = (await ejecucion.json()) as { recibo: { estado: string; propuestaId: string; aprobadoPor: string | null } };

    expect(ejecucion.status).toBe(200);
    expect(estado.cotizaciones.get(cotizacion.id)?.estado).toBe("ejecutada");
    expect(estado.propuestas.get(propuesta.id)?.estado).toBe("ejecutada");
    expect(cuerpo.recibo).toMatchObject({ estado: "ejecutado", propuestaId: propuesta.id, aprobadoPor: "Persona demo" });
    expect(estado.decisiones.get(propuesta.id)?.reevaluacion).toBe(true);
  });

  it("retoma la misma cotización en dos inicios simultáneos y después de confirmarla", async () => {
    const propuesta = propuestaDePrueba("propuesta-retomada");
    estado.propuestas.set(propuesta.id, propuesta);
    usarMotor("permitir");
    const [primera, segunda] = await Promise.all([iniciar(propuesta), iniciar(propuesta)]);
    expect(segunda.cotizacion.id).toBe(primera.cotizacion.id);
    expect(estadoMock().cotizaciones.size).toBe(1);
    expect((await confirmar(primera.cotizacion.id, "confirmar")).status).toBe(200);
    expect((await iniciar(propuesta)).cotizacion).toMatchObject({ id: primera.cotizacion.id, estado: "confirmada" });
  });

  it("retoma una propuesta anterior que únicamente tiene el enlace en el registro del mock", async () => {
    const propuesta = propuestaDePrueba("propuesta-anterior");
    estado.propuestas.set(propuesta.id, propuesta);
    usarMotor("permitir");
    const { cotizacion } = await iniciar(propuesta);
    estado.propuestas.set(propuesta.id, { ...propuesta, estado: "cotizada" });
    expect((await iniciar(propuesta)).cotizacion.id).toBe(cotizacion.id);
  });

  it("una cotización perdida al reiniciar el mock requiere una confirmación nueva", async () => {
    const propuesta = propuestaDePrueba("propuesta-reinicio");
    estado.propuestas.set(propuesta.id, propuesta);
    usarMotor("permitir");
    const anterior = await iniciar(propuesta);
    reiniciarMock();
    estado.cotizaciones.clear();
    const nueva = await iniciar(propuesta);
    expect(nueva.cotizacion.id).not.toBe(anterior.cotizacion.id);
    expect(nueva.cotizacion.estado).toBe("pendiente");
    expect((await ejecutar(nueva.cotizacion.id)).status).toBe(409);
  });

  it("bloquea una segunda confirmación y una segunda ejecución del mismo token", async () => {
    const propuesta = propuestaDePrueba("propuesta-token-unico");
    estado.propuestas.set(propuesta.id, propuesta);
    usarMotor("preguntar");
    const { cotizacion } = await iniciar(propuesta);

    expect((await confirmar(cotizacion.id, "confirmar")).status).toBe(200);
    const segundaConfirmacion = await confirmar(cotizacion.id, "confirmar");
    expect(segundaConfirmacion.status).toBe(409);
    expect((await segundaConfirmacion.json()).code).toBe("COTIZACION_YA_EJECUTADA");

    expect((await ejecutar(cotizacion.id)).status).toBe(200);
    const segundaEjecucion = await ejecutar(cotizacion.id);
    expect(segundaEjecucion.status).toBe(409);
    expect((await segundaEjecucion.json()).code).toBe("COTIZACION_NO_CONFIRMADA");
  });

  it("expira antes de confirmar y emite el recibo expirado", async () => {
    const propuesta = propuestaDePrueba("propuesta-expirada-al-confirmar");
    estado.propuestas.set(propuesta.id, propuesta);
    usarMotor("preguntar");
    const { cotizacion } = await iniciar(propuesta);
    estadoMock().cotizaciones.set(cotizacion.id, {
      ...estadoMock().cotizaciones.get(cotizacion.id)!,
      expiraEn: "2020-01-01T00:00:00.000Z",
    });

    const respuesta = await confirmar(cotizacion.id, "confirmar");

    expect(respuesta.status).toBe(409);
    expect((await respuesta.json()).code).toBe("COTIZACION_EXPIRADA");
    expect(estado.cotizaciones.get(cotizacion.id)?.estado).toBe("expirada");
    expect(estado.propuestas.get(propuesta.id)?.estado).toBe("expirada");
    expect([...estado.recibos.values()]).toEqual(expect.arrayContaining([expect.objectContaining({ propuestaId: propuesta.id, estado: "expirado" })]));
  });

  it("renueva una cotización expirada después de volver a evaluar la propuesta", async () => {
    const propuesta = { ...propuestaDePrueba("propuesta-renovacion-expirada"), estado: "expirada" as const };
    estado.propuestas.set(propuesta.id, propuesta);
    usarMotor("preguntar");
    const request = new Request(`http://localhost:3000/api/aprobaciones/${propuesta.id}/iniciar`);
    const anterior = guardarCotizacionMock({
      ...crearCotizacionMock(propuesta, request),
      estado: "expirada",
      expiraEn: "2020-01-01T00:00:00.000Z",
    });

    const evaluacion = await evaluarPropuesta(
      new Request(`http://localhost:3000/api/propuestas/${propuesta.id}/evaluar`, { method: "POST" }),
      contexto(propuesta.id),
    );
    expect(evaluacion.status).toBe(200);
    expect((await evaluacion.json()).propuesta.estado).toBe("requiere_revision");

    const { cotizacion } = await iniciar({ ...propuesta, estado: "requiere_revision" });

    expect(cotizacion.id).not.toBe(anterior.id);
    expect(cotizacion.estado).toBe("pendiente");
    expect(cotizacion.approvalUrl).toContain(`/aprobar/${cotizacion.id}`);
    expect(estado.cotizaciones.get(anterior.id)?.estado).toBe("expirada");
    expect(estado.propuestas.get(propuesta.id)?.estado).toBe("cotizada");
    expect(estado.decisiones.get(propuesta.id)?.reevaluacion).toBe(true);
    const tokenAnterior = await consultarCotizacion(new Request(request.url), contexto(anterior.id));
    expect(tokenAnterior.status).toBe(409);
    expect(estado.propuestas.get(propuesta.id)?.estado).toBe("cotizada");
  });
});
