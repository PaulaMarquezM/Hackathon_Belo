// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { mockDilemas } from "@/lib/contrato/mocks";
import type { BorradorReglas } from "@/lib/contrato/types";
import { cargarDilemas, proponerReglas } from "./api";
import { FlujoOnboarding } from "./FlujoOnboarding";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("./api", () => ({ cargarDilemas: vi.fn(), proponerReglas: vi.fn() }));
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
