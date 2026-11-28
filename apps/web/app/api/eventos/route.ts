import type { NextRequest } from "next/server";
import { orquestar } from "@belo/agentes/orquestar";
import { procesarSolicitud } from "@/app/(operaciones)/_lib/rutas";
import { registrarPropuestaOperativa } from "@/app/api/propuestas/_control";
import { eventoRequestSchema, eventoResponseSchema } from "@/lib/contrato/schemas";

export function POST(request: NextRequest) {
  return procesarSolicitud(
    request,
    eventoRequestSchema,
    eventoResponseSchema,
    async (evento, datos, sesion) => {
      const { propuesta, alerta, respuesta } = await orquestar({ evento }, datos, sesion);
      const propuestaRegistrada = propuesta ? await registrarPropuestaOperativa(propuesta) : undefined;
      return {
        respuesta,
        propuesta: propuestaRegistrada,
        alerta: alerta && propuestaRegistrada ? { ...alerta, propuesta: propuestaRegistrada } : alerta,
      };
    },
  );
}
