import { seedMovimientos } from "@belo/belo/seed";
import { verificarGarantias, verificarParidadSimulador } from "@belo/motor";

import { mockReglas } from "@/lib/contrato/mocks";

/**
 * GET /api/motor/garantias?casos=2000 — corre en vivo la búsqueda de contraejemplos
 * (pruebas por propiedades) y la paridad simulador = motor. Para el sello de la demo.
 */
export function GET(request: Request) {
  const url = new URL(request.url);
  const casos = Math.min(Math.max(Number(url.searchParams.get("casos")) || 2000, 100), 10_000);
  const semilla = Number(url.searchParams.get("semilla")) || Date.now() % 100_000;
  const historial = [...seedMovimientos];
  const informe = verificarGarantias(historial, casos, semilla);
  const diferenciasSimulador = verificarParidadSimulador(mockReglas, historial);
  return Response.json({ ...informe, diferenciasSimulador });
}
