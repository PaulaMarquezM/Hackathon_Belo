// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ejecutarSimulacion } from "@belo/motor";
import { mockBorradorReglas, mockDilemas, mockMovimientos90Dias } from "@/lib/contrato/mocks";
import type { BorradorReglas, Regla } from "@/lib/contrato/types";
import { cargarDilemas, cargarReglasActivas, proponerReglas, simular } from "./api";
import { FlujoOnboarding } from "./FlujoOnboarding";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("./api", () => ({ cargarDilemas: vi.fn(), cargarReglasActivas: vi.fn(), proponerReglas: vi.fn(), simular: vi.fn() }));
afterEach(() => { cleanup(); sessionStorage.clear(); vi.clearAllMocks(); });

it("envía una sola solicitud aunque se vuelva a tocar la última opción mientras carga", async () => {
  vi.mocked(cargarDilemas).mockResolvedValue([mockDilemas[5]]);
  let resolver!: (borrador: BorradorReglas) => void;
  const pendiente = new Promise<BorradorReglas>(resolve => { resolver = resolve; });
  vi.mocked(proponerReglas).mockReturnValue(pendiente);
  render(<FlujoOnboarding />);
  const opciones = await screen.findAllByRole("radio");
  fireEvent.click(screen.getByRole("button", { name: "Ver mis reglas" }));
  expect((opciones[0] as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(opciones[1]);
  expect(proponerReglas).toHaveBeenCalledTimes(1);
  await act(async () => resolver({ reglas: [], explicaciones: [] }));
  expect(await screen.findByText("Tus reglas")).toBeTruthy();
});

it("Simular tus reglas abre directo el simulador con las reglas activas", async () => {
  const activas = mockBorradorReglas.reglas.map((r) => ({ ...r, activa: true }) as Regla);
  vi.mocked(cargarDilemas).mockResolvedValue(mockDilemas);
  vi.mocked(cargarReglasActivas).mockResolvedValue(activas);
  vi.mocked(simular).mockResolvedValue({ resultado: ejecutarSimulacion(activas, mockMovimientos90Dias), deEjemplo: false });
  render(<FlujoOnboarding inicio="simulador" />);
  expect(await screen.findByText("Así habría actuado")).toBeTruthy();
  expect(simular).toHaveBeenCalledWith(activas);
  expect(proponerReglas).not.toHaveBeenCalled();
});

it("sin reglas activas, Simular tus reglas empieza por los dilemas", async () => {
  vi.mocked(cargarDilemas).mockResolvedValue(mockDilemas);
  vi.mocked(cargarReglasActivas).mockResolvedValue([]);
  render(<FlujoOnboarding inicio="simulador" />);
  expect(await screen.findAllByRole("radio")).not.toHaveLength(0);
  expect(simular).not.toHaveBeenCalled();
});

it("Configurar permisos abre tus reglas activas con sus valores, sin volver a los recomendados", async () => {
  const activas = mockBorradorReglas.reglas.map((r) =>
    (r.tipo === "saldo_minimo" ? { ...r, activa: true, parametros: { ...r.parametros, monto: 2000 } } : { ...r, activa: true }) as Regla,
  );
  vi.mocked(cargarDilemas).mockResolvedValue(mockDilemas);
  vi.mocked(cargarReglasActivas).mockResolvedValue(activas);
  render(<FlujoOnboarding inicio="reglas" />);
  expect(await screen.findByText("Están activas. Tocá una para cambiarla.")).toBeTruthy();
  expect(screen.getByText("USD 2.000")).toBeTruthy();
  expect(proponerReglas).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Volver a responder las preguntas" }));
  expect(await screen.findAllByRole("radio")).not.toHaveLength(0);
});
