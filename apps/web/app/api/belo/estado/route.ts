import { modoBelo } from "@belo/belo";
import { estaConectado } from "@belo/belo/real/servidor";

import { beloEstadoResponseSchema } from "@/lib/contrato/schemas";

export const dynamic = "force-dynamic";

/** { modo, conectado } para el distintivo "Belo real" / "Simulado" y el botón "Conectar Belo". */
export function GET(request: Request) {
  const modo = modoBelo();
  const conectado = modo === "real" ? estaConectado(request) : false;
  return Response.json(beloEstadoResponseSchema.parse({ modo, conectado }));
}
