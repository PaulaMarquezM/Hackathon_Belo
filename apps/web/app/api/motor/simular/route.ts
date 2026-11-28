import { seedMovimientos } from "@belo/belo/seed";
import { ejecutarSimulacion } from "@belo/motor";

import { detalleZod, errorJson, leerJson } from "@/app/api/motor/_comun";
import { motorSimularRequestSchema, resultadoSimulacionSchema } from "@/lib/contrato/schemas";
import type { Regla } from "@/lib/contrato/types";

/**
 * POST /api/motor/simular — reproduce los últimos 90 días del seed con las reglas
 * recibidas (confirmadas o en borrador) usando exactamente evaluar().
 */
export async function POST(request: Request) {
  const body = motorSimularRequestSchema.safeParse(await leerJson(request));
  if (!body.success) return errorJson(`Pedido inválido. ${detalleZod(body.error.issues)}`, 400, "VALIDACION");

  const resultado = ejecutarSimulacion(body.data.reglas as Regla[], [...seedMovimientos]);
  return Response.json(resultadoSimulacionSchema.parse(resultado));
}
