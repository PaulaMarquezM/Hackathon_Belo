import { BeloError, type BeloAdapter } from "../adapter";
import type { OpcionesAdapter } from "../index";

/** PROVISIONAL: lo reemplaza el cliente MCP real (OAuth + belo_* tools). */
export async function crearAdapterReal(_opciones: OpcionesAdapter): Promise<BeloAdapter> {
  throw new BeloError("BELO_NO_CONECTADO", "El adapter real de Belo todavía no está implementado.");
}
