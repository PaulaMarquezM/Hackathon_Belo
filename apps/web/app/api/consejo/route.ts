import { NextResponse, type NextRequest } from "next/server";
import { convocarConsejo, deliberar } from "@belo/agentes/consejo";
import { ErrorOperativo } from "@belo/agentes/orquestar";
import { cargarDatosOperativos } from "@/app/(operaciones)/_lib/datos";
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

/**
 * Solo explica: recalcula lo que dijo cada agente para un ingreso, sin IA y sin crear propuestas.
 * Lo usa la tarjeta de la propuesta cuando el navegador no guardó el consejo.
 */
export async function GET(request: NextRequest) {
  const movimientoId = consejoRequestSchema.shape.movimientoId.safeParse(request.nextUrl.searchParams.get("movimientoId"));
  if (!movimientoId.success) return NextResponse.json({ code: "REQUEST_INVALIDO", error: "Falta el ingreso." }, { status: 400 });
  const datos = await cargarDatosOperativos();
  const ingreso = datos.problemaHistorial
    ? undefined
    : datos.movimientos.find((m) => m.id === movimientoId.data && m.tipo === "ingreso" && m.direccion === "entrada");
  if (!ingreso) return NextResponse.json({ code: "INGRESO_NO_ENCONTRADO", error: "El ingreso no aparece en el historial." }, { status: 404 });
  const { opiniones, plan, veredicto, montoInicialUsd, montoFinalUsd } = deliberar(ingreso, datos);
  return NextResponse.json(
    consejoResponseSchema.parse({ ingresoId: ingreso.id, opiniones, plan, veredicto, montoInicialUsd, montoFinalUsd }),
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
