import { describe, expect, it } from "vitest";

import { POST as evaluarPropuesta } from "@/app/api/propuestas/[id]/evaluar/route";
import { POST as iniciarAprobacion } from "@/app/api/aprobaciones/[id]/iniciar/route";
import { crearCotizacionMock, cotizacionExpirada, guardarCotizacionMock } from "@/app/api/aprobaciones/_flow";
import { estadoControlDemo } from "@/app/api/aprobaciones/_state";
import { mockPropuestaIngreso } from "@/lib/contrato/mocks";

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

  it("renueva una cotización expirada después de volver a evaluar la propuesta", async () => {
    const estado = estadoControlDemo();
    const propuestasPrevias = new Map(estado.propuestas);
    const decisionesPrevias = new Map(estado.decisiones);
    const cotizacionesPrevias = new Map(estado.cotizaciones);
    const aprobadoresPrevios = new Map(estado.aprobadores);
    const propuesta = {
      ...mockPropuestaIngreso,
      id: "propuesta-renovacion-expirada",
      estado: "expirada" as const,
    };
    const request = new Request("http://localhost:3000/api/aprobaciones/propuesta-renovacion-expirada/iniciar");

    try {
      estado.propuestas.set(propuesta.id, propuesta);
      const anterior = guardarCotizacionMock({
        ...crearCotizacionMock(propuesta, request),
        estado: "expirada",
        expiraEn: "2020-01-01T00:00:00.000Z",
      });

      const evaluacion = await evaluarPropuesta(
        new Request(`http://localhost:3000/api/propuestas/${propuesta.id}/evaluar`, { method: "POST" }),
        { params: Promise.resolve({ id: propuesta.id }) },
      );
      expect(evaluacion.status).toBe(200);
      expect((await evaluacion.json()).propuesta.estado).toBe("requiere_revision");

      const inicio = await iniciarAprobacion(
        new Request(`http://localhost:3000/api/aprobaciones/${propuesta.id}/iniciar`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ aprobadoPor: "Persona demo" }),
        }),
        { params: Promise.resolve({ id: propuesta.id }) },
      );
      const cuerpo = (await inicio.json()) as { cotizacion: { id: string; estado: string; approvalUrl: string } };

      expect(inicio.status).toBe(200);
      expect(cuerpo.cotizacion.id).not.toBe(anterior.id);
      expect(cuerpo.cotizacion.estado).toBe("pendiente");
      expect(cuerpo.cotizacion.approvalUrl).toContain(`/aprobar/${cuerpo.cotizacion.id}`);
      expect(estado.cotizaciones.get(anterior.id)?.estado).toBe("expirada");
      expect(estado.propuestas.get(propuesta.id)?.estado).toBe("cotizada");
      expect(estado.decisiones.get(propuesta.id)?.reevaluacion).toBe(true);
    } finally {
      estado.propuestas.clear();
      propuestasPrevias.forEach((valor, id) => estado.propuestas.set(id, valor));
      estado.decisiones.clear();
      decisionesPrevias.forEach((valor, id) => estado.decisiones.set(id, valor));
      estado.cotizaciones.clear();
      cotizacionesPrevias.forEach((valor, id) => estado.cotizaciones.set(id, valor));
      estado.aprobadores.clear();
      aprobadoresPrevios.forEach((valor, id) => estado.aprobadores.set(id, valor));
    }
  });
});
