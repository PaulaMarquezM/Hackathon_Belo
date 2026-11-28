import { evaluar } from "@belo/motor";

import { detalleZod, errorJson, leerJson } from "@/app/api/motor/_comun";
import { motorEvaluarRequestSchema, resultadoEvaluacionSchema } from "@/lib/contrato/schemas";
import type { Propuesta, Regla } from "@/lib/contrato/types";

/** POST /api/motor/evaluar — función pura del motor expuesta por HTTP (Slice 1). */
export async function POST(request: Request) {
  const body = motorEvaluarRequestSchema.safeParse(await leerJson(request));
  if (!body.success) return errorJson(`Pedido inválido. ${detalleZod(body.error.issues)}`, 400, "VALIDACION");

  const { propuesta, reglas, historial } = body.data;
  const resultado = evaluar(propuesta as Propuesta, reglas as Regla[], historial, { ahora: new Date() });
  return Response.json(resultadoEvaluacionSchema.parse(resultado));
}
