// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const routerPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: routerPush }),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

import { AprobacionTemporal } from "@/components/control/AprobacionTemporal";
import { HistorialRecibos } from "@/components/control/HistorialRecibos";
import { PropuestaCard } from "@/components/control/PropuestaCard";
import { mockPropuestaIngreso } from "@/lib/contrato/mocks";
import type { CotizacionOperacion, Decision, Propuesta, Recibo } from "@/lib/contrato/types";

const ID_REGLA_LIMITE = "00000000-0000-4000-8000-000000000001";

function respuestaJson(cuerpo: unknown) {
  return { ok: true, json: async () => cuerpo } as Response;
}

function decision(propuestaId: string): Decision {
  return {
    id: "decision-prueba",
    propuestaId,
    decision: "preguntar",
    reglasAplicadas: [ID_REGLA_LIMITE],
    explicacion: "El monto supera el límite de esta prueba.",
    aprobadaPor: null,
    creadaEn: "2026-11-28T15:00:00.000Z",
    reevaluacion: false,
  };
}

function cotizacion(estado: CotizacionOperacion["estado"]): CotizacionOperacion {
  return {
    id: "cotizacion-prueba",
    propuestaId: "propuesta-prueba",
    destino: "USDC",
    monto: 180,
    moneda: "USD",
    comision: 1.8,
    estado,
    approvalUrl: "http://localhost:3000/aprobar/cotizacion-prueba",
    expiraEn: "2026-11-28T15:15:00.000Z",
    creadaEn: "2026-11-28T15:00:00.000Z",
    origen: "mock",
    idExterno: null,
  };
}

const propuestaAprobacion: Propuesta = {
  ...mockPropuestaIngreso,
  id: "propuesta-prueba",
  estado: "aprobada_externamente",
};

afterEach(() => {
  cleanup();
  routerPush.mockReset();
  vi.unstubAllGlobals();
});

describe("regresiones de UI de Slice 4", () => {
  it("muestra el mensaje escrito una sola vez y lo incluye en ambos filtros si pidió ambas cosas", async () => {
    const instruccion = "Rechazá y bloqueá el pago de USD 18 a Netflix";
    const orden = {
      id: "f3e4778a-02d7-46b2-9cdc-4a46e07bba82", creadoEn: "2026-11-29T18:00:00Z", instruccion,
      resultado: {
        entendi: { accion: "pago", destino: "Netflix", monto: 18, moneda: "USD", texto: instruccion },
        origen: "sin_ia", pedidoDeFreno: "rechazar_y_bloquear", decision: "bloquear", explicacion: "La operación se detuvo en la simulación por tu pedido.",
      },
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respuestaJson({ recibos: [], ordenes: [orden] })));
    render(<HistorialRecibos />);
    const mensaje = "«" + instruccion + "»";
    await screen.findByText(mensaje);
    expect(screen.getByText("Orden al agente", { exact: true })).toBeTruthy();
    expect(screen.getByText("La operación se detuvo por tu pedido.")).toBeTruthy();
    expect(screen.queryByText(/simulación/i)).toBeNull();
    for (const nombre of ["Bloqueados", "Rechazados", "Todos"]) {
      fireEvent.click(screen.getByRole("tab", { name: nombre }));
      expect(screen.getAllByText(mensaje)).toHaveLength(1);
    }
    fireEvent.click(screen.getByRole("tab", { name: "Ejecutados" }));
    expect(screen.queryByText(mensaje)).toBeNull();
  });

  it("traduce UUIDs de reglas persistidas en el historial", async () => {
    const recibo: Recibo = {
      id: "recibo-prueba",
      propuestaId: "propuesta-prueba",
      decisionId: "decision-prueba",
      texto: `Operación ejecutada. Regla aplicada: ${ID_REGLA_LIMITE.replaceAll("-", " ")}.`,
      estado: "ejecutado",
      monto: 180,
      moneda: "USD",
      reglasAplicadas: [ID_REGLA_LIMITE],
      aprobadoPor: "Vos",
      creadoEn: "2026-11-28T15:10:00.000Z",
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respuestaJson({ recibos: [recibo] })));

    const { container } = render(<HistorialRecibos />);

    await waitFor(() => expect(container.textContent).toContain("Límite por pago"));
    expect(container.textContent).not.toContain(ID_REGLA_LIMITE);
    expect(container.textContent).not.toContain(ID_REGLA_LIMITE.replaceAll("-", " "));
  });

  it("refresca a ejecutada y elimina el botón después de ejecutar", async () => {
    let lecturas = 0;
    const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
      if (init?.method === "POST") return respuestaJson({ recibo: { id: "recibo-prueba" } });
      lecturas += 1;
      return respuestaJson({
        cotizacion: cotizacion(lecturas === 1 ? "confirmada" : "ejecutada"),
        propuesta: propuestaAprobacion,
        decision: decision(propuestaAprobacion.id),
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AprobacionTemporal cotizacionId="cotizacion-prueba" />);

    await screen.findByRole("button", { name: "Ejecutar operación" });
    fireEvent.click(screen.getByRole("button", { name: "Ejecutar operación" }));

    await waitFor(() => expect(screen.getAllByText("Ejecutada").length).toBeGreaterThan(0));
    expect(screen.queryByRole("button", { name: "Ejecutar operación" })).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/aprobaciones/cotizacion-prueba/ejecutar",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it.each([
    ["ejecutada", "Pagada"],
    ["rechazada", "Rechazada"],
    ["bloqueada", "No pago"],
  ] as const)("muestra una propuesta %s como terminal y permite generar otra", (estado, etiqueta) => {
    const propuesta = { ...mockPropuestaIngreso, id: `propuesta-${estado}`, estado } satisfies Propuesta;

    const { container } = render(
      <PropuestaCard
        decisionInicial={decision(propuesta.id)}
        onNuevaPropuestaDemo={vi.fn()}
        propuestaInicial={propuesta}
      />,
    );

    expect(screen.getAllByText(etiqueta).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Probar otra propuesta" })).toBeTruthy();
    expect(container.textContent).not.toContain("Pendiente");
  });

  it("Ver detalle solo muestra y oculta información, sin llamar a la API", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const propuesta = { ...mockPropuestaIngreso, id: "propuesta-detalle", estado: "requiere_revision" } satisfies Propuesta;

    render(<PropuestaCard decisionInicial={decision(propuesta.id)} propuestaInicial={propuesta} />);

    const boton = screen.getByRole("button", { name: "Ver detalle" });
    expect(boton.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(boton);
    expect(screen.getByRole("button", { name: "Ocultar detalle" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Límite por pago")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("al revisar, el botón Aprobar no cambia ni se apaga", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => undefined)));
    const propuesta = { ...mockPropuestaIngreso, id: "propuesta-revisar", estado: "borrador" } satisfies Propuesta;

    render(<PropuestaCard decisionInicial={null} propuestaInicial={propuesta} />);
    fireEvent.click(screen.getByRole("button", { name: "Revisar con mis reglas" }));

    expect(screen.getByRole("button", { name: "Revisando…" })).toBeTruthy();
    const aprobar = screen.getByRole("button", { name: "Aprobar" }) as HTMLButtonElement;
    expect(aprobar.disabled).toBe(false);
  });
});
