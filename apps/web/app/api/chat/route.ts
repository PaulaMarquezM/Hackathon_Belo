import type { NextRequest } from "next/server";
import { orquestar } from "@belo/agentes/orquestar";
import { procesarSolicitud } from "@/app/(operaciones)/_lib/rutas";
import { chatRequestSchema, chatResponseSchema } from "@/lib/contrato/schemas";

export function POST(request: NextRequest) {
  return procesarSolicitud(request, chatRequestSchema, chatResponseSchema, async (entrada, datos, sesion) => {
    const { respuesta, fuentes } = await orquestar(entrada, datos, sesion);
    return { respuesta, fuentes };
  });
}
