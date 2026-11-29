import type { NextRequest } from "next/server";
import { leerIdHistorial, listarOrdenes } from "./_ordenes";
import { listarRecibos, respuestaError } from "@/app/api/propuestas/_control";
import { recibosResponseSchema } from "@/lib/contrato/schemas";

export async function GET(request: NextRequest) {
  try {
    const [recibos, ordenes] = await Promise.all([listarRecibos(), listarOrdenes(leerIdHistorial(request))]);
    return Response.json(recibosResponseSchema.parse({ recibos, ordenes }), {
      headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
    });
  } catch (error) {
    return respuestaError(error instanceof Error ? error.message : "No se pudo cargar el historial.", 500, "RECIBOS_FALLIDOS");
  }
}
