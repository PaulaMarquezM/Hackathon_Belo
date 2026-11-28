import { describe, expect, it } from "vitest";

import { crearCotizacionMock, cotizacionExpirada } from "@/app/api/aprobaciones/_flow";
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
});
