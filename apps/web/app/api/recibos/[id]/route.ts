import { cargarRecibo, respuestaError } from "@/app/api/propuestas/_control";
import { reciboSchema } from "@/lib/contrato/schemas";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const recibo = await cargarRecibo(id);
    if (!recibo) return respuestaError("No encontramos ese recibo.", 404, "RECIBO_NO_ENCONTRADO");
    return Response.json(reciboSchema.parse(recibo));
  } catch (error) {
    return respuestaError(error instanceof Error ? error.message : "No se pudo cargar el recibo.", 500, "RECIBO_FALLIDO");
  }
}
