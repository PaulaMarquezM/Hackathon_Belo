import type { NextRequest } from "next/server";
import { orquestar } from "@belo/agentes/orquestar";
import { procesarSolicitud } from "@/app/(operaciones)/_lib/rutas";
import { orquestarRequestSchema, orquestarResponseSchema } from "@/lib/contrato/schemas";

export function POST(request: NextRequest) {
  return procesarSolicitud(
    request,
    orquestarRequestSchema,
    orquestarResponseSchema,
    async (entrada, datos, sesion) => {
      const { agente, propuesta, respuesta } = await orquestar(entrada, datos, sesion);
      return { agente, propuesta, respuesta };
    },
  );
}
