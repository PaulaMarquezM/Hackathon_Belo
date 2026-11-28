import { seedMovimientos } from "@belo/belo/seed";
import { curvaSensibilidad } from "@belo/motor";
import { z } from "zod";

import { detalleZod, errorJson, leerJson } from "@/app/api/motor/_comun";
import { reglaSchema } from "@/lib/contrato/schemas";
import type { Regla } from "@/lib/contrato/types";

const requestSchema = z
  .object({
    reglas: z.array(reglaSchema),
    tipo: z.enum(["max_por_pago", "max_diario_destinatario", "tope_suscripciones_mes", "saldo_minimo", "subida_precio"]),
    valores: z.array(z.number().finite().nonnegative().max(1_000_000)).min(1).max(30),
  })
  .strict();

/**
 * POST /api/motor/sensibilidad — curva "con este umbral, ¿cuántas veces te habría preguntado?".
 * Corre el simulador completo una vez por valor. Extensión de Slice 1 (no está en el contrato v2).
 */
export async function POST(request: Request) {
  const body = requestSchema.safeParse(await leerJson(request));
  if (!body.success) return errorJson(`Pedido inválido. ${detalleZod(body.error.issues)}`, 400, "VALIDACION");
  const { reglas, tipo, valores } = body.data;
  return Response.json({ tipo, puntos: curvaSensibilidad(reglas as Regla[], [...seedMovimientos], tipo, valores) });
}
