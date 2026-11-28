import type { NextRequest } from "next/server";
import { orquestar } from "@belo/agentes/orquestar";
import { procesarSolicitud } from "@/app/(operaciones)/_lib/rutas";
import { registrarPropuestaOperativa } from "@/app/api/propuestas/_control";
import { orquestarRequestSchema, orquestarResponseSchema } from "@/lib/contrato/schemas";

export function POST(request: NextRequest) {
  return procesarSolicitud(
    request,
    orquestarRequestSchema,
    orquestarResponseSchema,
    async (entrada, datos, sesion) => {
      const { agente, propuesta, respuesta } = await orquestar(entrada, datos, sesion);
      const propuestaRegistrada = propuesta ? await registrarPropuestaOperativa(propuesta) : undefined;
      return { agente, propuesta: propuestaRegistrada, respuesta };
    },
  );
}
