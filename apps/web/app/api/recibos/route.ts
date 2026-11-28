import { listarRecibos, respuestaError } from "@/app/api/propuestas/_control";
import { recibosResponseSchema } from "@/lib/contrato/schemas";

export async function GET() {
  try {
    return Response.json(recibosResponseSchema.parse({ recibos: await listarRecibos() }));
  } catch (error) {
    return respuestaError(error instanceof Error ? error.message : "No se pudo cargar el historial.", 500, "RECIBOS_FALLIDOS");
  }
}
