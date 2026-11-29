import type { NextRequest } from "next/server";
import { convocarConsejo } from "@belo/agentes/consejo";
import { ErrorOperativo } from "@belo/agentes/orquestar";
import { procesarSolicitud } from "@/app/(operaciones)/_lib/rutas";
import { registrarPropuestaOperativa } from "@/app/api/propuestas/_control";
import { consejoRequestSchema, consejoResponseSchema } from "@/lib/contrato/schemas";

/** Consejo de agentes: los cuatro especialistas opinan sobre un ingreso y el orquestador arma el plan. */
export function POST(request: NextRequest) {
  return procesarSolicitud(request, consejoRequestSchema, consejoResponseSchema, async ({ movimientoId }, datos, sesion) => {
    if (datos.problemaHistorial) {
      const { estado, codigo, mensaje } = datos.problemaHistorial;
      throw new ErrorOperativo(estado, codigo, mensaje);
    }
    const ingreso = datos.movimientos.find(
      (m) => m.id === movimientoId && m.tipo === "ingreso" && m.direccion === "entrada" && Date.parse(m.fecha) <= Date.parse(datos.al),
    );
    if (!ingreso) throw new ErrorOperativo(404, "INGRESO_NO_ENCONTRADO", "El ingreso no aparece en el historial.");
    const consejo = await convocarConsejo(ingreso, datos, sesion);
    // La propuesta pasa por el mismo registro que el resto: después la evalúa el motor.
    const propuesta = consejo.propuesta ? await registrarPropuestaOperativa(consejo.propuesta) : undefined;
    return { ...consejo, propuesta };
  });
}
