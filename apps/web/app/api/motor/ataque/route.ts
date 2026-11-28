import { seedMovimientos } from "@belo/belo/seed";
import { ejecutarAtaques } from "@belo/motor";
import { z } from "zod";

import { detalleZod, errorJson, leerJson } from "@/app/api/motor/_comun";
import { mockReglas } from "@/lib/contrato/mocks";
import { reglaSchema } from "@/lib/contrato/schemas";
import type { Regla } from "@/lib/contrato/types";

const requestSchema = z.object({ reglas: z.array(reglaSchema).optional() }).strict();

/**
 * Modo ataque: lanza propuestas maliciosas (inyección, homoglifos, fraccionamiento,
 * vaciar la cuenta) contra el mismo evaluar() y devuelve qué se frenó y por qué.
 * Sin reglas en el body usa las reglas por defecto de los dilemas.
 */
export async function POST(request: Request) {
  const body = requestSchema.safeParse((await leerJson(request)) ?? {});
  if (!body.success) return errorJson(`Pedido inválido. ${detalleZod(body.error.issues)}`, 400, "VALIDACION");
  const reglas = (body.data.reglas ?? mockReglas) as Regla[];
  const ataques = ejecutarAtaques(reglas, [...seedMovimientos], new Date("2026-11-28T15:00:00.000Z"));
  return Response.json({ ataques, total: ataques.length, frenados: ataques.filter((a) => a.frenado).length });
}

export function GET() {
  const ataques = ejecutarAtaques(mockReglas, [...seedMovimientos], new Date("2026-11-28T15:00:00.000Z"));
  return Response.json({ ataques, total: ataques.length, frenados: ataques.filter((a) => a.frenado).length });
}
