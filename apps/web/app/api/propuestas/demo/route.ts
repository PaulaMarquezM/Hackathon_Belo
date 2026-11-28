import { mockPropuestaIngreso } from "@belo/agentes/fixtures";

import { crearNuevaPropuestaDemo, respuestaError } from "@/app/api/propuestas/_control";
import { propuestaSchema } from "@/lib/contrato/schemas";

/** Crea una propuesta fresca para repetir el recorrido de la demo sin reutilizar tokens. */
export async function POST() {
  try {
    return Response.json({ propuesta: propuestaSchema.parse(await crearNuevaPropuestaDemo(mockPropuestaIngreso)) });
  } catch (error) {
    return respuestaError(error instanceof Error ? error.message : "No pudimos crear una nueva propuesta.", 500, "PROPUESTA_DEMO_FALLIDA");
  }
}
