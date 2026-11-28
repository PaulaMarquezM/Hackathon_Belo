import { beloEstadoResponseSchema } from "@/lib/contrato/schemas";

/**
 * Placeholder de Slice 1. Mantiene la navegación operativa en modo mock hasta
 * que el flujo OAuth real reemplace este handler.
 */
export function GET() {
  const modo = process.env.BELO_MODE === "real" ? "real" : "mock";
  return Response.json(beloEstadoResponseSchema.parse({ modo, conectado: false }));
}
