import { modoBelo, type BeloAdapter } from "./adapter";
import { crearAdapterMock, type OpcionesMock } from "./mock";

export * from "./adapter";
export { crearAdapterMock, estadoMock, reiniciarMock, type MockExtra } from "./mock";
export { SEED_IDS, seedMovimientos, seedReglas, seedSaldos, seedTasas } from "./mock/seed";

export interface OpcionesAdapter extends OpcionesMock {
  /** Para BELO_MODE=real: request entrante (lee la sesión OAuth de la cookie). */
  request?: Request;
}

/**
 * Devuelve el adapter según BELO_MODE (mock por defecto).
 * El modo real se carga de forma diferida para que el SDK de MCP no entre en el bundle del mock.
 */
export async function obtenerAdapter(opciones: OpcionesAdapter = {}): Promise<BeloAdapter> {
  if (modoBelo() === "real") {
    const { crearAdapterReal } = await import("./real");
    return crearAdapterReal(opciones);
  }
  return crearAdapterMock(opciones);
}
